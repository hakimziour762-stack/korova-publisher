// server.mjs — كيجيب الووركر ديال Cloudflare ويجريه فوق Node فالـVPS:
// HTTP server + كرون داخلي + ربطات KV/R2/AI من الديسك وAPI خارجي.
import http from "node:http";
import { execFile } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { KVFS } from "./kvfs.mjs";
import { R2FS } from "./r2fs.mjs";
import { AIExt } from "./ai.mjs";

const DATA = process.env.KOROVA_DATA_DIR || path.join(process.cwd(), "data");
const WORKER = process.env.WORKER_FILE || path.join(process.cwd(), "..", "korova-fb-v3.39.0.js");
const PORT = Number(process.env.PORT || 8788);
const CRON_MS = Number(process.env.CRON_EVERY_MS || 15 * 60 * 1000);

const worker = (await import(pathToFileURL(path.resolve(WORKER)).href)).default;

// نسخة أمان HF (اختيارية): استرجاع عند الإقلاع + دفع كل 6 ساعات
const HF = { token: process.env.HF_TOKEN || "", repo: process.env.HF_DATASET_REPO || "" };
if (HF.token && HF.repo) {
  const { dataIsEmpty, pullBackup, pushBackup } = await import("./hfbackup.mjs");
  if (dataIsEmpty(DATA)) {
    try { const got = await pullBackup(DATA, HF); console.log("[hf] استرجاع من النسخة:", got); }
    catch (e) { console.error("[hf] استرجاع فشل:", e && e.message); }
  }
  setInterval(() => {
    pushBackup(DATA, HF).then(n => console.log("[hf] نسخة مدفوعة:", n, "بايت"))
      .catch(e => console.error("[hf] نسخ فشل:", e && e.message));
  }, Number(process.env.HF_BACKUP_EVERY_MS || 6 * 60 * 60 * 1000));
}

const env = Object.assign({}, process.env, {
  KOROVA_NEWS: new KVFS(path.join(DATA, "kv")),
  KOROVA_MEDIA: new R2FS(path.join(DATA, "media")),
  AI: new AIExt(process.env),
});
if (!env.SELF_URL) env.SELF_URL = `http://127.0.0.1:${PORT}`;

const ctx = { waitUntil: (p) => { Promise.resolve(p).catch((e) => console.error("[waitUntil]", e && e.message)); }, passThroughOnException() {} };

const HOP = new Set(["content-encoding", "transfer-encoding", "connection", "content-length"]);

const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = chunks.length ? Buffer.concat(chunks) : undefined;
    const url = new URL(req.url, "http://" + (req.headers.host || "localhost"));
    const r = new Request(url, {
      method: req.method,
      headers: req.headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : raw,
    });
    const out = await worker.fetch(r, env, ctx);
    const headers = {};
    for (const [k, v] of out.headers) if (!HOP.has(k.toLowerCase())) headers[k] = v;
    const buf = Buffer.from(await out.arrayBuffer());
    if (buf.length) headers["content-length"] = String(buf.length);
    res.writeHead(out.status, headers);
    res.end(buf.length ? buf : undefined);
  } catch (e) {
    console.error("[req]", e && e.stack || e);
    if (!res.headersSent) res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("shim error: " + (e && e.message));
  }
});

server.listen(PORT, "0.0.0.0", () => console.log(`[shim] خدّام على 0.0.0.0:${PORT} · data=${DATA}`));

// الكرون: نفس scheduled() ديال الووركر، كل CRON_MS
setInterval(() => {
  try {
    /* مجدول التحليل الوحيد هو runTacticalAnalysis بالأسفل. نعطّل حارة التحليل
       داخل worker.scheduled فقط باش ما ينطلقوا زوج عداءات لنفس المباراة. */
    const scheduledEnv = Object.assign({}, env, { KT_TACTICS_AUTOPUB: "0" });
    const p = worker.scheduled({ cron: "*/15 * * * *", scheduledTime: Date.now() }, scheduledEnv, ctx);
    Promise.resolve(p).catch((e) => console.error("[cron]", e && e.message));
  } catch (e) { console.error("[cron]", e && e.message); }
}, CRON_MS);


/* 🧠 التحليل التكتيكي: مجدول مستقل عن ووركر الأخبار.
   النسخة السابقة كانت تشغّل scheduled() تاع الأخبار فقط؛ أما tactics-runner
   فما كان عندو حتى منادٍ هنا، وبالتالي يقف حتى لو الملفات والمفاتيح صحيحة. */
const KT_ENABLED = String(process.env.KT_TACTICS_AUTOPUB || "") === "1";
const KT_RUNNER = path.resolve(process.env.KT_RUNNER_PATH || path.join(process.cwd(), "tactics-runner.mjs"));
const KT_CWD = path.resolve(process.env.KT_RUNNER_CWD || path.dirname(KT_RUNNER));
const KT_EVERY_MS = Math.max(10, Number(process.env.KT_TACTICS_EVERY_MIN || 30)) * 60 * 1000;
const KT_BOOT_DELAY_MS = Math.max(0, Number(process.env.KT_TACTICS_BOOT_DELAY_MS || 20000));
const KT_LOG = path.resolve(process.env.KT_LOG_FILE || path.join(DATA, "tactics.log"));
let ktRunning = false;
let ktLastStart = 0;

function runTacticalAnalysis(reason) {
  if (!KT_ENABLED || ktRunning) return;
  const now = Date.now();
  if (reason !== "boot" && now - ktLastStart < KT_EVERY_MS) return;
  ktRunning = true;
  ktLastStart = now;
  console.log(`[tactics] تشغيل (${reason}) ← ${KT_RUNNER}`);
  try {
    execFile(process.execPath, [KT_RUNNER], {
      cwd: KT_CWD,
      env: Object.assign({}, process.env, { KT_LOG_FILE: KT_LOG }),
      detached: true,
      stdio: "ignore"
    }, (error) => {
      ktRunning = false;
      if (error) console.error("[tactics] الدورة فشلت:", error.code || error.message);
      else console.log("[tactics] الدورة كملت بنجاح");
    });
  } catch (e) {
    ktRunning = false;
    console.error("[tactics] تعذر إطلاق العداء:", e && e.message);
  }
}

if (KT_ENABLED) {
  console.log(`[tactics] المجدول مفعّل · كل ${KT_EVERY_MS / 60000} دقيقة · السجل ${KT_LOG}`);
  setTimeout(() => runTacticalAnalysis("boot"), KT_BOOT_DELAY_MS);
  setInterval(() => runTacticalAnalysis("interval"), Math.min(60000, KT_EVERY_MS));
} else {
  console.log("[tactics] المجدول غير مفعّل — KT_TACTICS_AUTOPUB=1 مطلوب");
}
