#!/usr/bin/env node
/**
 * يحذف المقالات المعاودَة ويبقي نسخة واحدة لكل قصة.
 *   node scripts/korova-dedup.mjs --preview
 *   node scripts/korova-dedup.mjs --apply
 *
 * المشغّل الساعي يمنع رجوع المعاوَدة (حتى اللي يتنشر من Google Script).
 */
import { storyKey, similar, hoursBetween, isRefreshOk } from "./korova-dup-lib.mjs";

const args = new Set(process.argv.slice(2));
const APPLY = args.has("--apply");
const BLOG_ID = String(process.env.NEWS_BLOG_ID || "").trim() || "5853455550669758392";
const SITE = "https://korovasa.blogspot.com/";
const MAX = Math.min(20, Math.max(1, Number(process.env.MAX_DEL || 12)));

/** نبقّيو هاذو. الباقي في نفس القصة يتحذف. */
const KEEP_PATHS = new Set([
  "/2026/11/hary-ykhld-asmh-wymbly.html",
  "/2026/11/blog-post_8550.html",
  "/2026/10/blog-post_391.html",
  "/2026/10/blog-post_2990.html",
  "/2026/10/celtic-fc.html",
  "/2026/10/blog-post_337.html",
  "/2026/11/arsenal-lsbaq-skwt-wywnaytd.html",
]);

const EXTRA_DELETE = new Set([
  "/2026/10/celtic.html",
  "/2026/10/mbappe.html",
]);

function fail(msg) {
  console.error(msg);
  process.exit(1);
}
function secret(k) {
  return String(process.env[k] || "")
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/^['"]|['"]$/g, "")
    .replace(/\r/g, "")
    .trim();
}
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
function pathOf(url) {
  try {
    return new URL(url).pathname;
  } catch {
    return String(url || "");
  }
}

async function token() {
  const id = secret("GOOGLE_CLIENT_ID");
  const secretVal = secret("GOOGLE_CLIENT_SECRET");
  const refresh = secret("GOOGLE_REFRESH_TOKEN");
  if (!id || !secretVal || !refresh) fail("ناقص أسرار Google");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: id,
      client_secret: secretVal,
      refresh_token: refresh,
      grant_type: "refresh_token",
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) fail("OAuth فشل " + r.status);
  return j.access_token;
}

