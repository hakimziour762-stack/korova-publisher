#!/usr/bin/env node
/**
 * KOROVA — فحص حي: تكرار + أخطاء نصية + تصحيح وقائع من مصادر المقال
 *   node scripts/korova-site-cleanup.mjs --self-test | --preview | --apply
 * المصادر: روابط «مرجع الوقائع» / «المراجع والمصادر» في المقال،
 *         + scripts/korova-cleanup-sources.txt إن وُجد،
 *         + CLEANUP_SOURCE_HOSTS / CLEANUP_SOURCE_FEEDS،
 *         + فيفا / يويفا / كاف / كونميبول + فابريزيو رومانو للأخبار.
 *         + RSS الناشرين المعتمدين. ما ننسخوش نص المصدر (أدسنس).
 */
import { readFile } from "node:fs/promises";

const args = new Set(process.argv.slice(2));
const SELF_TEST = args.has("--self-test");
const APPLY = args.has("--apply");
const BLOG_ID = String(process.env.NEWS_BLOG_ID || "").trim() || "5853455550669758392";
const SITE = "https://korovasa.blogspot.com/";
const MAX_DELETE_PER_RUN = 40;
const MAX_FIX_PER_RUN = 80;
const MAX_SOURCE_FETCH = 28;

export const SCRIPT_MAP = [
  ["במאי", "مايو"],
  ["비록", "رغم أن"],
  ["位置ي", "الموقفي"],
  ["基础技术ية", "تقنية"],
  ["جلاسнер", "جلاسنر"],
  ["יבל", "يبل"],
  ["\u05E5", "كض"],
  ["בעקבות", "إثر"],
  ["而现在", "والآن"]
];
const BELLOUMI_FROM = "أنهى بلومي الحملة الهداف برصيد أربعة أهداف، وتصدر قائمة هدافي التصفيات برصيد ستة من أصل 16 هدفًا جزائريًا";
const BELLOUMI_TO = "أنهى بلومي الحملة برصيد أربعة أهداف من أصل 16 هدفًا جزائريًا في التصفيات";
const realPotm = (v) => /\bvs\b|×|\bFT\b/i.test(String(v || ""));
const POTM_RE = /(رجل المباراة \(POTM\):\s*🔥\s*)([^<\n]{2,60}?)(\s*<)/g;
const FOREIGN_RE = /[\u0590-\u05FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0400-\u04FF\u0370-\u03FF]/;

const OFFICIAL_HOSTS = [
  "fifa.com", "fifa.org", "inside.fifa.com", "fifatrainingcentre.com",
  "uefa.com", "uefa.org",
  "cafonline.com",
  "conmebol.com",
  "the-afc.com",
  "concacaf.com",
  "oceaniafootball.com",
  "faf.dz", "lfp.dz",
  "cbf.com.br", "afa.com.ar", "thefa.com", "rfef.es", "dfb.de", "figc.it", "fff.fr",
  "premierleague.com", "laliga.com", "bundesliga.com", "seriea.com", "legaseriea.it",
  "ligue1.com", "lfp.fr", "mlssoccer.com", "eredivisie.eu",
  "aljazeera.net", "france24.com", "bbc.com", "bbc.co.uk", "theguardian.com",
  "cnn.com", "arabic.cnn.com", "reuters.com", "apnews.com", "skysports.com", "goal.com",
  "ennaharonline.com", "echoroukonline.com", "elwatan.com", "elmoudjahid.com",
  "competition.dz", "dzfoot.com", "lagazettedufennec.com", "nytimes.com",
  "theathletic.com", "givemesport.com", "caughtoffside.com", "thedailybriefing.io",
  "lequipe.fr", "transfermarkt.com", "transfermarkt.us", "transfermarkt.de", "transfermarkt.co.uk"
];
const SOURCE_FEEDS = [
  "https://www.conmebol.com/feed/",
  "https://www.caughtoffside.com/author/fabrizio-romano/feed/",
  "https://feeds.bbci.co.uk/sport/football/rss.xml",
  "https://www.theguardian.com/football/rss",
  "https://www.skysports.com/rss/11095",
  "https://www.dzfoot.com/feed",
  "https://lagazettedufennec.com/feed/",
  "https://www.ennaharonline.com/sport/feed/",
  "https://www.echoroukonline.com/sport/feed/",
  "https://www.nytimes.com/athletic/rss/football/",
  "https://thedailybriefing.io/feed"
];
const SOURCE_PAGES = [
  { id: "fifa", url: "https://www.fifa.com/en/articles" },
  { id: "fifa-inside", url: "https://inside.fifa.com" },
  { id: "uefa", url: "https://www.uefa.com/news-media/news/" },
  { id: "caf", url: "https://www.cafonline.com/news/" },
  { id: "conmebol", url: "https://www.conmebol.com/" },
  { id: "afc", url: "https://www.the-afc.com/en/national/afc_asian_cup/news.html" },
  { id: "concacaf", url: "https://www.concacaf.com/news/index" },
  { id: "romano-tg", url: "https://t.me/s/FabrizioRomanoTG", kind: "telegram" }
];

