// server.mjs — كيجيب الووركر ديال Cloudflare ويجريه فوق Node فالـVPS:
// HTTP server + كرون داخلي + ربطات KV/R2/AI من الديسك وAPI خارجي.
import http from "node:http";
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
    /* نعطّل أي حارة تكتيكية قديمة داخل worker.scheduled: هذا الخادم للأخبار
       فقط، والتحليل له tactics-service.mjs المستقل. */
    const scheduledEnv = Object.assign({}, env, { KT_TACTICS_AUTOPUB: "0" });
    const p = worker.scheduled({ cron: "*/15 * * * *", scheduledTime: Date.now() }, scheduledEnv, ctx);
    Promise.resolve(p).catch((e) => console.error("[cron]", e && e.message));
  } catch (e) { console.error("[cron]", e && e.message); }
}, CRON_MS);


/* هذا الخادم للأخبار فقط. التحليل التكتيكي يعمل في tactics-service.mjs
   بعملية وسجل وقفل وحالة مستقلة؛ لا runner ولا scheduler تكتيكي هنا. */