function api(tok, path, init = {}) {
  return fetch("https://www.googleapis.com/blogger/v3/blogs/" + encodeURIComponent(BLOG_ID) + path, {
    ...init,
    headers: {
      Authorization: "Bearer " + tok,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
}

async function listAll() {
  const out = [];
  let url = SITE + "feeds/posts/default?alt=json&max-results=50";
  for (let n = 0; n < 30 && url; n++) {
    const r = await fetch(url, { headers: { "User-Agent": "KorovaDedup/1.0" } });
    if (!r.ok) throw new Error("feed HTTP " + r.status);
    const data = await r.json();
    const feed = data.feed || {};
    for (const e of feed.entry || []) {
      let link = "";
      for (const L of e.link || []) if (L.rel === "alternate") link = L.href || "";
      const idRaw = String((e.id && e.id.$t) || "");
      const m = idRaw.match(/post-(\d+)/);
      out.push({
        id: m ? m[1] : "",
        title: String((e.title && e.title.$t) || ""),
        url: link,
        path: pathOf(link),
        published: String((e.published && e.published.$t) || ""),
      });
    }
    url = "";
    for (const L of feed.link || []) if (L.rel === "next") url = L.href;
  }
  return out;
}

function cluster(posts) {
  const groups = new Map();
  const add = (key, p) => {
    if (!key) return;
    if (!groups.has(key)) groups.set(key, []);
    const arr = groups.get(key);
    if (!arr.some((x) => x.id === p.id)) arr.push(p);
  };
  for (const p of posts) {
    let k = storyKey(p.title);
    const rest = k.startsWith("title:") ? k.slice(6).trim() : "";
    if (k.startsWith("title:") && rest.split(" ").filter(Boolean).length <= 2) {
      k = k + "@" + String(p.published || "").slice(0, 10);
    }
    add(k, p);
    const n = String(p.title || "");
    if (/إبسويتش|إيبسويتش|ابسويتش|ايبسويتش/i.test(n) && !/\(\s*\d+\s*[-–]\s*\d+\s*\)/.test(n)) {
      add("day:ipswich:" + String(p.published || "").slice(0, 10), p);
    }
  }

  for (let i = 0; i < posts.length; i++) {
    for (let j = i + 1; j < posts.length; j++) {
      const a = posts[i];
      const b = posts[j];
      if (/^ترتيب |^هدافو /.test(a.title) || /^ترتيب |^هدافو /.test(b.title)) continue;
      if (/^خبر رياضي/.test(a.title) && /^خبر رياضي/.test(b.title) && hoursBetween(a.published, b.published) > 18) continue;
      if (similar(a.title, b.title) < 0.9) continue;
      if (hoursBetween(a.published, b.published) > 36) continue;
      const ka = storyKey(a.title);
      const kb = storyKey(b.title);
      if (isRefreshOk(ka, hoursBetween(a.published, b.published))) continue;
      const key = ka.startsWith("topic:") ? ka : kb.startsWith("topic:") ? kb : "sim:" + [a.id, b.id].sort().join("-");
      add(key, a);
      add(key, b);
    }
  }
  return [...groups.entries()]
    .map(([key, items]) => ({ key, items: items.slice().sort((a, b) => String(a.published).localeCompare(String(b.published))) }))
    .filter((g) => g.items.length > 1);
}

function pickKeep(items) {
  const forced = items.find((p) => KEEP_PATHS.has(p.path));
  if (forced) return forced;
  return items[0];
}

async function main() {
  console.log(APPLY ? "🔧 apply — حذف المعاوَدين" : "👀 preview — بلا حذف");
  const posts = await listAll();
  console.log("📚 مقالات:", posts.length);
  const groups = cluster(posts).filter((g) => {
    if (g.items.length < 2) return false;
    if (g.key.startsWith("title:") && /هدافو |ترتيب /.test(g.key)) {
      const hrs = hoursBetween(g.items[0].published, g.items[g.items.length - 1].published);
      if (isRefreshOk(g.key, hrs)) return false;
    }
    return true;
  });

  const dels = [];
  const seenDel = new Set();
  const pushDel = (d, keepUrl, key) => {
    if (!d.id || seenDel.has(d.id) || KEEP_PATHS.has(d.path)) return;
    seenDel.add(d.id);
    dels.push({ ...d, keep: keepUrl || "", key: key || "" });
  };
  for (const p of posts) {
    if (EXTRA_DELETE.has(p.path)) {
      console.log("📦 extra · نحذف: " + p.title + "\n         " + p.url);
      pushDel(p, "", "extra");
    }
  }
  for (const g of groups) {
    const keep = pickKeep(g.items);
    const drop = g.items.filter((p) => p.id !== keep.id && !KEEP_PATHS.has(p.path));
    if (!drop.length) continue;
    console.log("\n📦 " + g.key);
    console.log("   نبقي: " + keep.published.slice(0, 16) + " · " + keep.title);
    console.log("         " + keep.url);
    for (const d of drop) {
      console.log("   نحذف: " + d.published.slice(0, 16) + " · " + d.title);
      console.log("         " + d.url);
      pushDel(d, keep.url, g.key);
    }
  }

  console.log("\n🗑️ للحدف:", dels.length, "| حد الدورة:", MAX);
  if (!dels.length) {
    console.log("✅ ما كاش معاوَدين.");
    return;
  }
  if (!APPLY) {
    console.log(JSON.stringify({ apply: false, scanned: posts.length, groups: groups.length, would_delete: dels.length }));
    return;
  }

  const tok = await token();
  let deleted = 0;
  let errors = 0;
  for (const d of dels) {
    if (deleted >= MAX) {
      console.log("⏹️ MAX_DEL=" + MAX + " — الباقي الدورة الجاية.");
      break;
    }
    try {
      const r = await api(tok, "/posts/" + encodeURIComponent(d.id), { method: "DELETE" });
      if (r.status === 429) {
        console.log("🚫 429 — نوقفو.");
        break;
      }
      if (!(r.ok || r.status === 204 || r.status === 404)) {
        throw new Error("HTTP " + r.status + " " + (await r.text()).slice(0, 160));
      }
      deleted++;
      console.log("✅ تحذف:", d.title);
      await sleep(400);
    } catch (e) {
      errors++;
      console.log("⚠️ " + d.title + " · " + e);
    }
  }
  console.log(JSON.stringify({ apply: true, scanned: posts.length, deleted, errors, remaining: Math.max(0, dels.length - deleted) }));
}

main().catch((e) => fail(String(e && e.message ? e.message : e)));
