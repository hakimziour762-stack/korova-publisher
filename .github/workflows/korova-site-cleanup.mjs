#!/usr/bin/env node
/**
 * KOROVA — تنظيف مقالات الموقع (يعمل داخل GitHub Actions حيث التوكنات موجودة)
 * ---------------------------------------------------------------------------
 * لا يطلب أي توكن منك ولا يكتبه في أي ملف: يقرأها من أسرار الـworkflow.
 *
 *   node korova-site-cleanup.mjs --preview     معاينة فقط (بلا شبكة، بلا أسرار)
 *   node korova-site-cleanup.mjs --apply       تنفيذ حقيقي (يحتاج الأسرار)
 *   node korova-site-cleanup.mjs --self-test   فحص ذاتي للمنطق (بلا شبكة)
 *
 * ما ينفّذه: حذف 24 نسخة مكررة · تصحيح محارف دخيلة (11) · إفراغ «رجل المباراة»
 * الخاطئ (15) · «المجموعة العاشرة» → «المجموعة J» · إزالة تناقض رقمي في ملف بلومي.
 */
import { readFile } from 'node:fs/promises';

const args = new Set(process.argv.slice(2));
const SELF_TEST = args.has('--self-test');
const APPLY = args.has('--apply');
const BLOG_ID = String(process.env.NEWS_BLOG_ID || '').trim() || '5853455550669758392';
const PLAN = JSON.parse(await readFile(new URL('./cleanup-plan.json', import.meta.url), 'utf8'));

/* ---------- منطق التصحيح (مُختبر في --self-test) ---------- */
/* كل مقطع مأخوذ حرفيًا من مقال منشور على الموقع. */
export const SCRIPT_MAP = [
  ['במאי', 'مايو'],
  ['비록', 'رغم أن'],
  ['位置ي', 'الموقفي'],
  ['基础技术ية', 'تقنية'],
  ['جلاسнер', 'جلاسنر'],
  ['יבל', 'يبل'],
  ['\u05E5', 'كض'],
  ['בעקבות', 'إثر'],
  ['而现在', 'والآن'],
  ['سبيغейت', 'سبيغيت']
];
const BELLOUMI_FROM = 'أنهى بلومي الحملة الهداف برصيد أربعة أهداف، وتصدر قائمة هدافي التصفيات برصيد ستة من أصل 16 هدفًا جزائريًا';
const BELLOUMI_TO = 'أنهى بلومي الحملة برصيد أربعة أهداف من أصل 16 هدفًا جزائريًا في التصفيات';
const realPotm = v => /\bvs\b|×|\bFT\b/i.test(String(v || ''));
const POTM_RE = /(رجل المباراة \(POTM\):\s*🔥\s*)([^<\n]{2,60}?)(\s*<)/g;
const FOREIGN_RE = /[\u0590-\u05FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0400-\u04FF\u0370-\u03FF]/;

export function fixContent(content, kind) {
  let c = String(content == null ? '' : content);
  for (const [from, to] of SCRIPT_MAP) c = c.split(from).join(to);
  if (kind === 'potm' || kind === 'both') {
    c = c.replace(POTM_RE, (m, a, v, tail) => (realPotm(v) ? a + 'غير متوفر' + tail : m));
  }
  if (kind === 'group') c = c.replace(/المجموعة العاشرة/g, 'المجموعة J').replace(/المجموعة الـ10/g, 'المجموعة J');
  if (kind === 'belloumi') c = c.replace(BELLOUMI_FROM, BELLOUMI_TO);
  return c;
}

/* ---------- فحص ذاتي بلا شبكة ---------- */
if (SELF_TEST) {
  const assert = (cond, msg) => { if (!cond) { console.error('❌ ' + msg); process.exit(1); } console.log('✅ ' + msg); };
  assert(fixContent('مباراة أمام المجر במאי 1947', 'foreign').includes('مايو'), 'عبرية ← مايو');
  assert(!FOREIGN_RE.test(fixContent('وفي 비록 خسر اللقب', 'foreign')), 'كورية ← رغم أن');
  assert(!FOREIGN_RE.test(fixContent('التفوق العددي وال位置ي', 'foreign')), 'صينية ← الموقفي');
  assert(!FOREIGN_RE.test(fixContent('جلاسнер، الذي اعتاد', 'foreign')), 'سيريلية داخل اسم ← جلاسنر');
  assert(fixContent('<text>🌟 رجل المباراة (POTM): 🔥 أتالانتا vs بارما</text>', 'potm').includes('غير متوفر'), 'رجل مباراة = مباراة ← غير متوفر');
  assert(fixContent('<text>🌟 رجل المباراة (POTM): 🔥 كيليان مبابي</text>', 'potm').includes('كيليان مبابي'), 'اسم لاعب حقيقي لا يُمس');
  assert(fixContent('ضمن الجولة الأخيرة من المجموعة العاشرة بكأس العالم', 'group').includes('المجموعة J'), 'المجموعة العاشرة ← J');
  assert(fixContent(BELLOUMI_FROM, 'belloumi') === BELLOUMI_TO, 'تناقض بلومي يُزال');
  const foreignCount = PLAN.fix.foreign.length, potmCount = PLAN.fix.potm.length, delCount = PLAN.delete.length;
  assert(foreignCount === 11 && potmCount === 15 && delCount === 24, 'خطة التنظيف كاملة (24 حذف / 11 محارف / 15 رجل مباراة)');
  console.log('الفحص الذاتي نجح: 9/9');
  process.exit(0);
}

