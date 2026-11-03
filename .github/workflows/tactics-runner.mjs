/* tactics-runner.mjs — يشغّل دورة تحليل تكتيكي واحدة ثم يخرج (يستدعيه كرون الأخبار منفصلاً) */
import fs from 'node:fs';

/* سجل متزامن — ما يضيع حتى سطر (العملية منفصلة عن السيرفر) */
if (process.env.KT_LOG_FILE) {
  try {
    fs.mkdirSync(String(process.env.KT_LOG_FILE).replace(/\/[^\/]*$/, ''), { recursive: true });
    const fd = fs.openSync(process.env.KT_LOG_FILE, 'a');
    const w = (...a) => { try { fs.writeSync(fd, a.map(x => (x instanceof Error ? String(x && x.stack || x) : String(x))).join(' ') + '\n'); } catch {} };
    console.log = w; console.error = w; console.warn = w;
  } catch {}
}

const LOCK = process.env.KT_LOCK_FILE || '/tmp/kt-runner.lock';
const STALE_MIN = Number(process.env.KT_LOCK_STALE_MIN || 25);
try {
  const l = JSON.parse(fs.readFileSync(LOCK, 'utf8'));
  if (Date.now() - Number(l.ts || 0) < STALE_MIN * 60000) {
    console.log('[KT] قفل نشط — تخطّي الدورة', JSON.stringify(l));
    process.exit(0);
  }
} catch {}
try { fs.writeFileSync(LOCK, JSON.stringify({ ts: Date.now(), pid: process.pid })); } catch {}

console.log('[KT] ▶ بداية دورة التحليل التكتيكي', new Date().toISOString());
try {
  const eng = await import('./tactics-engine.mjs');
  const out = eng.korovaProcessEndedMatchesForTacticalAnalysis();
  console.log('[KT] ✔ نتيجة الدورة:', JSON.stringify(out && out.status ? { status: out.status } : out).slice(0, 400));
} catch (e) {
  console.log('[KT] ✖ خطأ:', String((e && e.stack) || e).slice(0, 600));
  process.exitCode = 1;
} finally {
  try { fs.unlinkSync(LOCK); } catch {}
}