/** تصحيح وقائع: يتنفّذ إلا إذا المصدر أكّد (ما عدا التناقض الداخلي). ما ننسخوش المصدر. */
export const FACT_RULES = [
  {
    id: "jobe-dortmund",
    postHas: [/جود بيلينغهام/, /دورتموند/],
    sourceHas: [/Jobe Bellingham/i, /Jobe/i],
    apply: (c) => c.split("جود بيلينغهام").join("جوب بيلينغهام"),
    identity: true
  },
  {
    id: "docherty",
    postHas: [/توخيري/],
    sourceHas: [/Tony Docherty|Docherty/i],
    apply: (c) => c.split("توخيري").join("دوهرتي")
  }
];

export function fixContent(content) {
  let c = String(content == null ? "" : content);
  for (const [from, to] of SCRIPT_MAP) c = c.split(from).join(to);
  c = c.replace(POTM_RE, (m, a, v, tail) => (realPotm(v) ? a + "غير متوفر" + tail : m));
  c = c.replace(/المجموعة العاشرة/g, "المجموعة J").replace(/المجموعة الـ10/g, "المجموعة J");
  c = c.replace(BELLOUMI_FROM, BELLOUMI_TO);
  return c;
}

export function applyFactRules(content, sourceText) {
  let c = String(content == null ? "" : content);
  const src = String(sourceText || "");
  for (const rule of FACT_RULES) {
    if (!rule.postHas.every((rx) => rx.test(c))) continue;
    const confirmed = !rule.sourceHas || !rule.sourceHas.length || rule.sourceHas.some((rx) => rx.test(src));
    if (!confirmed && !rule.identity) continue;
    c = rule.apply(c);
  }
  return c;
}

export function plannedContent(content, sourceText) {
  return applyFactRules(fixContent(content), sourceText);
}