/* ---------- معاينة ---------- */
const kindFor = (id) => {
  const f = PLAN.fix.foreign.includes(id), p = PLAN.fix.potm.includes(id);
  if (id === PLAN.fix.groupLabel) return 'group';
  if (id === PLAN.fix.belloumi) return 'belloumi';
  if (f && p) return 'both';
  return p ? 'potm' : 'foreign';
};
const targets = [...new Set([...PLAN.fix.foreign, ...PLAN.fix.potm, PLAN.fix.groupLabel, PLAN.fix.belloumi])];

console.log('=== خطة تنظيف مقالات الموقع ===');
console.log('المدونة: ' + BLOG_ID + ' | الموقع: ' + PLAN.site);
console.log('حذف نسخ مكررة: ' + PLAN.delete.length);
console.log('تصحيح نصوص: ' + targets.length + ' مقالًا (' +
  PLAN.fix.foreign.length + ' محارف دخيلة · ' + PLAN.fix.potm.length + ' رجل مباراة · ' +
  'اسم مجموعة · تناقض رقمي)');

if (!APPLY) {
  for (const d of PLAN.delete.slice(0, 5)) console.log('  🗑️ ' + d.id + ' — ' + String(d.duplicate_of_title).slice(0, 60));
  if (PLAN.delete.length > 5) console.log('  … و' + (PLAN.delete.length - 5) + ' أخرى');
  console.log('\nهذه معاينة فقط. للتنفيذ: شغّل الـworkflow باختيار apply.');
  process.exit(0);
}

/* ---------- التنفيذ ---------- */
const env = k => String(process.env[k] || '').trim();
if (!env('GOOGLE_CLIENT_ID') || !env('GOOGLE_CLIENT_SECRET') || !env('GOOGLE_REFRESH_TOKEN')) {
  console.error('⛔ أسرار Google غير موجودة في بيئة التشغيل. أضفها في Settings → Secrets and variables → Actions.');
  process.exit(2);
}

const token = await (async () => {
  const body = new URLSearchParams({
    client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'),
    refresh_token: env('GOOGLE_REFRESH_TOKEN'), grant_type: 'refresh_token'
  });
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error('تعذر تجديد Google OAuth (HTTP ' + res.status + ')');
  return data.access_token;
})();

const api = (path, init = {}) => fetch('https://www.googleapis.com/blogger/v3/blogs/' + encodeURIComponent(BLOG_ID) + path, {
  ...init, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(init.headers || {}) }
});

const summary = [];
let deleted = 0, deletedFail = 0, fixed = 0, fixFail = 0;

for (const d of PLAN.delete) {
  const res = await api('/posts/' + encodeURIComponent(d.id), { method: 'DELETE' });
  if (res.ok || res.status === 204 || res.status === 404) { deleted++; summary.push('🗑️ حُذف ' + d.id); console.log('🗑️ حُذف ' + d.id); }
  else { deletedFail++; summary.push('❌ فشل حذف ' + d.id + ' (HTTP ' + res.status + ')'); console.error('❌ فشل حذف ' + d.id + ' (HTTP ' + res.status + ')'); }
}

for (const id of targets) {
  try {
    const got = await api('/posts/' + encodeURIComponent(id));
    if (!got.ok) throw new Error('قراءة HTTP ' + got.status);
    const post = await got.json();
    const next = fixContent(post.content, kindFor(id));
    if (next === String(post.content || '')) { summary.push('➖ بلا تغيير ' + id); continue; }
    const up = await api('/posts/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ content: next }) });
    if (!up.ok) throw new Error('تعديل HTTP ' + up.status);
    fixed++; summary.push('✏️ صُحّح ' + id); console.log('✏️ صُحّح ' + id);
  } catch (e) {
    fixFail++; summary.push('❌ فشل تصحيح ' + id + ': ' + String(e.message || e)); console.error('❌ ' + id + ': ' + String(e.message || e));
  }
}

const result = 'حُذف ' + deleted + '/' + PLAN.delete.length + ' · صُحّح ' + fixed + '/' + targets.length + ' · فشل ' + (deletedFail + fixFail);
console.log('\n' + result);
if (process.env.GITHUB_STEP_SUMMARY) {
  const md = '# تنظيف مقالات كوروفا\n\n**النتيجة:** ' + result + '\n\n' + summary.map(s => '- ' + s).join('\n') + '\n';
  await (await import('node:fs/promises')).writeFile(process.env.GITHUB_STEP_SUMMARY, md, { flag: 'a' });
}
if (deletedFail || fixFail) process.exit(3);
