#!/usr/bin/env node
/**
 * KOROVA — فحص حي وتنظيف مقالات الموقع
 *   node scripts/korova-site-cleanup.mjs --self-test
 *   node scripts/korova-site-cleanup.mjs --preview
 *   node scripts/korova-site-cleanup.mjs --apply
 */
const args = new Set(process.argv.slice(2));
const SELF_TEST = args.has("--self-test");
const APPLY = args.has("--apply");
const BLOG_ID = String(process.env.NEWS_BLOG_ID || "").trim() || "5853455550669758392";
const SITE = "https://korovasa.blogspot.com/";
const MAX_DELETE_PER_RUN = 40;
const MAX_FIX_PER_RUN = 80;

export const SCRIPT_MAP = [
  ["במאי", "مايو"],
  ["비록", "رغم أن"],
  ["位置ي", "الموقفي"],
  ["基础技术ية", "تقنية"],
  ["جلاسнер", "جلاسنر"],
  ["יבל", "يبل"],
  ["\u05E5", "كض"],
  ["בעקבות", "إثر"],
  ["而现在", "والآن"],
  ["سبيغيت", "سبيغيت"]
];
const BELLOUMI_FROM = "أنهى بلومي الحملة الهداف برصيد أربعة أهداف، وتصدر قائمة هدافي التصفيات برصيد ستة من أصل 16 هدفًا جزائريًا";
const BELLOUMI_TO = "أنهى بلومي الحملة برصيد أربعة أهداف من أصل 16 هدفًا جزائريًا في التصفيات";
const realPotm = (v) => /\bvs\b|×|\bFT\b/i.test(String(v || ""));
const POTM_RE = /(رجل المباراة \(POTM\):\s*🔥\s*)([^<\n]{2,60}?)(\s*<)/g;
const FOREIGN_RE = /[\u0590-\u05FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0400-\u04FF\u0370-\u03FF]/;

export function fixContent(content) {
  let c = String(content == null ? "" : content);
  for (const [from, to] of SCRIPT_MAP) c = c.split(from).join(to);
  c = c.replace(POTM_RE, (m, a, v, tail) => (realPotm(v) ? a + "غير متوفر" + tail : m));
  c = c.replace(/المجموعة العاشرة/g, "المجموعة J").replace(/المجموعة الـ10/g, "المجموعة J");
  c = c.replace(BELLOUMI_FROM, BELLOUMI_TO);
  return c;
}

function needsFix(content) {
  return fixContent(content) !== String(content == null ? "" : content);
}

if (SELF_TEST) {
  const assert = (cond, msg) => { if (!cond) { console.error("❌ " + msg); process.exit(1); } console.log("✅ " + msg); };
  assert(fixContent("مباراة أمام المجر במאי 1947").includes("مايو"), "عبرية ← مايو");
  assert(!FOREIGN_RE.test(fixContent("وفي 비록 خسر اللقب")), "كورية ← رغم أن");
  assert(!FOREIGN_RE.test(fixContent("التفوق العددي وال位置ي")), "صينية ← الموقفي");
  assert(!FOREIGN_RE.test(fixContent("جلاسнер، الذي اعتاد")), "سيريلية داخل اسم ← جلاسنر");
  assert(fixContent("<text>🌟 رجل المباراة (POTM): 🔥 أتالانتا vs بارما</text>").includes("غير متوفر"), "رجل مباراة = مباراة ← غير متوفر");
  assert(fixContent("<text>🌟 رجل المباراة (POTM): 🔥 كيليان مبابي</text>").includes("كيليان مبابي"), "اسم لاعب حقيقي لا يُمس");
  assert(fixContent("ضمن الجولة الأخيرة من المجموعة العاشرة بكأس العالم").includes("المجموعة J"), "المجموعة العاشرة ← J");
  assert(fixContent(BELLOUMI_FROM) === BELLOUMI_TO, "تناقض بلومي يُزال");
  assert(needsFix(BELLOUMI_FROM) && !needsFix("نص سليم"), "needsFix");
  console.log("الفحص الذاتي نجح: 9/9");
  process.exit(0);
}

function atomPostId(raw) {
  const m = String(raw || "").match(/post-(\d+)/);
  return m ? m[1] : "";
}

async function fetchPublicPosts() {
  const out = [];
  let url = SITE + "feeds/posts/default?alt=json&max-results=50";
  for (let page = 0; page < 20 && url; page++) {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error("feed HTTP " + res.status);
    const data = await res.json();
    const feed = data.feed || {};
    for (const e of feed.entry || []) {
      const id = atomPostId((e.id && e.id.$t) || "");
      if (!id) continue;
      out.push({
        id,
        title: String((e.title && e.title.$t) || "").trim(),
        published: String((e.published && e.published.$t) || ""),
        content: String((e.content && e.content.$t) || (e.summary && e.summary.$t) || "")
      });
    }
    url = "";
    for (const L of feed.link || []) if (L.rel === "next") url = L.href;
  }
  return out;
}

function env(k) { return String(process.env[k] || "").trim(); }

