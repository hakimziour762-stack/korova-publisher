#!/usr/bin/env node
/**
 * GitHub يجيب المباريات والتفاصيل من ووركر كوروفا وينشر تحليل-تكتيكي حي.
 * ما يعتمدش على Google Script. التبديلات من substitutes ثم substitutions.
 *
 *   node scripts/korova-tactical-publish.mjs --preview
 *   node scripts/korova-tactical-publish.mjs --apply
 *
 * أسرار GH: GOOGLE_CLIENT_ID · GOOGLE_CLIENT_SECRET · GOOGLE_REFRESH_TOKEN
 * متغيرات: NEWS_BLOG_ID · KOROVA_MATCH_WORKER (اختياري) · MAX_POSTS
 */
const args = process.argv.slice(2);
const ARG = new Set(args);
const APPLY = ARG.has("--apply");
const DATE_ARG = (args.find((a) => a.startsWith("--date=")) || "").slice(7);
const MATCH_ARG = (args.find((a) => a.startsWith("--match=")) || "").slice(8);
const BLOG_ID = String(process.env.NEWS_BLOG_ID || "").trim() || "5853455550669758392";
const WORKER = String(process.env.KOROVA_MATCH_WORKER || "https://korovasa.hakimziour762.workers.dev").replace(/\/+$/, "");
const SITE = "https://korovasa.blogspot.com/";
const LABEL = "تحليل-تكتيكي";
const MAX = Math.min(4, Math.max(1, Number(process.env.MAX_POSTS || 1)));
const UA = "KorovaTacticalPublish/1.0";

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
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
function txt(v) {
  if (v == null) return "";
  if (typeof v === "object") {
    if (v.fullName) return String(v.fullName).trim();
    if (v.firstName || v.lastName) return String((v.firstName || "") + " " + (v.lastName || "")).trim();
    if (v.name) return txt(v.name);
    return "";
  }
  return String(v).replace(/<[^>]+>/g, "").trim();
}
function stripEmoji(s) {
  return String(s || "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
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

function dayAlgiers(off) {
  const d = new Date(Date.now() + (off || 0) * 86400000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Algiers",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

async function fetchJson(url) {
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) return null;
  return r.json().catch(() => null);
}

async function matchesOn(date) {
  const j = await fetchJson(WORKER + "/?type=matches&date=" + encodeURIComponent(date) + "&t=" + Date.now());
  return Array.isArray(j && j.matches) ? j.matches : [];
}

async function detailsOf(id) {
  if (!id) return null;
  const j = await fetchJson(WORKER + "/?type=details&matchId=" + encodeURIComponent(id) + "&t=" + Date.now());
  if (!j) return null;
  return j.match || (j.id || j.event_key ? j : null);
}

function finished(m) {
  const s = String(m.status || "").toLowerCase().trim();
  if (s === "finished" || s === "ft" || s === "aet" || s === "pen" || s === "ended") return true;
  const ar = String(m.status_ar || m.status_text || "");
  return /انتهت|نهاية/.test(ar);
}

function nameHit(name, list) {
  const s = String(name || "");
  return list.some((t) => {
    if (!t) return false;
    const i = s.indexOf(t);
    if (i < 0) return false;
    if (i > 0 && /[\u0600-\u06FFa-zA-Z]/.test(s.charAt(i - 1))) return false;
    const end = i + t.length;
    if (end < s.length && /[\u0600-\u06FFa-zA-Z]/.test(s.charAt(end))) return false;
    return true;
  });
}

function eligible(m) {
  if (!m) return false;
  const home = String(m.home || "").trim();
  const away = String(m.away || "").trim();
  let comp = String(m.league_name || "").trim();
  const stage = String((m.stage_name || "") + " " + (m.round || "")).trim();
  if (/كأس|كاس|cup|super|سوبر|درع|shield/i.test(stage) && !/كأس|كاس|cup|سوبر|درع/i.test(comp)) {
    comp = stage.split(/\s+/).slice(0, 5).join(" ");
  }
  const blob = home + away + comp;
  if (/إسرائيل|اسرائيل/.test(blob)) return false;

  const domestic = ["الدوري الجزائري", "الرابطة المحترفة", "الرابطة الأولى", "الرابطة الثانية", "Ligue 1 Mobilis", "Ligue 1 Pro", "كأس الجزائر"];
  if (domestic.some((d) => comp.indexOf(d) >= 0)) return false;

  const obscure = ["غواتيمالا", "سورينام", "بيليز", "باربادوس", "دومينيكا", "غوام", "Guatemala", "Suriname"];
  if (obscure.some((o) => home.indexOf(o) >= 0 || away.indexOf(o) >= 0)) return false;

  const na = [
    "الجزائر", "المنتخب الجزائري", "منتخب الجزائر",
    "مصر", "المنتخب المصري", "منتخب مصر",
    "المغرب", "المنتخب المغربي", "منتخب المغرب",
    "تونس", "المنتخب التونسي", "منتخب تونس",
  ];
  if (nameHit(home, na) || nameHit(away, na)) return true;

  const major = [
    "دوري أبطال أوروبا", "الدوري الإنجليزي الممتاز", "الدوري الإنجليزي", "الدوري الإسباني", "الدوري الإيطالي",
    "الدوري الألماني", "الدوري الفرنسي", "دوري أبطال إفريقيا",
    "كأس العالم", "تصفيات كأس العالم", "كأس أمم إفريقيا", "تصفيات كأس أمم إفريقيا", "تصفيات كأس أمم أفريقيا",
    "كأس أمم أوروبا", "تصفيات كأس أمم أوروبا", "دوري الأمم الأوروبية", "دوري الأمم", "كأس العالم للأندية",
    "كأس السوبر الأوروبي", "كأس السوبر الإفريقي", "كأس الاتحاد الأفريقي",
  ];
  const isMajor = major.some((c) => comp.indexOf(c) >= 0);

  const elite = [
    "ريال مدريد", "برشلونة", "أتلتيكو مدريد",
    "مانشستر سيتي", "ليفربول", "أرسنال", "تشيلسي", "مانشستر يونايتد", "توتنهام", "نيوكاسل", "أستون فيلا",
    "بايرن ميونخ", "بوروسيا دورتموند", "باير ليفركوزن", "لايبزيغ",
    "إنتر ميلان", "إيه سي ميلان", "ميلان", "يوفنتوس", "نابولي", "روما", "أتالانتا",
    "باريس سان جيرمان", "موناكو", "مارسيليا", "ليون",
    "النادي الأهلي", "الأهلي", "الزمالك", "الترجي", "الوداد", "الرجاء", "الهلال", "النصر", "الاتحاد",
    "فرنسا", "إسبانيا", "ألمانيا", "إنجلترا", "البرازيل", "الأرجنتين", "البرتغال", "إيطاليا", "هولندا",
  ];
  const isElite = nameHit(home, elite) || nameHit(away, elite);
  if (isMajor && isElite) return true;
  if (/دوري أبطال أوروبا/.test(comp)) return true;
  if (/كأس العالم/.test(comp) && !/تصفيات/.test(comp)) return true;
  if (/كأس أمم إفريقيا|كأس أمم أفريقيا/.test(comp) && !/تصفيات/.test(comp)) return true;
  if (/كأس أمم أوروبا/.test(comp) && !/تصفيات/.test(comp)) return true;
  return false;
}

function tier(m) {
  const h = String((m && m.home) || "");
  const a = String((m && m.away) || "");
  const comp = String((m && m.league_name) || "");
  if (nameHit(h, ["الجزائر", "المنتخب الجزائري", "منتخب الجزائر"]) || nameHit(a, ["الجزائر", "المنتخب الجزائري", "منتخب الجزائر"])) return 1;
  if (nameHit(h, ["مصر", "المغرب", "تونس", "المنتخب المصري", "المنتخب المغربي", "المنتخب التونسي"]) ||
      nameHit(a, ["مصر", "المغرب", "تونس", "المنتخب المصري", "المنتخب المغربي", "المنتخب التونسي"])) return 2;
  if (nameHit(h, ["الأهلي", "النادي الأهلي", "الزمالك", "الترجي", "الوداد", "الرجاء", "الهلال", "النصر", "الاتحاد"]) ||
      nameHit(a, ["الأهلي", "النادي الأهلي", "الزمالك", "الترجي", "الوداد", "الرجاء", "الهلال", "النصر", "الاتحاد"])) return 3;
  if (nameHit(h, ["ريال مدريد", "برشلونة", "أتلتيكو", "مانشستر سيتي", "ليفربول", "أرسنال", "تشيلسي", "مانشستر يونايتد", "توتنهام", "بايرن", "دورتموند", "إنتر", "ميلان", "يوفنتوس", "نابولي", "باريس سان جيرمان"]) ||
      nameHit(a, ["ريال مدريد", "برشلونة", "أتلتيكو", "مانشستر سيتي", "ليفربول", "أرسنال", "تشيلسي", "مانشستر يونايتد", "توتنهام", "بايرن", "دورتموند", "إنتر", "ميلان", "يوفنتوس", "نابولي", "باريس سان جيرمان"])) return 4;
  if (/أبطال أوروبا|كأس العالم|أمم إفريقيا|أمم أفريقيا|أمم أوروبا|الممتاز|الإسباني|الإيطالي|الألماني|الفرنسي|أبطال إفريقيا/.test(comp)) return 5;
  return 6;
}

function isNtMatch(m) {
  const comp = String((m && m.league_name) || "");
  return /منتخب|دولي|أمم|عالم|تصفيات|دوري الأمم|ودية للمنتخبات/.test(comp);
}

function recencyBonus(m, today, yesterday) {
  const d = String((m && (m.date || m.match_date)) || "");
  if (d.indexOf(today) >= 0) return 90;
  if (d.indexOf(yesterday) >= 0) return 55;
  return 10;
}

function sizeBonus(m) {
  const comp = String((m && m.league_name) || "");
  const h = String((m && m.home) || "");
  const a = String((m && m.away) || "");
  let size = 8;
  if (/كأس العالم|أبطال أوروبا/.test(comp)) size = 50;
  else if (/أمم إفريقيا|أمم أفريقيا|أمم أوروبا/.test(comp)) size = 42;
  else if (/الممتاز|الإسباني/.test(comp)) size = 32;
  else if (/الإيطالي|الألماني|الفرنسي|أبطال إفريقيا/.test(comp)) size = 24;
  else if (/تصفيات/.test(comp)) size = 18;
  const elite = ["ريال مدريد", "برشلونة", "مانشستر سيتي", "ليفربول", "بايرن", "باريس", "الأهلي", "الترجي"];
  if (nameHit(h, elite) && nameHit(a, elite)) size += 20;
  return size;
}

function rankOf(m, today, yesterday, ntWindow) {
  if (!eligible(m)) return -1;
  const t = tier(m);
  let extra = 0;
  if (ntWindow && isNtMatch(m) && t <= 2) extra = 5000;
  if (ntWindow && !isNtMatch(m) && t >= 4) extra -= 2000;
  return (7 - t) * 100000 + recencyBonus(m, today, yesterday) * 100 + sizeBonus(m) + extra;
}

function norm(s) {
  return String(s || "")
    .replace(/المنتخب(?:\s+ال)?|فريق|نادي/g, "")
    .replace(/[إأآا]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/[^\u0600-\u06FFa-zA-Z0-9]/g, "")
    .toLowerCase();
}

function matchKey(m) {
  const teams = [norm(m.home), norm(m.away)].filter(Boolean).sort().join("|");
  return teams + "|" + String(m.home_score) + "-" + String(m.away_score);
}

function parseExistingKey(title) {
  const m = String(title || "").match(
    /(.+?)\s+(?:تفوز على|يفوز على|فازت على|فاز على|تعادل(?:ت)?(?: مع| و))\s+(.+?)\s*\(\s*(\d+)\s*[-–]\s*(\d+)\s*\)/
  );
  if (!m) return "";
  return [norm(m[1]), norm(m[2])].filter(Boolean).sort().join("|") + "|" + m[3] + "-" + m[4];
}

function alreadyPosted(m, existing) {
  const k = matchKey(m);
  if (k && existing.some((p) => p.key === k)) return true;
  const h = norm(m.home);
  const a = norm(m.away);
  const hs = String(m.home_score);
  const as = String(m.away_score);
  return existing.some((p) => {
    const t = norm(p.title);
    return h && a && t.includes(h) && t.includes(a) && String(p.title).includes(hs) && String(p.title).includes(as);
  });
}

async function listTactical() {
  const out = [];
  let url = SITE + "feeds/posts/default/-/" + encodeURIComponent(LABEL) + "?alt=json&max-results=50";
  for (let n = 0; n < 8 && url; n++) {
    const r = await fetch(url, { headers: { "User-Agent": UA } });
    if (!r.ok) break;
    const data = await r.json();
    const feed = data.feed || {};
    for (const e of feed.entry || []) {
      const title = String((e.title && e.title.$t) || "");
      let link = "";
      for (const L of e.link || []) if (L.rel === "alternate") link = L.href || "";
      out.push({ title, url: link, key: parseExistingKey(title) });
    }
    url = "";
    for (const L of feed.link || []) if (L.rel === "next") url = L.href;
  }
  return out;
}

function pct(v) {
  const s = String(v || "").trim();
  if (!s) return "";
  return s.indexOf("%") >= 0 ? s : s;
}

function statRows(raw) {
  const out = [];
  if (!Array.isArray(raw)) return out;
  for (const item of raw) {
    if (!item) continue;
    const type = txt(item.type);
    const h = String(item.home != null ? item.home : "").trim();
    const a = String(item.away != null ? item.away : "").trim();
    if (!type || (h === "" && a === "")) continue;
    out.push({ type, home: h, away: a });
  }
  return out;
}

function parseStats(raw) {
  const res = {};
  if (!Array.isArray(raw)) return res;
  for (const item of raw) {
    if (!item) continue;
    const t = String(item.type || "");
    const te = String(item.type_en || "").toLowerCase();
    const h = String(item.home != null ? item.home : "").trim();
    const a = String(item.away != null ? item.away : "").trim();
    const both = t + " " + te;
    if (/استحواذ|possession/i.test(both)) {
      res.home_possession = pct(h);
      res.away_possession = pct(a);
    } else if (/مجموع التسديدات|total shots/i.test(both)) {
      res.home_shots_total = h;
      res.away_shots_total = a;
    } else if (/تسديدات على المرمى|shots on target/i.test(both)) {
      res.home_shots_on_target = h;
      res.away_shots_on_target = a;
    } else if (
      /الأهداف المتوقّعة|الأهداف المتوقعة|expected goals/i.test(both) &&
      !/لعب مفتوح|كرات ثابتة|بلا ركلات|على المرمى|open play|set.?piece|npxg|on target/i.test(both)
    ) {
      res.home_xg = h;
      res.away_xg = a;
    } else if (/فرص محقّقة|فرص محققة|big chances/i.test(both) && !/ضائعة|missed/i.test(both)) {
      res.home_big_chances = h;
      res.away_big_chances = a;
    } else if (/تمريرات دقيقة|accurate passes/i.test(both)) {
      res.home_pass_acc = h;
      res.away_pass_acc = a;
    } else if (/PPDA|حدة الضغط/i.test(both)) {
      res.home_ppda = h;
      res.away_ppda = a;
    } else if (/صراعات أرضية|ground duels/i.test(both)) {
      res.home_ground_duels_won = h;
      res.away_ground_duels_won = a;
    } else if (/لمسات في منطقة|touches in opposition/i.test(both)) {
      res.home_touches_in_box = h;
      res.away_touches_in_box = a;
    }
  }
  return res;
}

function subFromRow(s, match) {
  if (!s) return null;
  let pIn = txt(s.player_in || s.in || s.substitution_in);
  let pOut = txt(s.player_out || s.out || s.substitution_out);
  let team = txt(s.team);
  const hs = s.home_scorer;
  const as = s.away_scorer;
  if (hs && typeof hs === "object") {
    pIn = txt(hs.in || hs.player_in || pIn);
    pOut = txt(hs.out || hs.player_out || pOut);
    team = team || txt((match && match.home) || "المضيف");
  } else if (as && typeof as === "object") {
    pIn = txt(as.in || as.player_in || pIn);
    pOut = txt(as.out || as.player_out || pOut);
    team = team || txt((match && match.away) || "الضيف");
  }
  const arrow = String(s.home_assist || s.away_assist || "");
  if ((!pIn || !pOut) && arrow) {
    const parts = arrow.split(/\s*(?:→|->|⟶)\s*/);
    if (parts.length >= 2) {
      pOut = pOut || txt(parts[0]);
      pIn = pIn || txt(parts[1]);
    }
    if (s.home_assist && !team) team = txt((match && match.home) || "");
    if (s.away_assist && !team) team = txt((match && match.away) || "");
  }
  if (!pIn && !pOut) return null;
  const injury = s.injury === true || /injur|إصاب|عضل/i.test(String(s.info || s.reason || ""));
  return {
    type: "sub",
    time: txt(s.time || s.minute),
    player_in: pIn,
    player_out: pOut,
    team,
    reason: injury ? "تبديل اضطراري للإصابة" : "تبديل تكتيكي",
  };
}

function subsFromDetails(details, match) {
  const raw =
    Array.isArray(details && details.substitutes) && details.substitutes.length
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

function parseTime(t) {
  const m = String(t || "").match(/(\d+)(?:\+(\d+))?/);
  if (!m) return 0;
  return parseInt(m[1], 10) + (m[2] ? parseInt(m[2], 10) * 0.01 : 0);
}

function eventsOf(details, match) {
  const home = txt(match.home || details.home);
  const away = txt(match.away || details.away);
  const out = [];
  for (const g of details.goalscorers || []) {
    if (!g) continue;
    const who = txt(g.home_scorer) ? { name: txt(g.home_scorer), team: home } : txt(g.away_scorer) ? { name: txt(g.away_scorer), team: away } : { name: "", team: "" };
    if (!who.name) continue;
    const raw = [g.info, g.goal_description, g.penalty, g.is_penalty, g.type].join(" ").toLowerCase();
    const penalty = /penalt|ركلة\s*جزاء|ضربة\s*جزاء|جزاء/.test(raw) || g.penalty === true || g.is_penalty === true;
    const own = !!g.own_goal || /own\s*goal|هدف\s*عكسي/.test(raw);
    out.push({
      type: "goal",
      time: txt(g.time),
      player: who.name,
      team: who.team,
      assist: txt(g.home_assist || g.away_assist || g.assist),
      reason: own ? "هدف عكسي" : penalty ? "ضربة جزاء" : "",
    });
  }
  for (const c of details.cards || []) {
    if (!c) continue;
    const who = txt(c.home_fault || c.away_fault || c.player || c.name);
    if (!who) continue;
    const raw = String(c.card || c.type || c.info || "").toLowerCase();
    const red = /red|حمراء|طرد|second_yellow/.test(raw);
    out.push({
      type: "card",
      card_type: red ? "red" : "yellow",
      time: txt(c.time || c.minute),
      player: who,
      team: c.home_fault ? home : c.away_fault ? away : txt(c.team),
      reason: red ? "بطاقة حمراء" : "بطاقة صفراء",
    });
  }
  for (const s of subsFromDetails(details, match)) out.push(s);
  for (const v of details.var_events || []) {
    if (!v) continue;
    let reason = txt(v.home_assist || v.away_assist || v.reason || v.info || v.text || "مراجعة حكم الفيديو");
    reason = reason
      .replace(/ييللاو\s*كارد\s*كانسيلليد/gi, "إلغاء بطاقة صفراء")
      .replace(/yellow\s*card\s*cancelled/gi, "إلغاء بطاقة صفراء")
      .replace(/red\s*card\s*cancelled/gi, "إلغاء بطاقة حمراء")
      .replace(/goal\s*cancelled/gi, "هدف ملغى");
    const blob = (reason + " " + String(v.kind || "")).toLowerCase();
    const missed = v.kind === "missed_pen" || /missed|ضايع|ضائعة/.test(blob);
    out.push({
      type: missed ? "missed_penalty" : /cancel|ملغ|إلغاء/.test(blob) ? "goal_cancelled" : "var",
      time: txt(v.time),
      player: txt(v.home_scorer || v.away_scorer),
      team: v.home_scorer ? home : v.away_scorer ? away : "",
      reason,
    });
  }
  out.sort((a, b) => parseTime(a.time) - parseTime(b.time));
  return out;
}

function potmName(details) {
  const p = details.player_of_the_match || details.potm;
  if (!p) return "";
  if (typeof p === "string") return p;
  let name = "";
  if (p.name && typeof p.name === "object") name = txt(p.name.fullName || ((p.name.firstName || "") + " " + (p.name.lastName || "")));
  else name = txt(p.name);
  const rating = p.rating && (p.rating.num || p.rating);
  if (name && rating && String(rating) !== "[object Object]") name += " (تقييم " + rating + ")";
  return name;
}

function xiPlayers(details, side) {
  const lu = ((details.lineups || {})[side] || {}).starting_lineups || [];
  return lu.slice(0, 11).map((p) => ({
    player: txt(p.player || p.player_name),
    player_number: txt(p.player_number),
    rating: txt(p.rating),
  }));
}
function xiOf(details, side) {
  return xiPlayers(details, side)
    .map((p) => {
      if (!p.player) return "";
      return (p.player_number ? p.player_number + ". " : "") + p.player + (p.rating ? " (" + p.rating + ")" : "");
    })
    .filter(Boolean);
}

function winVerb(team) {
  const t = String(team || "").trim();
  if (/^منتخب|^نادي|^فريق/.test(t)) return "يفوز على";
  if (/^(ريال|برشلونة|مانشستر|بايرن|أرسنال|ليفربول|باريس|تشيلسي|إنتر|ميلان|يوفنتوس|أتلتيكو|الهلال|النصر|الاتحاد|الأهلي|الزمالك|الترجي|الوداد|الرجاء)/i.test(t)) {
    return "يفوز على";
  }
  return "تفوز على";
}
function winPast(team) {
  return winVerb(team) === "تفوز على" ? "فازت" : "فاز";
}

function makeTitle(m) {
  const hs = Number(m.home_score);
  const as = Number(m.away_score);
  const score = (m.home_score ?? "0") + " - " + (m.away_score ?? "0");
  const comp = m.league_name || "مباراة رسمية";
  if (hs === as) return "تعادل " + m.home + " و" + m.away + " (" + score + ") في " + comp;
  if (hs > as) return m.home + " " + winVerb(m.home) + " " + m.away + " (" + score + ") في " + comp;
  return m.away + " " + winVerb(m.away) + " " + m.home + " (" + score + ") في " + comp;
}

const SLUG_NAMES = [
  ["ألمانيا", "germany"], ["صربيا", "serbia"], ["هولندا", "netherlands"], ["اليونان", "greece"],
  ["المغرب", "morocco"], ["مصر", "egypt"], ["تونس", "tunisia"], ["ليبيا", "libya"],
  ["الجزائر", "algeria"], ["إسبانيا", "spain"], ["إيطاليا", "italy"], ["فرنسا", "france"],
  ["بلجيكا", "belgium"], ["تركيا", "turkey"], ["التشيك", "czech"], ["إنجلترا", "england"],
  ["كرواتيا", "croatia"], ["دوري الأمم", "nations-league"], ["تصفيات", "qualifiers"],
  ["أمم أفريقيا", "afcon"], ["أمم إفريقيا", "afcon"], ["أبطال أوروبا", "ucl"],
];
function slugFromTitle(title) {
  let t = String(title || "").replace(/^كوروفا[:\s]*/i, "").trim();
  const hits = [];
  const used = new Set();
  for (const [ar, en] of SLUG_NAMES) {
    if (t.includes(ar) && !used.has(en)) {
      hits.push(en);
      used.add(en);
      t = t.split(ar).join(" ");
    }
  }
  let slug = hits.slice(0, 5).join("-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
  if (!slug || slug.length < 4) slug = "tactics-match";
  return slug;
}

function shortName(raw) {
  const s = String(raw || "").trim();
  if (s.length <= 12) return s;
  const parts = s.split(/\s+/);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1];
    if (last.length <= 12) return parts[0].charAt(0) + ". " + last;
  }
  return s.slice(0, 11) + "..";
}

function formationCoords(formStr, isAway) {
  let parts = String(formStr || "4-3-3")
    .replace(/[^0-9\-]/g, "")
    .split("-")
    .map((n) => parseInt(n, 10))
    .filter((n) => !isNaN(n) && n > 0);
  const total = parts.reduce((a, b) => a + b, 0);
  if (total !== 10) parts = [4, 3, 3];
  const L = parts.length;
  const coords = [];
  if (!isAway) {
    coords.push([65, 240]);
    for (let i = 0; i < L; i++) {
      const count = parts[i];
      let xBase = 140;
      if (L === 3) xBase = [140, 245, 355][i];
      else if (L === 4) xBase = [140, 215, 295, 360][i];
      else if (L === 5) xBase = [135, 190, 250, 310, 365][i];
      else xBase = 140 + Math.round((i * (355 - 140)) / (L - 1));
      let ys = [];
      if (count === 1) ys = [240];
      else if (count === 2) ys = i === L - 1 || i === 1 ? [185, 295] : [170, 310];
      else if (count === 3) ys = [135, 240, 345];
      else if (count === 4) ys = [100, 190, 290, 380];
      else if (count === 5) ys = [90, 165, 240, 315, 390];
      else for (let j = 0; j < count; j++) ys.push(100 + Math.round((j * 280) / Math.max(1, count - 1)));
      for (const y of ys) coords.push([xBase, y]);
    }
  } else {
    coords.push([745, 240]);
    for (let i = 0; i < L; i++) {
      const count = parts[i];
      let xBase = 670;
      if (L === 3) xBase = [670, 565, 455][i];
      else if (L === 4) xBase = [670, 595, 515, 450][i];
      else if (L === 5) xBase = [675, 620, 560, 500, 445][i];
      else xBase = 670 - Math.round((i * (670 - 455)) / (L - 1));
      let ys = [];
      if (count === 1) ys = [240];
      else if (count === 2) ys = i === L - 1 || i === 1 ? [185, 295] : [170, 310];
      else if (count === 3) ys = [135, 240, 345];
      else if (count === 4) ys = [100, 190, 290, 380];
      else if (count === 5) ys = [90, 165, 240, 315, 390];
      else for (let j = 0; j < count; j++) ys.push(100 + Math.round((j * 280) / Math.max(1, count - 1)));
      for (const y of ys) coords.push([xBase, y]);
    }
  }
  return coords;
}

function scorecardSvg(opts) {
  const uid = "sc" + String(opts.id || "x").replace(/\W/g, "");
  const home = esc(opts.home);
  const away = esc(opts.away);
  const hs = esc(String(opts.hs ?? "0"));
  const as = esc(String(opts.as ?? "0"));
  const comp = esc(opts.comp || "");
  const potm = esc(opts.potm || home + " vs " + away);
  let meta = "";
  if (opts.venue) meta += "🏟️ " + esc(opts.venue);
  if (opts.referee) meta += (meta ? " | " : "") + "⚖️ " + esc(opts.referee);
  if (!meta) meta = "📅 " + esc(opts.date || "");
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="100%" height="auto" style="border-radius:14px;box-shadow:0 12px 36px rgba(0,0,0,0.6);margin-bottom:24px;display:block">' +
    "<defs>" +
    '<linearGradient id="' + uid + 'bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#0a1017"/><stop offset="50%" stop-color="#111c29"/><stop offset="100%" stop-color="#06090e"/></linearGradient>' +
    '<linearGradient id="' + uid + 'gold" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#e7aa20"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient>' +
    "</defs>" +
    '<rect width="1200" height="630" fill="url(#' + uid + 'bg)" rx="14"/>' +
    '<rect x="50" y="30" width="1100" height="48" rx="8" fill="#152232" stroke="#22364c"/>' +
    '<text x="600" y="60" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="900" fill="#f8fafc"><tspan fill="#e7aa20">KOROVA TACTICS</tspan> | 📊 تشريح تكتيكي شامل للمباراة | <tspan fill="#38bdf8">' +
    comp +
    "</tspan></text>" +
    '<g transform="translate(60, 110)"><rect width="1080" height="260" rx="14" fill="#0d1722" stroke="#1c2d3f"/>' +
    '<text x="860" y="95" text-anchor="middle" font-family="sans-serif" font-size="34" font-weight="900" fill="#f8fafc">' +
    home +
    "</text>" +
    '<text x="860" y="125" text-anchor="middle" font-size="14" font-weight="700" fill="#e7aa20">الفريق المضيف</text>' +
    '<rect x="670" y="145" width="130" height="75" rx="12" fill="#e7aa20"/><text x="735" y="200" text-anchor="middle" font-size="48" font-weight="900" fill="#0b1118">' +
    hs +
    "</text>" +
    '<text x="540" y="195" text-anchor="middle" font-size="28" font-weight="900" fill="#64748b">FT</text>' +
    '<rect x="280" y="145" width="130" height="75" rx="12" fill="#38bdf8"/><text x="345" y="200" text-anchor="middle" font-size="48" font-weight="900" fill="#0b1118">' +
    as +
    "</text>" +
    '<text x="220" y="95" text-anchor="middle" font-size="34" font-weight="900" fill="#f8fafc">' +
    away +
    '</text><text x="220" y="125" text-anchor="middle" font-size="14" font-weight="700" fill="#38bdf8">الفريق الضيف</text></g>' +
    '<g transform="translate(60, 395)"><rect width="1080" height="185" rx="12" fill="#0a121a" stroke="#182736"/>' +
    '<rect x="50" y="25" width="980" height="42" rx="8" fill="#111c28"/><text x="540" y="52" text-anchor="middle" font-size="14" font-weight="800" fill="#f1f5f9">' +
    meta +
    "</text>" +
    '<rect x="50" y="78" width="980" height="42" rx="8" fill="#0e1823"/><text x="540" y="105" text-anchor="middle" font-size="14" font-weight="800" fill="#38bdf8">🌟 رجل المباراة: 🔥 ' +
    potm +
    "</text>" +
    '<rect x="140" y="130" width="800" height="38" rx="8" fill="#162332" stroke="#e7aa20"/><text x="540" y="155" text-anchor="middle" font-size="13" font-weight="900" fill="#e7aa20">📖 التقرير والتحليل التكتيكي المفصل لمجريات وأطوار اللقاء ⬇️</text></g>' +
    '<rect x="0" y="622" width="1200" height="8" fill="url(#' +
    uid +
    'gold)"/></svg>'
  );
}

function boardSvg(opts) {
  const uid = "bd" + String(opts.id || "x").replace(/\W/g, "");
  const home = opts.home || "";
  const away = opts.away || "";
  const hf = opts.hf || "4-3-3";
  const af = opts.af || "4-2-3-1";
  const hP = Array.isArray(opts.homePlayers) ? opts.homePlayers : [];
  const aP = Array.isArray(opts.awayPlayers) ? opts.awayPlayers : [];
  const hCoords = formationCoords(hf, false);
  const aCoords = formationCoords(af, true);
  function badge(x, y, p, awayTeam, index) {
    p = p || {};
    const name = shortName(p.player || (awayTeam ? "AWAY" : "HOME"));
    const num = p.player_number || String(index + 1);
    const rating = p.rating || "";
    const fill = awayTeam ? "#0284c7" : "#d97706";
    const border = awayTeam ? "#38bdf8" : "#fbbf24";
    const rat = rating
      ? '<g transform="translate(12,-12)"><rect x="-10" y="-8" width="22" height="14" rx="3" fill="#22c55e"/><text x="1" y="2" text-anchor="middle" font-size="8.5" font-weight="900" fill="#fff">' +
        esc(rating) +
        "</text></g>"
      : "";
    return (
      '<g transform="translate(' +
      x +
      "," +
      y +
      ')"><circle cx="0" cy="0" r="16" fill="' +
      fill +
      '" stroke="' +
      border +
      '" stroke-width="2.5"/><text x="0" y="5" text-anchor="middle" font-size="11.5" font-weight="900" fill="#fff">' +
      esc(num) +
      "</text>" +
      rat +
      '<rect x="-46" y="19" width="92" height="18" rx="4" fill="#0b1118" fill-opacity="0.92"/><text x="0" y="32" text-anchor="middle" font-size="9.5" font-weight="800" fill="#fff">' +
      esc(name) +
      "</text></g>"
    );
  }
  let players = "";
  for (let i = 0; i < Math.min(11, hCoords.length); i++) players += badge(hCoords[i][0], hCoords[i][1], hP[i], false, i);
  for (let i = 0; i < Math.min(11, aCoords.length); i++) players += badge(aCoords[i][0], aCoords[i][1], aP[i], true, i);
  const pitch =
    '<rect x="60" y="45" width="690" height="390" fill="none" stroke="#fff" stroke-width="2" stroke-opacity="0.45"/>' +
    '<line x1="405" y1="45" x2="405" y2="435" stroke="#fff" stroke-width="2" stroke-opacity="0.45"/>' +
    '<circle cx="405" cy="240" r="55" fill="none" stroke="#fff" stroke-width="2" stroke-opacity="0.45"/>';
  const header =
    '<rect x="0" y="0" width="810" height="42" fill="#070c12"/>' +
    '<text x="25" y="26" font-size="13" font-weight="900" fill="#e7aa20">KOROVA TACTICS</text>' +
    '<text x="360" y="27" text-anchor="end" font-size="14.5" font-weight="900" fill="#fbbf24">' +
    esc(home) +
    " (" +
    esc(hf) +
    ")</text>" +
    '<text x="405" y="27" text-anchor="middle" font-size="14.5" fill="#94a3b8">⚔️</text>' +
    '<text x="450" y="27" text-anchor="start" font-size="14.5" font-weight="900" fill="#38bdf8">(' +
    esc(af) +
    ") " +
    esc(away) +
    "</text>";
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 810 475" width="100%" height="auto" style="border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,0.5);margin:20px 0 24px;display:block">' +
    "<defs><linearGradient id=\"" +
    uid +
    'bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#0b1e15"/><stop offset="100%" stop-color="#081810"/></linearGradient></defs>' +
    '<rect x="0" y="0" width="810" height="475" rx="12" fill="url(#' +
    uid +
    'bg)"/>' +
    pitch +
    header +
    players +
    "</svg>"
  );
}

