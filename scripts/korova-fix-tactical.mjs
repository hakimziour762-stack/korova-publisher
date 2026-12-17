#!/usr/bin/env node
/**
 * مصحّح مقالات التحليل التكتيكي على بلوجر.
 * يمرّ على كل وسم تحليل-تكتيكي، يقارن مع تفاصيل المباراة من ووركر كوروفا،
 * يعمّر التبديلات الفاضية، يشيل التكرار، ويترجم خردة الفار.
 *
 *   node scripts/korova-fix-tactical.mjs --preview
 *   node scripts/korova-fix-tactical.mjs --apply
 *
 * أسرار GH: GOOGLE_CLIENT_ID · GOOGLE_CLIENT_SECRET · GOOGLE_REFRESH_TOKEN
 * متغير: NEWS_BLOG_ID
 */
const args = new Set(process.argv.slice(2));
const APPLY = args.has("--apply");
const BLOG_ID = String(process.env.NEWS_BLOG_ID || "").trim() || "5853455550669758392";
const WORKER = String(process.env.KOROVA_MATCH_WORKER || "https://korovasa.hakimziour762.workers.dev").replace(/\/+$/, "");
const SITE = "https://korovasa.blogspot.com/";
const LABEL = "تحليل-تكتيكي";
const MAX = Math.min(20, Math.max(1, Number(process.env.MAX_FIX || 12)));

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
function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
  if (!r.ok || !j.access_token) fail("OAuth فشل " + r.status + " (" + (j.error || "") + ")");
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

async function listTacticalFeed() {
  const out = [];
  let url =
    SITE +
    "feeds/posts/default/-/" +
    encodeURIComponent(LABEL) +
    "?alt=json&max-results=50";
  for (let n = 0; n < 20 && url; n++) {
    const r = await fetch(url, { headers: { "User-Agent": "KorovaTacticalFix/1.0" } });
    if (!r.ok) throw new Error("feed HTTP " + r.status);
    const data = await r.json();
    const feed = data.feed || {};
    for (const e of feed.entry || []) {
      let link = "";
      for (const L of e.link || []) if (L.rel === "alternate") link = L.href || "";
      const idRaw = String((e.id && e.id.$t) || "");
      const m = idRaw.match(/post-(\d+)/);
      const content = (e.content && e.content.$t) || (e.summary && e.summary.$t) || "";
      out.push({
        id: m ? m[1] : "",
        title: String((e.title && e.title.$t) || ""),
        url: link,
        published: String((e.published && e.published.$t) || ""),
        html: String(content || ""),
        labels: (e.category || []).map((c) => c.term).filter(Boolean),
      });
    }
    url = "";
    for (const L of feed.link || []) if (L.rel === "next") url = L.href;
  }
  return out;
}

function varAr(s) {
  return String(s || "")
    .replace(/ييللاو\s*كارد\s*كانسيلليد/gi, "إلغاء بطاقة صفراء")
    .replace(/ريد\s*كارد\s*كانسيلليد/gi, "إلغاء بطاقة حمراء")
    .replace(/ريد\s*كارد/gi, "بطاقة حمراء")
    .replace(/ييللاو\s*كارد/gi, "بطاقة صفراء")
    .replace(/yellow\s*card\s*cancelled/gi, "إلغاء بطاقة صفراء")
    .replace(/red\s*card\s*cancelled/gi, "إلغاء بطاقة حمراء")
    .replace(/goal\s*cancelled/gi, "هدف ملغى");
}

function hasPreviewShell(html) {
  const t = String(html || "");
  return /<!doctype|<html\b|<head\b/i.test(t) || t.includes("معاينة غير منشورة") || /<script\b/i.test(t) || t.includes("data:font/woff");
}