function hostOf(value) {
  try {
    const u = new URL(String(value || "").trim());
    if (u.protocol !== "https:") return "";
    return String(u.hostname || "").toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function extraList(raw) {
  return String(raw || "").split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
}

export function allowedHosts(extraHosts) {
  const extra = extraList(extraHosts).map((h) => h.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "").toLowerCase());
  return OFFICIAL_HOSTS.concat(extra).filter((x, i, a) => x && a.indexOf(x) === i);
}

export function isAllowedSourceUrl(value, extraHosts) {
  const h = hostOf(value);
  if (!h) return false;
  if (/\.(jpg|jpeg|png|gif|webp|svg|css|js)(\?|$)/i.test(value)) return false;
  if (/blogspot\.com$|blogger\.com$|googleusercontent\.com$|workers\.dev$/.test(h)) return false;
  if (h === "t.me") {
    try {
      return /^\/(?:s\/)?FabrizioRomanoTG(?:\/\d+)?\/?$/i.test(new URL(String(value)).pathname);
    } catch {
      return false;
    }
  }
  return allowedHosts(extraHosts).some((d) => h === d || h.endsWith("." + d));
}

export function extractSourceUrls(html, extraHosts) {
  const seen = new Set();
  const out = [];
  const raw = String(html || "").replace(/&amp;/g, "&");
  const re = /https:\/\/[^\s"'<>]+/gi;
  let m;
  while ((m = re.exec(raw))) {
    let href = m[0].replace(/[).,;]+$/, "");
    try { href = decodeURI(href); } catch { /* keep */ }
    if (!isAllowedSourceUrl(href, extraHosts) || seen.has(href)) continue;
    seen.add(href);
    out.push(href);
  }
  return out;
}

function needsFix(content, sourceText) {
  const raw = String(content == null ? "" : content);
  return plannedContent(raw, sourceText) !== raw;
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
  const jobePost = "جود بيلينغهام لاعب بوروسيا دورتموند";
  assert(applyFactRules(jobePost, "Jobe Bellingham earns England call-up").includes("جوب بيلينغهام"), "جود+دورتموند ← جوب إذا المصدر Jobe");
  assert(applyFactRules("توخيري مدرب منتخب اسكتلندا", "Tony Docherty").includes("دوهرتي"), "توخيري ← دوهرتي إذا المصدر Docherty");
  assert(applyFactRules("توخيري مدرب", "unrelated source") === "توخيري مدرب", "بدون تأكيد المصدر ما نبدّلوش الاسم");
  const bbc = 'مرجع الوقائع: <a href="https://www.bbc.co.uk/sport/football/articles/cm4g114p9e7go">BBC Sport</a>';
  assert(extractSourceUrls(bbc).includes("https://www.bbc.co.uk/sport/football/articles/cm4g114p9e7go"), "استخراج رابط BBC من مرجع الوقائع");
  assert(extractSourceUrls('<a href="https://evil.example/x">x</a>').length === 0, "رابط خارج القائمة يُرفض");
  assert(isAllowedSourceUrl("https://www.fifa.com/en/articles"), "فيفا مسموح");
  assert(isAllowedSourceUrl("https://www.uefa.com/news-media/news/"), "يويفا مسموح");
  assert(isAllowedSourceUrl("https://www.cafonline.com/news/x"), "كاف مسموح");
  assert(isAllowedSourceUrl("https://www.conmebol.com/feed/"), "كونميبول مسموح");
  assert(isAllowedSourceUrl("https://t.me/s/FabrizioRomanoTG"), "فابريزيو رومانو تلغرام مسموح");
  assert(!isAllowedSourceUrl("https://t.me/s/randomchannel"), "تلغرام عشوائي يُرفض");
  assert(!needsFix("نص سليم", "") && needsFix(BELLOUMI_FROM, ""), "needsFix");
  console.log("الفحص الذاتي نجح: 20/20");
  process.exit(0);
}

function atomPostId(raw) {
  const m = String(raw || "").match(/post-(\d+)/);
  return m ? m[1] : "";
}

function env(k) { return String(process.env[k] || "").trim(); }

async function loadExtraSourcesFile() {
  const paths = ["scripts/korova-cleanup-sources.txt", "korova-cleanup-sources.txt"];
  for (const p of paths) {
    try {
      const txt = await readFile(p, "utf8");
      const lines = txt.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
      return lines;
    } catch { /* optional */ }
  }
  return [];
}

function splitExtraLines(lines) {
  const hosts = [];
  const feeds = [];
  for (const line of lines) {
    if (/^https:\/\//i.test(line)) {
      if (/rss|feed|atom/i.test(line) || line.endsWith(".xml")) feeds.push(line);
      else feeds.push(line);
    } else hosts.push(line.replace(/^www\./, "").toLowerCase());
  }
  return { hosts, feeds };
}

async function fetchText(url, timeoutMs) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs || 8000);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: ctl.signal,
      headers: {
        Accept: "application/rss+xml, application/atom+xml, text/html;q=0.9, */*;q=0.5",
        "User-Agent": "KorovaCleanup/1.0"
      }
    });
    if (res.status !== 200) {
      try { if (res.body) await res.body.cancel(); } catch { /* ignore */ }
      return { ok: false, code: res.status, text: "" };
    }
    const text = String(await res.text()).slice(0, 180000);
    return { ok: true, code: 200, text };
  } catch (e) {
    return { ok: false, code: 0, text: "", error: String(e.message || e).slice(0, 120) };
  } finally {
    clearTimeout(t);
  }
}