function formatInline(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
}

function mdToHtml(markdown) {
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  const html = [];
  let para = [];
  function flush() {
    if (!para.length) return;
    const pText = para.join(" ").trim();
    if (pText) {
      html.push('<p style="margin:0 0 18px;line-height:2.05;color:#e2e8f0 !important;font-size:16.5px;text-align:justify">' + formatInline(pText) + "</p>");
    }
    para = [];
  }
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    if (line.indexOf("## ") === 0 || line.indexOf("### ") === 0) {
      flush();
      html.push(
        '<h3 style="color:#e7aa20 !important;font-size:19.5px;font-weight:800;margin:32px 0 14px;border-bottom:2px solid #233242;padding-bottom:8px;display:flex;align-items:center;gap:8px;line-height:1.5">' +
          formatInline(line.replace(/^#{2,3}\s*/, "")) +
          "</h3>"
      );
    } else if (/^[•\-*]\s/.test(line)) {
      flush();
      html.push(
        '<div style="background:#0e1722;border-right:3px solid #38bdf8;border-radius:6px;padding:12px 14px;margin:0 0 12px;font-size:15px;line-height:1.8;color:#cbd5e1 !important">' +
          formatInline(line.replace(/^[•\-*]\s*/, "")) +
          "</div>"
      );
    } else {
      para.push(line);
    }
  }
  flush();
  return html.join("\n");
}

function numStat(v) {
  const n = parseFloat(String(v || "").replace("%", "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : null;
}
function countGoals(goals, who) {
  return goals.filter((g) => g.reason !== "هدف عكسي" && g.team && who && g.team.indexOf(who) >= 0).length;
}
function hatLabel(n) {
  if (n >= 3) return "هاتريك";
  if (n === 2) return "ثنائية";
  return "";
}

function analysisText(m, details, stats, events, potm, rows) {
  const home = m.home;
  const away = m.away;
  const hs = Number(m.home_score);
  const as = Number(m.away_score);
  const result = (m.home_score ?? "0") + " - " + (m.away_score ?? "0");
  const comp = m.league_name || "مباراة رسمية";
  const winner = hs > as ? home : as > hs ? away : "";
  const loser = hs > as ? away : as > hs ? home : "";
  const margin = Math.abs(hs - as);
  const goals = events.filter((e) => e.type === "goal");
  const subs = events.filter((e) => e.type === "sub");
  const reds = events.filter((e) => e.type === "card" && e.card_type === "red");
  const yellows = events.filter((e) => e.type === "card" && e.card_type !== "red");
  const ownGoals = goals.filter((g) => g.reason === "هدف عكسي");
  const pens = goals.filter((g) => g.reason === "ضربة جزاء");
  const hf = txt(details.home_formation);
  const af = txt(details.away_formation);
  const first = goals[0];
  const last = goals[goals.length - 1];
  const firstByLoser = !!(winner && first && first.reason !== "هدف عكسي" && first.team && first.team.indexOf(loser) >= 0);
  const firstOwnForWinner = !!(winner && first && first.reason === "هدف عكسي");
  const hPoss = numStat(stats.home_possession);
  const aPoss = numStat(stats.away_possession);
  const hXg = numStat(stats.home_xg);
  const aXg = numStat(stats.away_xg);
  const winPoss = winner === home ? hPoss : winner === away ? aPoss : null;
  const losePoss = winner === home ? aPoss : winner === away ? hPoss : null;
  const winXg = winner === home ? hXg : winner === away ? aXg : null;
  const loseXg = winner === home ? aXg : winner === away ? hXg : null;
  const hSot = stats.home_shots_on_target;
  const aSot = stats.away_shots_on_target;

  const gStr = goals
    .map((g) => g.player + (g.time ? " (د." + g.time + ")" : "") + (g.reason ? " [" + g.reason + "]" : ""))
    .join("، ");

  let story = "";
  if (!winner) {
    story = "انتهت المباراة بالتعادل (" + result + ") بين " + home + " و" + away + " لحساب " + comp + ".";
    if (goals.length) story += " الأهداف: " + gStr + ".";
    else story += " المباراة انتهت دون أهداف.";
    if (hPoss != null && aPoss != null && Math.abs(hPoss - aPoss) >= 15) {
      story += " الاستحواذ كان لصالح " + (hPoss > aPoss ? home : away) + " (" + stats.home_possession + " مقابل " + stats.away_possession + ") دون أن يحسم اللقاء.";
    }
  } else if (margin >= 4) {
    story =
      winPast(winner) + " " + winner + " على " + loser + " بفارق واضح (" + result + ") لحساب " + comp +
      (first && first.time ? "، وبدأ الحسم مبكراً من د." + first.time : "") + ".";
    if (gStr) story += " سجل: " + gStr + ".";
  } else if (firstByLoser) {
    story =
      winPast(winner) + " " + winner + " على " + loser + " بنتيجة (" + result + ") لحساب " + comp +
      " بعد أن تقدّم " + loser + " أولاً بهدف " + first.player + (first.time ? " في د." + first.time : "") +
      "، ثم قلب " + winner + " النتيجة.";
    if (gStr) story += " الأهداف: " + gStr + ".";
  } else if (firstOwnForWinner) {
    story =
      winPast(winner) + " " + winner + " على " + loser + " بنتيجة (" + result + ") لحساب " + comp +
      ". المباراة انفتحت بهدف عكسي من " + first.player + (first.time ? " في د." + first.time : "") + ".";
    if (goals.length > 1) story += " بقية الأهداف: " + goals.slice(1).map((g) => g.player + (g.time ? " (د." + g.time + ")" : "")).join("، ") + ".";
  } else {
    story = winPast(winner) + " " + winner + " على " + loser + " بنتيجة (" + result + ") لحساب " + comp + ".";
    if (gStr) story += " الأهداف: " + gStr + ".";
  }

  if (hf && af) story += " بدأت المواجهة بتشكيل " + home + " (" + hf + ") مقابل " + away + " (" + af + ").";
  if (winPoss != null && losePoss != null) {
    if (winPoss + 8 < losePoss) {
      story += " " + winPast(winner) + " " + winner + " رغم استحواذ أقل (" + (winner === home ? stats.home_possession : stats.away_possession) + " مقابل " + (winner === home ? stats.away_possession : stats.home_possession) + ").";
    } else {
      story += " الاستحواذ " + stats.home_possession + " لـ " + home + " مقابل " + stats.away_possession + " لـ " + away + ".";
    }
  }
  if (winXg != null && loseXg != null) {
    story += " xG " + stats.home_xg + " — " + stats.away_xg + ".";
  }
  if (hSot && aSot) story += " التسديدات على المرمى " + hSot + " — " + aSot + ".";
  if (reds.length) {
    story += " شهدت المواجهة " + reds.length + " طرداً: " + reds.map((r) => r.player + (r.time ? " (د." + r.time + ")" : "") + (r.team ? " / " + r.team : "")).join("، ") + ".";
  }
  if (pens.length) story += " منها " + pens.length + " من ضربة جزاء.";
  if (last && parseInt(last.time, 10) >= 80 && margin <= 1 && winner) {
    story += " الحسم تأخّر حتى د." + last.time + " عبر " + last.player + ".";
  }

  const p1 = "## 1. ♟️ القصة الرئيسية للمباراة\n\n" + story;

  const bullets = [];
  for (const e of events) {
    const t = e.time ? "د." + e.time + ": " : "";
    if (e.type === "goal") {
      if (e.reason === "هدف عكسي") {
        bullets.push("• " + t + "هدف عكسي من " + (e.player || "") + (e.team ? " (لصالح " + e.team + ")" : ""));
      } else {
        bullets.push("• " + t + "هدف " + (e.player || "") + (e.assist ? " (صناعة: " + e.assist + ")" : "") + (e.reason ? " [" + e.reason + "]" : "") + " (" + (e.team || "") + ")");
      }
    } else if (e.type === "card" && e.card_type === "red") {
      bullets.push("• " + t + "طرد " + (e.player || "") + " (" + (e.team || "") + ")");
    } else if (e.type === "card") {
      bullets.push("• " + t + "إنذار " + (e.player || "") + " (" + (e.team || "") + ")");
    } else if (e.type === "sub") {
      bullets.push("• " + t + "تبديل: دخول " + e.player_in + " بدلاً من " + e.player_out + " (" + (e.team || "") + ")");
    } else if (e.type === "missed_penalty") {
      bullets.push("• " + t + "ضربة جزاء ضائعة" + (e.player ? ": " + e.player : "") + (e.reason ? " [" + e.reason + "]" : ""));
    } else if (e.type === "goal_cancelled") {
      bullets.push("• " + t + "هدف ملغى" + (e.player ? ": " + e.player : ""));
    } else if (e.type === "var") {
      bullets.push("• " + t + "الفار: " + (e.reason || "مراجعة") + (e.player ? " (" + e.player + ")" : ""));
    }
  }
  const p2 = "## 2. ⏱️ تسلسل الأحداث\n\n" + (bullets.length ? bullets.join("\n\n") : "• لم تُسجَّل أحداث مفصّلة في المصدر.");

  const bits = (rows || []).map((row) => "• " + row.type + ": " + row.home + " — " + row.away);
  const p3 =
    "## 3. 📊 ماذا تقول الأرقام\n\n" +
    (bits.length ? bits.join("\n\n") + "\n\nالمصدر: مركز بيانات كوروفا لنفس المواجهة." : "الأرقام التفصيلية غير مكتملة في المصدر لهذه المواجهة.");

  const p4p = [];
  const scored = {};
  for (const g of goals) {
    if (!g.player || g.reason === "هدف عكسي") continue;
    if (!scored[g.player]) scored[g.player] = { n: 0, times: [], team: g.team, pens: 0, assists: [] };
    scored[g.player].n++;
    if (g.time) scored[g.player].times.push(g.time);
    if (g.reason === "ضربة جزاء") scored[g.player].pens++;
    if (g.assist) scored[g.player].assists.push(g.assist);
  }
  if (potm) {
    const pname = String(potm).replace(/\s*\(تقييم.*$/, "").trim();
    const bag = scored[pname] || Object.keys(scored).map((k) => scored[k].n && potm.indexOf(k) >= 0 ? scored[k] : null).find(Boolean);
    let line = "• **" + potm + ":** رجل اللقاء حسب تقييم المواجهة.";
    if (bag && bag.n) {
      const lab = hatLabel(bag.n);
      line += " سجّل " + (lab ? lab : bag.n === 1 ? "هدفاً" : bag.n + " أهداف") + (bag.times.length ? " في د." + bag.times.join(" و د.") : "") + ".";
    }
    p4p.push(line);
  }
  for (const [name, bag] of Object.entries(scored)) {
    if (potm && potm.indexOf(name) >= 0) continue;
    const lab = hatLabel(bag.n);
    let line = "• **" + name + ":** ";
    if (lab) line += lab + " (" + bag.times.map((t) => "د." + t).join("، ") + ")";
    else line += "هدف" + (bag.times[0] ? " في د." + bag.times[0] : "");
    if (bag.pens) line += " منها ضربة جزاء";
    if (bag.team) line += " لصالح " + bag.team;
    line += ".";
    p4p.push(line);
  }
  for (const g of ownGoals) {
    p4p.push("• **" + g.player + ":** هدف عكسي في د." + g.time + " غيّر مسار النتيجة، وليس نقطة إيجابية في تقييمه.");
  }
  for (const r of reds) {
    p4p.push("• **" + r.player + ":** طُرد في د." + (r.time || "?") + (r.team ? " (" + r.team + ")" : "") + " وأثّر على عدد لاعبي فريقه.");
  }
  const rated = [];
  for (const side of ["home_team", "away_team"]) {
    for (const p of xiPlayers(details, side)) {
      const rat = numStat(p.rating);
      if (!p.player || rat == null || rat < 8) continue;
      if (potm && potm.indexOf(p.player) >= 0) continue;
      if (scored[p.player]) continue;
      rated.push({ name: p.player, rating: p.rating, team: side === "home_team" ? home : away });
    }
  }
  rated.sort((a, b) => numStat(b.rating) - numStat(a.rating));
  for (const p of rated.slice(0, 3)) {
    p4p.push("• **" + p.name + ":** تقييم " + p.rating + " مع " + p.team + " من أرقام المواجهة.");
  }
  const p4 = "## 4. 🌟 تقييم أبرز اللاعبين\n\n" + (p4p.length ? p4p.join("\n\n") : "• أسماء بارزة غير مكتملة في المصدر.");

  const p5 =
    "## 5. 🔄 التبديلات\n\n" +
    (subs.length
      ? subs.map((s) => "• د." + (s.time || "?") + ": دخول " + s.player_in + " بدلاً من " + s.player_out + (s.team ? " (" + s.team + ")" : "")).join("\n\n")
      : "• لم تُسجَّل تبديلات في أحداث المباراة.");

  let next = "";
  const isQual = /تصفيات|أمم أفريقيا|أمم إفريقيا|دوري الأمم|أبطال/.test(comp);
  if (!winner) {
    next = "التعادل (" + result + ") بين " + home + " و" + away + " يترك الحسابات مفتوحة في " + comp + ".";
    if (hXg != null && aXg != null && Math.abs(hXg - aXg) >= 0.8) {
      next += " أرقام xG (" + stats.home_xg + " — " + stats.away_xg + ") لا تطابق التعادل تماماً.";
    }
  } else if (margin >= 4) {
    next = winner + " يخرج بفارق " + margin + " أهداف (" + result + ") في " + comp + "، وهي نتيجة ثقيلة على " + loser + ".";
  } else if (reds.some((r) => r.team && r.team.indexOf(loser) >= 0)) {
    next = winner + " يحصد الثلاث نقاط (" + result + ") في " + comp + " بعد طرد في صفوف " + loser + ".";
  } else if (winPoss != null && losePoss != null && winPoss + 8 < losePoss) {
    next = winner + " يغادر بنتيجة (" + result + ") رغم أن الاستحواذ كان لصالح " + loser + ". الأرقام من مركز بيانات كوروفا لنفس المواجهة.";
  } else if (isQual) {
    next = winner + " يضيف نتيجة (" + result + ") إلى رصيده في " + comp + "، بينما يبحث " + loser + " عن تصحيح في الجولات المقبلة ضمن نفس المسابقة.";
  } else {
    next = winner + " يخرج بنتيجة (" + result + ") من مواجهة " + home + " و" + away + " في " + comp + ".";
  }
  if (ownGoals.length && winner) next += " الهدف العكسي كان جزءاً من مسار هذه النتيجة.";
  next += " المصدر: أرقام هذه المواجهة فقط.";
  const p6 = "## 6. 🔮 ماذا بعد؟\n\n" + next;

  return [p1, p2, p3, p4, p5, p6].join("\n\n");
}

function buildHtml(m, details) {
  const home = m.home;
  const away = m.away;
  const hs = String(m.home_score ?? "");
  const as = String(m.away_score ?? "");
  const comp = m.league_name || "";
  const date = m.date || "";
  const rawStats = details.statistics || [];
  const stats = parseStats(rawStats);
  const rows = statRows(rawStats);
  const events = eventsOf(details, m);
  const potm = potmName(details);
  const hf = txt(details.home_formation || m.home_formation);
  const af = txt(details.away_formation || m.away_formation);
  const hPlayers = xiPlayers(details, "home_team");
  const aPlayers = xiPlayers(details, "away_team");
  const hXI = xiOf(details, "home_team");
  const aXI = xiOf(details, "away_team");
  const goals = events.filter((e) => e.type === "goal");
  const venue = txt(details.stadium || m.stadium);
  const referee = txt(details.referee || m.referee);
  const matchId = m.id || m.event_key || details.id || "";

  const goalsHtml = goals.length
    ? '<div style="font-size:13.5px;color:#cbd5e1;margin-top:12px;line-height:1.6">' +
      goals.map((g) => "⚽ " + esc(g.player) + (g.time ? " (" + esc(g.time) + "')" : "")).join(" • ") +
      "</div>"
    : "";

  let meta = "<span>📅 " + esc(date) + "</span> | <span>🏆 " + esc(comp) + "</span>";
  if (venue) meta += " | <span>🏟️ " + esc(venue) + "</span>";
  if (referee) meta += " | <span>⚖️ " + esc(referee) + "</span>";

  const statCells = rows.slice(0, 8).map((row) => {
    return (
      '<div><span style="color:#94a3b8">' +
      esc(row.type) +
      ':</span> <b style="color:#e7aa20">' +
      esc(row.home) +
      '</b> - <b style="color:#38bdf8">' +
      esc(row.away) +
      "</b></div>"
    );
  });

  const pitchHtml =
    hPlayers.length || aPlayers.length
      ? '<div style="margin:24px 0">' +
        '<h4 style="margin:0 0 10px;font-size:16.5px;color:#e7aa20 !important;font-weight:800">📋 التشكيل والتمركز الأساسي لكلا الفريقين</h4>' +
        boardSvg({
          id: matchId,
          home,
          away,
          hf: hf || "4-3-3",
          af: af || "4-2-3-1",
          homePlayers: hPlayers,
          awayPlayers: aPlayers,
        }) +
        "</div>"
      : "";

  const parts = [];
  parts.push("<!-- korova-match:" + esc(String(matchId)) + " -->");
  parts.push('<div class="ktn-news ktn-tactical-article" dir="rtl" style="font-size:16.5px;line-height:1.95;color:#e1e4e8 !important;margin-top:14px">');
  parts.push(
    '<div style="margin:0 0 20px;max-width:100%;overflow-x:auto">' +
      scorecardSvg({
        id: matchId,
        home,
        away,
        hs,
        as,
        comp,
        date,
        venue,
        referee,
        potm,
      }) +
      "</div>"
  );
  parts.push(
    '<div style="background:linear-gradient(135deg, #131c26 0%, #1a2736 100%);border:1px solid #2b3d52;border-radius:12px;padding:20px;margin:0 0 24px;box-shadow:0 6px 20px rgba(0,0,0,0.3)">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #2b3d52;padding-bottom:12px;margin-bottom:14px;flex-wrap:wrap;gap:8px">' +
      '<span style="background:#e7aa20;color:#0b1118;font-weight:800;font-size:12px;padding:4px 10px;border-radius:6px;letter-spacing:0.5px">تحليل تكتيكي | KOROVA TACTICS</span>' +
      '<span style="color:#94a3b8;font-size:13px">' +
      meta +
      "</span></div>" +
      '<div style="text-align:center;margin:12px 0 16px">' +
      '<div style="display:flex;justify-content:center;align-items:center;gap:14px;flex-wrap:wrap">' +
      '<div style="font-size:22px;font-weight:900;color:#f8fafc;display:flex;align-items:center;gap:10px"><span>' +
      esc(home) +
      '</span><span style="background:#e7aa20;color:#0b1118;font-size:22px;font-weight:900;padding:4px 14px;border-radius:8px;min-width:32px;text-align:center">' +
      esc(hs) +
      "</span></div>" +
      '<span style="color:#64748b;font-size:20px;font-weight:900">-</span>' +
      '<div style="font-size:22px;font-weight:900;color:#f8fafc;display:flex;align-items:center;gap:10px"><span style="background:#38bdf8;color:#0b1118;font-size:22px;font-weight:900;padding:4px 14px;border-radius:8px;min-width:32px;text-align:center">' +
      esc(as) +
      "</span><span>" +
      esc(away) +
      "</span></div></div>" +
      goalsHtml +
      "</div>" +
      (statCells.length
        ? '<div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:12px;background:#0d1520;border-radius:8px;padding:12px;font-size:13px;border:1px solid #1f2e3f">' +
          statCells.join("") +
          "</div>"
        : "") +
      "</div>"
  );
  if (pitchHtml) parts.push(pitchHtml);
  parts.push('<div class="ktn-tactical-body" style="margin-top:20px;color:#e2e8f0 !important">' + mdToHtml(analysisText(m, details, stats, events, potm, rows)) + "</div>");
  parts.push(
    '<div style="background:#0a1017;border:1px solid #1a2736;border-radius:12px;padding:18px;margin:32px 0 20px">' +
      '<div style="font-weight:800;color:#38bdf8;font-size:15px;margin-bottom:12px;border-bottom:1px solid #1e293b;padding-bottom:6px">📌 قد يعجبك أيضاً في كوروفا سبور:</div>' +
      '<div style="display:flex;flex-direction:column;gap:10px;font-size:13.5px">' +
      '<div><a href="https://korovasa.blogspot.com/search/label/تحليل-تكتيكي" style="color:#f8fafc;text-decoration:none;font-weight:700">🏆 تصفح كافة التحليلات التكتيكية الحصرية للمباريات الكبرى</a></div>' +
      '<div><a href="https://korovasa.blogspot.com/search/label/مقالات" style="color:#94a3b8;text-decoration:none">📰 قراءات فنية وتقارير استقصائية معمقة حول خطط المدربين</a></div>' +
      "</div></div>"
  );
  parts.push(
    '<div style="border-top:1px solid #233242;padding-top:14px;margin-top:28px;display:flex;justify-content:space-between;align-items:center;font-size:12.5px;color:#94a3b8;flex-wrap:wrap;gap:8px">' +
      "<span>✍️ حرره: <b>فريق التحليل التكتيكي</b> — موقع كوروفا سبور</span>" +
      "<span>© 2026 KOROVA SPORT | جميع الحقوق محفوظة</span></div>"
  );
  parts.push("</div>");
  return parts.join("\n");
}

async function main() {
  console.log(APPLY ? "🔧 apply — نشر تحليل من الووركر" : "👀 preview — بلا نشر");
  if (MATCH_ARG) {
    const details = await detailsOf(MATCH_ARG);
    if (!details) fail("ما لقيناش تفاصيل " + MATCH_ARG);
    const m = {
      id: details.id || MATCH_ARG,
      home: details.home,
      away: details.away,
      home_score: details.home_score,
      away_score: details.away_score,
      league_name: details.league_name,
      date: details.date,
      status: details.status,
    };
    const subs = subsFromDetails(details, m);
    const rows = statRows(details.statistics || []);
    const ev = eventsOf(details, m);
    const html = buildHtml(m, details);
    const empty = /لا توجد بيانات.{0,80}تبديل/.test(html);
    const hasSec = /🔄\s*التبديلات/.test(html);
    const inHtml = rows.filter((row) => html.indexOf(row.type) >= 0).length;
    console.log(
      "🔬",
      makeTitle(m),
      "· تبديلات",
      subs.length,
      "· أحداث",
      ev.length,
      "· أرقام",
      rows.length,
      "· في المقال",
      inHtml,
      "· svg",
      (html.match(/<svg/g) || []).length,
      "· قصة",
      /القصة الرئيسية/.test(html),
      "· §5",
      hasSec,
      "· جملة فاضية",
      empty
    );
    if (empty) fail("حاجز: جملة بيانات التبديلات الفاضية");
    if (subs.length && !hasSec) fail("حاجز: التبديلات كاينة وما بانتش");
    return;
  }

  const today = DATE_ARG || dayAlgiers(0);
  const yesterday = DATE_ARG ? DATE_ARG : dayAlgiers(-1);
  const dates = DATE_ARG ? [DATE_ARG] : [today, yesterday];
  let matches = [];
  for (const d of dates) {
    const list = await matchesOn(d);
    console.log("📅", d, list.length, "مباراة");
    matches = matches.concat(list);
  }

  const existing = await listTactical();
  const ntWindow = matches.some((m) => finished(m) && isNtMatch(m) && tier(m) <= 2);
  const cand = matches
    .filter(finished)
    .filter(eligible)
    .filter((m) => m.id || m.event_key)
    .filter((m) => m.home_score != null && m.away_score != null)
    .filter((m) => !alreadyPosted(m, existing))
    .map((m) => ({ m, rank: rankOf(m, today, yesterday, ntWindow) }))
    .filter((x) => x.rank > 0)
    .sort((a, b) => b.rank - a.rank);

  console.log("🎯 مؤهلة جديدة:", cand.length, ntWindow ? "(نافذة منتخبات)" : "(أندية)");
  if (!cand.length) {
    console.log("✅ ما كاش مباراة جديدة.");
    console.log(JSON.stringify({ apply: APPLY, published: 0, candidates: 0 }));
    return;
  }

  const tok = APPLY ? await token() : "";
  let published = 0;
  for (const item of cand) {
    if (published >= MAX) break;
    const m = item.m;
    const id = m.id || m.event_key;
    const details = await detailsOf(id);
    if (!details) {
      console.log("⏭️ بلا تفاصيل:", m.home, "–", m.away);
      continue;
    }
    const subs = subsFromDetails(details, m);
    const title = makeTitle(m);
    console.log((APPLY ? "✍️ " : "📝 ") + title + (subs.length ? " · تبديلات " + subs.length : " · بلا تبديلات في المصدر") + " · rank " + item.rank);
    if (!APPLY) {
      published++;
      continue;
    }
    const html = buildHtml(m, details);
    if (/لا توجد بيانات.{0,80}تبديل/.test(html)) fail("حاجز: جملة بيانات التبديلات الفاضية ما خاصهاش تتنشر");
    if (subs.length && !/🔄\s*التبديلات/.test(html)) fail("حاجز: التبديلات كاينة في المصدر وما بانتش في المقال");
    const labels = ["أسرار-التكتيك", "تحليل-تكتيكي", "مقالات", "KOROVA أصلي", m.home, m.away, stripEmoji(m.league_name)].filter(Boolean);
    const slug = slugFromTitle(title);
    const r = await api(tok, "/posts?isDraft=false", {
      method: "POST",
      body: JSON.stringify({ kind: "blogger#post", title: slug, content: html, labels }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) {
      console.log("🚫 429 — نوقفو.");
      break;
    }
    if (!r.ok) {
      console.log("⚠️ نشر فشل", r.status, JSON.stringify(j).slice(0, 160));
      continue;
    }
    if (j.id) {
      const patched = await api(tok, "/posts/" + encodeURIComponent(j.id), {
        method: "PATCH",
        body: JSON.stringify({ title }),
      });
      if (patched.status === 429) {
        console.log("🚫 429 بعد النشر — نوقفو. الرابط:", j.url || slug);
        published++;
        break;
      }
    }
    published++;
    console.log("✅", slug, j.url || j.id);
    await sleep(500);
  }
  console.log(JSON.stringify({ apply: APPLY, published, candidates: cand.length }));
}

main().catch((e) => fail(String(e && e.message ? e.message : e)));