function unwrapPreviewDoc(html) {
  const raw = String(html || "");
  if (!hasPreviewShell(raw)) return { html: raw, title: "" };
  const h1Match = raw.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const extractedTitle = h1Match ? h1Match[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
  let out = raw;
  const startMarkers = ["<!-- KOROVA_TACTICS_ENGINE:v1 -->", "<!-- KOROVA_TACTICAL_LAYOUT:", '<div class="ktn-news'];
  let start = -1;
  for (const mk of startMarkers) {
    const idx = out.indexOf(mk);
    if (idx >= 0) { start = idx; break; }
  }
  if (start >= 0) out = out.slice(start);
  else {
    const bodyM = out.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyM) out = bodyM[1];
  }
  const endMain = out.search(/<\/main\s*>/i);
  if (endMain > 0) out = out.slice(0, endMain);
  out = out
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<div\b[^>]*class="[^"]*preview[^"]*"[^>]*>[\s\S]*?معاينة غير منشورة[\s\S]*?<\/div>/gi, "")
    .replace(/<!--\s*Cairo font license[\s\S]*?-->/gi, "")
    .trim();
  const opens = (out.match(/<div\b/gi) || []).length;
  const closes = (out.match(/<\/div\s*>/gi) || []).length;
  if (opens > closes) out += "</div>".repeat(opens - closes);
  return { html: out, title: extractedTitle };
}

