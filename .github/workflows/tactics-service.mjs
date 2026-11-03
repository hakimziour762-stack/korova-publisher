#!/usr/bin/env node
/* Korova Tactical Analysis — standalone runtime.
   This process never imports or schedules the news Worker, History, or social
   publishers. Its runner, logs, lock, OAuth cache and local state are tactical-only. */
import http from 'node:http';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.resolve(process.env.TACTICS_DATA_DIR || path.join(HERE, 'data'));
const PORT = Number(process.env.TACTICS_PORT || process.env.PORT || 8790);
const ENABLED = String(process.env.KT_TACTICS_AUTOPUB || '') === '1';
const RUNNER = path.resolve(process.env.KT_RUNNER_PATH || path.join(HERE, 'tactics-runner.mjs'));
const RUNNER_CWD = path.resolve(process.env.KT_RUNNER_CWD || path.dirname(RUNNER));
const EVERY_MS = Math.max(1, Number(process.env.KT_TACTICS_EVERY_MIN || 30)) * 60_000;
const BOOT_DELAY_MS = Math.max(0, Number(process.env.KT_TACTICS_BOOT_DELAY_MS || 20_000));
const LOG_FILE = path.resolve(process.env.KT_LOG_FILE || path.join(DATA, 'tactics.log'));

fs.mkdirSync(DATA, { recursive: true });

let running = false;
let child = null;
let lastStart = 0;
let runs = 0;
const state = {
  lastReason: '',
  lastFinished: '',
  lastError: '',
};

function runTactics(reason) {
  if (!ENABLED || running) return;
  const now = Date.now();
  if (reason !== 'boot' && now - lastStart < EVERY_MS) return;
  running = true;
  lastStart = now;
  state.lastReason = reason;
  state.lastError = '';
  console.log(`[tactics-service] start (${reason}) ← ${RUNNER}`);

  try {
    /* The child gets tactical-private local files even when another Korova
       service happens to use the same host or the same /tmp directory. */
    child = execFile(process.execPath, [RUNNER], {
      cwd: RUNNER_CWD,
      env: Object.assign({}, process.env, {
        KT_LOG_FILE: LOG_FILE,
        KT_LOCK_FILE: path.join(DATA, 'tactics-runner.lock'),
        KT_STATE_FILE: path.join(DATA, 'tactics-state.json'),
        KT_TOKEN_FILE: path.join(DATA, 'tactics-token.json'),
      }),
      detached: false,
      stdio: 'ignore',
    }, error => {
      running = false;
      child = null;
      runs++;
      state.lastFinished = new Date().toISOString();
      if (error) {
        state.lastError = String(error.code || error.message || error).slice(0, 300);
        console.error('[tactics-service] cycle failed:', state.lastError);
      } else {
        console.log('[tactics-service] cycle finished');
      }
    });
  } catch (error) {
    running = false;
    child = null;
    state.lastError = String(error && error.message || error).slice(0, 300);
    console.error('[tactics-service] launch failed:', state.lastError);
  }
}

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url || '/', 'http://tactics.local').pathname;
  if (req.method === 'GET' && (pathname === '/' || pathname === '/health')) {
    const body = JSON.stringify({
      ok: true,
      service: 'korova-tactics-only',
      enabled: ENABLED,
      running,
      runs,
      everyMinutes: EVERY_MS / 60_000,
      lastReason: state.lastReason,
      lastFinished: state.lastFinished,
      lastError: state.lastError,
    });
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(body);
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(PORT, '0.0.0.0', () => {
  const address = server.address();
  const port = address && typeof address === 'object' ? address.port : PORT;
  console.log(`[tactics-service] listening on 0.0.0.0:${port}; enabled=${ENABLED}; data=${DATA}`);
});

let bootTimer = null;
let intervalTimer = null;
if (ENABLED) {
  bootTimer = setTimeout(() => runTactics('boot'), BOOT_DELAY_MS);
  intervalTimer = setInterval(() => runTactics('interval'), Math.min(60_000, EVERY_MS));
} else {
  console.log('[tactics-service] scheduler disabled; KT_TACTICS_AUTOPUB=1 is required');
}

function shutdown() {
  if (bootTimer) clearTimeout(bootTimer);
  if (intervalTimer) clearInterval(intervalTimer);
  if (child) {
    try { child.kill('SIGTERM'); } catch {}
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2_000).unref();
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