function xmlTag(block, tag) {
  const m = new RegExp("<" + tag + "\\b[^>]*>([\\s\\S]*?)</" + tag + ">", "i").exec(block);
  if (!m) return "";
  return String(m[1]).replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1")
    .replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

function parseRss(xml) {
  const items = [];
  const chunks = String(xml || "").split(/<item[\s>]/i).slice(1);
  for (const ch of chunks) {
    items.push({
      title: xmlTag(ch, "title"),
      desc: xmlTag(ch, "description"),
      link: xmlTag(ch, "link")
    });
  }
  const entries = String(xml || "").split(/<entry[\s>]/i).slice(1);
  for (const ch of entries) {
    items.push({
      title: xmlTag(ch, "title"),
      desc: xmlTag(ch, "summary") || xmlTag(ch, "content"),
      link: xmlTag(ch, "id")
    });
  }
  return items;
}

function parseTelegram(html) {
  const out = [];
  const blocks = String(html || "").split(/<div\b[^>]*class=["'][^"']*\btgme_widget_message\s[^"']*["'][^>]*data-post=["']/i).slice(1);
  for (const b of blocks) {
    const txt = /<div\b[^>]*class=["'][^"']*tgme_widget_message_text[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(b);
    if (txt) out.push(stripHtml(txt[1]));
  }
  return out;
}

function parseHtmlNews(html) {
  const bits = [];
  const raw = String(html || "");
  for (const m of raw.matchAll(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/gi)) bits.push(m[1]);
  for (const m of raw.matchAll(/"(?:headline|title)"\s*:\s*"([^"]{8,180})"/g)) bits.push(m[1]);
  for (const m of raw.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi)) {
    const t = stripHtml(m[1]);
    if (t.length >= 8 && t.length <= 180) bits.push(t);
  }
  bits.push(stripHtml(raw).slice(0, 8000));
  return bits;
}

function stripHtml(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"").replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ").trim();
}

async function poolMap(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  }
  const n = Math.min(limit, items.length) || 1;
  await Promise.all(Array.from({ length: n }, worker));
  return out;
}

async function buildCorpus(posts, extraHosts, extraFeeds) {
  const feeds = SOURCE_FEEDS.concat(extraFeeds).filter((x, i, a) => x && a.indexOf(x) === i);
  const rssBits = [];
  const feedResults = await poolMap(feeds, 5, (url) => fetchText(url, 7000));
  let rssOk = 0;
  for (let i = 0; i < feeds.length; i++) {
    const r = feedResults[i];
    if (!r.ok) continue;
    rssOk++;
    const items = parseRss(r.text);
    for (const it of items) rssBits.push([it.title, it.desc].join(" "));
  }

  const officialResults = await poolMap(SOURCE_PAGES, 4, (p) => fetchText(p.url, p.kind === "telegram" ? 10000 : 8000));
  let officialOk = 0;
  for (let i = 0; i < SOURCE_PAGES.length; i++) {
    const r = officialResults[i];
    const src = SOURCE_PAGES[i];
    if (!r.ok) continue;
    officialOk++;
    if (src.kind === "telegram") rssBits.push(...parseTelegram(r.text));
    else rssBits.push(...parseHtmlNews(r.text));
  }
  const rssText = rssBits.join("\n");

  const urlSet = new Set();
  const postUrls = new Map();
  for (const p of posts) {
    const urls = extractSourceUrls(p.content, extraHosts);
    postUrls.set(p.id, urls);
    for (const u of urls) urlSet.add(u);
  }
  const wanted = [...urlSet].slice(0, MAX_SOURCE_FETCH);
  const pageText = new Map();
  const pages = await poolMap(wanted, 5, (url) => fetchText(url, 8000));
  let pagesOk = 0;
  for (let i = 0; i < wanted.length; i++) {
    const r = pages[i];
    if (!r.ok) continue;
    pagesOk++;
    pageText.set(wanted[i], stripHtml(r.text).slice(0, 12000));
  }
  return {
    rssText,
    rssOk,
    officialOk,
    pagesOk,
    pagesTried: wanted.length,
    textFor(id) {
      const urls = postUrls.get(id) || [];
      const parts = urls.map((u) => pageText.get(u) || "").filter(Boolean);
      return parts.join("\n") + "\n" + rssText;
    }
  };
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

function planFrom(posts, corpus) {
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
    const src = corpus ? corpus.textFor(p.id) : "";
    if (needsFix(p.content, src)) fixes.push({ id: p.id, title: p.title });
  }
  return { deletes, fixes };
}

const fileExtra = splitExtraLines(await loadExtraSourcesFile());
const extraHosts = extraList(env("CLEANUP_SOURCE_HOSTS")).concat(fileExtra.hosts).join(",");
const extraFeeds = extraList(env("CLEANUP_SOURCE_FEEDS")).concat(fileExtra.feeds);

const posts = await fetchPublicPosts();
const corpus = await buildCorpus(posts, extraHosts, extraFeeds);
const planned = planFrom(posts, corpus);

console.log("=== فحص مقالات الموقع ===");
console.log("المدونة: " + BLOG_ID + " | الموقع: " + SITE);
console.log("المفحوص: " + posts.length + " مقالًا");
console.log("مصادر RSS: " + corpus.rssOk + " | فيفا/يويفا/كاف/كونميبول/رومانو: " + corpus.officialOk + " | صفحات المقال: " + corpus.pagesOk + "/" + corpus.pagesTried);
console.log("نسخ مكررة للحذف: " + planned.deletes.length);
console.log("مقالات فيها أخطاء (نص أو وقائع): " + planned.fixes.length);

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
const liveCorpus = await buildCorpus(live, extraHosts, extraFeeds);
const work = planFrom(live, liveCorpus);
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
    const next = plannedContent(post.content, liveCorpus.textFor(f.id));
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
  await import("node:fs/promises").then((fs) => fs.writeFile(process.env.GITHUB_STEP_SUMMARY, md, { flag: "a" }));
}
if (deletedFail || fixFail) process.exit(3);