function needsFix(html) {
  const t = String(html || "");
  if (hasPreviewShell(t)) return true;
  if (/لا توجد بيانات.{0,80}تبديل/.test(t)) return true;
  if (/ييللاو\s*كارد|ريد\s*كارد|Yellow Card Cancelled|Red Card Cancelled/i.test(t)) return true;
  if (/##\s*1\.\s*♟️/.test(t) && /ماذا بعد/.test(t)) return true;
  if (!/🔄\s*التبديلات/.test(t) && /KOROVA TACTICS|تحليل تكتيكي/.test(t)) return true;
  return false;
}

function trimDupHtml(html) {
  return String(html || "").replace(
    /(<h3[^>]*>[\s\S]*?6\.\s*🔮\s*ماذا بعد[\s\S]*?<\/h3>\s*<p[^>]*>)([\s\S]*?)(<\/p>)/,
    (_, a, body, c) => {
      const cut = body.search(/##\s*1\.|1\.\s*♟️\s*القصة|##\s*2\.\s*⏱️/);
      if (cut > 50) body = body.slice(0, cut).replace(/\s+$/g, "");
      return a + body + c;
    }
  );
}

function subFromRow(s, match) {
  if (!s) return null;
  let pIn = String(s.player_in || s.in || s.substitution_in || "").trim();
  let pOut = String(s.player_out || s.out || s.substitution_out || "").trim();
  let team = String(s.team || "").trim();
  const hs = s.home_scorer;
  const as = s.away_scorer;
  if (hs && typeof hs === "object") {
    pIn = String(hs.in || hs.player_in || pIn).trim();
    pOut = String(hs.out || hs.player_out || pOut).trim();
    team = team || String((match && match.home) || "المضيف");
  } else if (as && typeof as === "object") {
    pIn = String(as.in || as.player_in || pIn).trim();
    pOut = String(as.out || as.player_out || pOut).trim();
    team = team || String((match && match.away) || "الضيف");
  }
  const arrow = String(s.home_assist || s.away_assist || "");
  if ((!pIn || !pOut) && arrow) {
    const parts = arrow.split(/\s*(?:→|->|⟶)\s*/);
    if (parts.length >= 2) {
      pOut = pOut || parts[0].trim();
      pIn = pIn || parts[1].trim();
    }
    if (s.home_assist && !team) team = String((match && match.home) || "");
    if (s.away_assist && !team) team = String((match && match.away) || "");
  }
  if (!pIn && !pOut) return null;
  return { time: String(s.time || s.minute || ""), player_in: pIn, player_out: pOut, team };
}

function subsFromDetails(details, match) {
  const raw = Array.isArray(details && details.substitutes)
    ? details.substitutes
    : Array.isArray(details && details.substitutions)
      ? details.substitutions
      : [];
  const out = [];
  for (const s of raw) {
    const row = subFromRow(s, match);
    if (row) out.push(row);
  }
  return out;
}

function missedPens(details) {
  const out = [];
  for (const v of details && details.var_events ? details.var_events : []) {
    const blob = JSON.stringify(v || {}).toLowerCase();
    if (v && (v.kind === "missed_pen" || /جزاء ضائع|ضربة جزاء ضائعة|missed/.test(blob))) {
      const who = v.home_scorer || v.away_scorer || "";
      if (who) out.push(String(who));
    }
  }
  return out;
}

function subsHtml(subs) {
  return subs
    .map((s) => {
      return (
        '<div style="background:#0e1722;border-right:3px solid #38bdf8;border-radius:6px;padding:12px 14px;margin:0 0 12px;font-size:15px;line-height:1.8;color:#cbd5e1">د.' +
        escapeHtml(s.time || "?") +
        ": دخول " +
        escapeHtml(s.player_in || "") +
        " بدلاً من " +
        escapeHtml(s.player_out || "") +
        (s.team ? " (" + escapeHtml(s.team) + ")" : "") +
        "</div>"
      );
    })
    .join("\n");
}

function patchHtml(html, subs, pens) {
  let out = trimDupHtml(varAr(html));
  for (const who of pens || []) {
    const name = who.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp("فرصة ضائعة:\\s*" + name, "g"), "ضربة جزاء ضائعة: " + who);
  }
  if (subs && subs.length) {
    const bullets = subsHtml(subs);
    const emptyRe =
      /(<h3[^>]*>[\s\S]*?🔄\s*التبديلات[\s\S]*?<\/h3>)\s*<p[^>]*>[\s\S]*?لا توجد بيانات[\s\S]{0,120}تبديل[\s\S]*?<\/p>/;
    if (emptyRe.test(out)) out = out.replace(emptyRe, "$1\n" + bullets);
    else if (!/🔄\s*التبديلات/.test(out) && /<h3[^>]*>[\s\S]*?6\.\s*🔮/.test(out)) {
      out = out.replace(
        /(<h3[^>]*>[\s\S]*?6\.\s*🔮)/,
        '<h3 style="color:#e7aa20;font-size:19.5px;font-weight:800;margin:32px 0 14px;border-bottom:2px solid #233242;padding-bottom:8px;display:flex;align-items:center;gap:8px;line-height:1.5">5. 🔄 التبديلات</h3>\n' +
          bullets +
          "\n$1"
      );
    }
  }
  return out;
}

function normName(s) {
  return String(s || "")
    .replace(/المنتخب(?:\s+ال)?|فريق|نادي/g, "")
    .replace(/[^\u0600-\u06FFa-zA-Z0-9]/g, "")
    .toLowerCase();
}
function sameTeam(a, b) {
  const x = normName(a);
  const y = normName(b);
  if (!x || !y) return false;
  if (x === y) return true;
  if (x.length >= 4 && y.includes(x)) return true;
  if (y.length >= 4 && x.includes(y)) return true;
  return false;
}

function parseTitle(title) {
  const t = String(title || "");
  const m = t.match(
    /^(.*?)\s+(?:تفوز على|يفوز على|فازت على|فاز على|تخسر أمام|يخسر أمام|تعادل(?:ت)?(?: مع| و))\s+(.*?)\s*\(\s*(\d+)\s*[-–]\s*(\d+)\s*\)/
  );
  if (m) return { a: m[1].replace(/^تحليل تكتيكي:\s*/, "").trim(), b: m[2].trim() };
  return null;
}

async function fetchJson(url) {
  const r = await fetch(url, { headers: { "User-Agent": "KorovaTacticalFix/1.0" } });
  if (!r.ok) return null;
  return r.json().catch(() => null);
}

async function matchesOn(date, cache) {
  if (!date) return [];
  if (cache[date]) return cache[date];
  const j = await fetchJson(WORKER + "/?type=matches&date=" + encodeURIComponent(date) + "&t=" + Date.now());
  const list = Array.isArray(j && j.matches) ? j.matches : [];
  cache[date] = list;
  return list;
}

async function detailsOf(id) {
  if (!id) return null;
  const j = await fetchJson(WORKER + "/?type=details&matchId=" + encodeURIComponent(id) + "&t=" + Date.now());
  return j && j.match ? j.match : j;
}

function datesFor(post) {
  const out = [];
  const dm = String(post.html || "").match(/📅\s*(\d{4}-\d{2}-\d{2})/);
  if (dm) out.push(dm[1]);
  if (post.published) {
    const d = new Date(post.published);
    if (!Number.isNaN(d.getTime())) {
      const iso = (shift) => {
        const x = new Date(d.getTime() + shift);
        const y = x.getUTCFullYear();
        const m = String(x.getUTCMonth() + 1).padStart(2, "0");
        const day = String(x.getUTCDate()).padStart(2, "0");
        return y + "-" + m + "-" + day;
      };
      /* منشورات الجزائر UTC+1: جرّب يوم النشر واليوم اللي قبل. */
      out.push(iso(3600 * 1000));
      out.push(iso(-12 * 3600 * 1000));
    }
  }
  const seen = new Set();
  const uniq = [];
  for (const x of out) if (x && !seen.has(x)) { seen.add(x); uniq.push(x); }
  return uniq;
}

async function findMatch(post, cache) {
  const parsed = parseTitle(post.title);
  const dates = datesFor(post);
  for (const day of dates) {
    const list = await matchesOn(day, cache);
    for (const m of list) {
      const home = m.home || "";
      const away = m.away || "";
      let hit = false;
      if (parsed) {
        hit =
          (sameTeam(parsed.a, home) && sameTeam(parsed.b, away)) ||
          (sameTeam(parsed.a, away) && sameTeam(parsed.b, home));
      } else {
        hit = post.title.includes(home) && post.title.includes(away);
      }
      if (hit) return m;
    }
  }
  return null;
}

async function main() {
  console.log(APPLY ? "🔧 apply — تصحيح مقالات التحليل التكتيكي" : "👀 preview — بلا تعديل");
  const posts = await listTacticalFeed();
  console.log("📚 وسم تحليل-تكتيكي:", posts.length);
  const todo = posts
    .filter((p) => p.id && (hasPreviewShell(p.html) || (!p.html.includes("KOROVA_TACTICAL_AUTOMATIC:v1") && needsFix(p.html))))
    .sort((a, b) => Number(hasPreviewShell(b.html)) - Number(hasPreviewShell(a.html)));
  console.log("🩹 يحتاج تصحيح:", todo.length);
  if (!todo.length) {
    console.log("✅ والو.");
    return;
  }

  const tok = APPLY ? await token() : "";
  const cache = {};
  let fixed = 0;
  let skipped = 0;
  let errors = 0;

  for (const post of todo) {
    if (fixed >= MAX) {
      console.log("⏹️ وقفنا عند MAX_FIX=" + MAX + " — الباقي الدورة الجاية.");
      break;
    }
    try {
      let next = post.html;
      let nextTitle = post.title;
      let subs = [];
      let pens = [];
      let match = null;
      if (hasPreviewShell(post.html)) {
        const unwrapped = unwrapPreviewDoc(post.html);
        next = unwrapped.html;
        if (unwrapped.title && /تفوز على|يفوز على/.test(String(post.title || ""))) nextTitle = unwrapped.title;
      } else {
        match = await findMatch(post, cache);
        if (match) {
          const details = await detailsOf(match.id || match.event_key);
          if (details) {
            subs = subsFromDetails(details, match);
            pens = missedPens(details);
          }
        }
        next = patchHtml(post.html, subs, pens);
      }
      if (next === post.html && nextTitle === post.title) {
        skipped++;
        console.log("⏭️ بلا تغيير:", post.title);
        continue;
      }
      console.log(
        (APPLY ? "✍️ " : "📝 ") +
          nextTitle +
          (hasPreviewShell(post.html)
            ? " · تنظيف غلاف المعاينة (" + Math.round(post.html.length / 1024) + "KB → " + Math.round(next.length / 1024) + "KB)"
            : (subs.length ? " · تبديلات " + subs.length : "") +
              (match ? " · " + (match.home || "") + "–" + (match.away || "") : " · بلا مباراة"))
      );
      if (!APPLY) continue;
      const got = await api(tok, "/posts/" + encodeURIComponent(post.id));
      if (got.status === 429) {
        console.log("🚫 429 — نوقفو. عاود بعد ساعة.");
        break;
      }
      if (!got.ok) throw new Error("GET HTTP " + got.status);
      const full = await got.json();
      const put = await api(tok, "/posts/" + encodeURIComponent(post.id), {
        method: "PUT",
        body: JSON.stringify({
          kind: "blogger#post",
          id: String(full.id || post.id),
          title: nextTitle !== post.title ? nextTitle : (full.title || post.title),
          content: next,
          labels: full.labels || post.labels || [],
        }),
      });
      if (put.status === 429) {
        console.log("🚫 429 — نوقفو. عاود بعد ساعة.");
        break;
      }
      if (!put.ok) throw new Error("PUT HTTP " + put.status + " " + (await put.text()).slice(0, 180));
      fixed++;
      await sleep(400);
    } catch (e) {
      errors++;
      console.log("⚠️ " + post.title + " · " + e);
    }
  }

  console.log(JSON.stringify({ apply: APPLY, scanned: posts.length, todo: todo.length, fixed, skipped, errors }));
}

main().catch((e) => fail(String(e && e.message ? e.message : e)));