async function googleToken() {
  if (!env("GOOGLE_CLIENT_ID") || !env("GOOGLE_CLIENT_SECRET") || !env("GOOGLE_REFRESH_TOKEN")) {
    throw new Error("missing_google_secrets");
  }
  const body = new URLSearchParams({
    client_id: env("GOOGLE_CLIENT_ID"),
    client_secret: env("GOOGLE_CLIENT_SECRET"),
    refresh_token: env("GOOGLE_REFRESH_TOKEN"),
    grant_type: "refresh_token"
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error("تعذر تجديد Google OAuth (HTTP " + res.status + ")");
  return data.access_token;
}

function api(token, path, init = {}) {
  return fetch("https://www.googleapis.com/blogger/v3/blogs/" + encodeURIComponent(BLOG_ID) + path, {
    ...init,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(init.headers || {}) }
  });
}

async function fetchApiPosts(token) {
  const out = [];
  let pageToken = "";
  for (let page = 0; page < 30; page++) {
    const qs = new URLSearchParams({ maxResults: "50", status: "live", fetchBodies: "true" });
    if (pageToken) qs.set("pageToken", pageToken);
    const res = await api(token, "/posts?" + qs.toString());
    if (!res.ok) throw new Error("list HTTP " + res.status);
    const data = await res.json();
    for (const p of data.items || []) {
      out.push({
        id: String(p.id || ""),
        title: String(p.title || "").trim(),
        published: String(p.published || ""),
        content: String(p.content || "")
      });
    }
    pageToken = data.nextPageToken || "";
    if (!pageToken) break;
  }
  return out;
}

function planFrom(posts) {
  const byTitle = new Map();
  for (const p of posts) {
    const key = p.title || "";
    if (!key) continue;
    if (!byTitle.has(key)) byTitle.set(key, []);
    byTitle.get(key).push(p);
  }
  const deletes = [];
  for (const [, rows] of byTitle) {
    if (rows.length < 2) continue;
    rows.sort((a, b) => String(a.published).localeCompare(String(b.published)));
    const keep = rows[0];
    for (const extra of rows.slice(1)) {
      deletes.push({ id: extra.id, duplicate_of_title: keep.title, keep_id: keep.id });
    }
  }
  const deleteIds = new Set(deletes.map((d) => d.id));
  const fixes = [];
  for (const p of posts) {
    if (deleteIds.has(p.id)) continue;
    if (needsFix(p.content)) fixes.push({ id: p.id, title: p.title });
  }
  return { deletes, fixes };
}

const posts = await fetchPublicPosts();
const planned = planFrom(posts);

console.log("=== فحص مقالات الموقع ===");
console.log("المدونة: " + BLOG_ID + " | الموقع: " + SITE);
console.log("المفحوص: " + posts.length + " مقالًا");
console.log("نسخ مكررة للحذف: " + planned.deletes.length);
console.log("مقالات فيها أخطاء نصية: " + planned.fixes.length);

if (!APPLY) {
  for (const d of planned.deletes.slice(0, 8)) console.log("  🗑️ " + d.id + " — " + String(d.duplicate_of_title).slice(0, 70));
  if (planned.deletes.length > 8) console.log("  … و" + (planned.deletes.length - 8) + " أخرى");
  for (const f of planned.fixes.slice(0, 8)) console.log("  ✏️ " + f.id + " — " + String(f.title).slice(0, 70));
  if (planned.fixes.length > 8) console.log("  … و" + (planned.fixes.length - 8) + " أخرى");
  console.log("\nمعاينة فقط. للتنفيذ: --apply (كرون أو Run workflow → apply).");
  process.exit(0);
}

let token;
try {
  token = await googleToken();
} catch (e) {
  if (String(e.message) === "missing_google_secrets") {
    console.error("⛔ أسرار Google غير موجودة في بيئة التشغيل.");
    process.exit(2);
  }
  throw e;
}

const live = await fetchApiPosts(token);
const work = planFrom(live);
const delList = work.deletes.slice(0, MAX_DELETE_PER_RUN);
const fixList = work.fixes.slice(0, MAX_FIX_PER_RUN);
const deletedIds = new Set();
const summary = [];
let deleted = 0, deletedFail = 0, fixed = 0, fixFail = 0, skipped = 0;

for (const d of delList) {
  const res = await api(token, "/posts/" + encodeURIComponent(d.id), { method: "DELETE" });
  if (res.ok || res.status === 204 || res.status === 404) {
    deleted++;
    deletedIds.add(d.id);
    summary.push("🗑️ حُذف " + d.id);
    console.log("🗑️ حُذف " + d.id);
  } else {
    deletedFail++;
    summary.push("❌ فشل حذف " + d.id + " (HTTP " + res.status + ")");
    console.error("❌ فشل حذف " + d.id + " (HTTP " + res.status + ")");
  }
}

for (const f of fixList) {
  if (deletedIds.has(f.id)) { skipped++; continue; }
  try {
    const got = await api(token, "/posts/" + encodeURIComponent(f.id));
    if (got.status === 404) { skipped++; continue; }
    if (!got.ok) throw new Error("قراءة HTTP " + got.status);
    const post = await got.json();
    const next = fixContent(post.content);
    if (next === String(post.content || "")) { skipped++; continue; }
    const up = await api(token, "/posts/" + encodeURIComponent(f.id), {
      method: "PATCH",
      body: JSON.stringify({ content: next })
    });
    if (!up.ok) throw new Error("تعديل HTTP " + up.status);
    fixed++;
    summary.push("✏️ صُحّح " + f.id);
    console.log("✏️ صُحّح " + f.id);
  } catch (e) {
    fixFail++;
    summary.push("❌ فشل تصحيح " + f.id + ": " + String(e.message || e));
    console.error("❌ " + f.id + ": " + String(e.message || e));
  }
}

const result = "حُذف " + deleted + "/" + delList.length + " · صُحّح " + fixed + " · تُخطّي " + skipped + " · فشل " + (deletedFail + fixFail);
console.log("\n" + result);
if (process.env.GITHUB_STEP_SUMMARY) {
  const md = "# تنظيف مقالات كوروفا\n\n**النتيجة:** " + result + "\n\n" + summary.map((s) => "- " + s).join("\n") + "\n";
  const fs = await import("node:fs/promises");
  await fs.writeFile(process.env.GITHUB_STEP_SUMMARY, md, { flag: "a" });
}
if (deletedFail || fixFail) process.exit(3);
