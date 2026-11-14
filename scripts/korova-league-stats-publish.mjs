#!/usr/bin/env node
/**
 * GitHub يجيب هدّافين / صنّاع / أبرز لاعبي الدوريات من ووركر كوروفا وينشر.
 * كل لاعب فقرة من أرقامو — ماشي نفس الجملة. قوقل سكريبت ما نلمسوهش.
 *
 *   node scripts/korova-league-stats-publish.mjs --preview
 *   node scripts/korova-league-stats-publish.mjs --apply
 *   node scripts/korova-league-stats-publish.mjs --league=47 --dump
 *
 * أسرار GH: GOOGLE_CLIENT_ID · GOOGLE_CLIENT_SECRET · GOOGLE_REFRESH_TOKEN
 * متغيرات: NEWS_BLOG_ID · KOROVA_MATCH_WORKER · MAX_POSTS
 */
const args = process.argv.slice(2);
const ARG = new Set(args);
const APPLY = ARG.has("--apply");
const DUMP = ARG.has("--dump");
const LEAGUE_ARG = (args.find((a) => a.startsWith("--league=")) || "").slice(9);
const BLOG_ID = String(process.env.NEWS_BLOG_ID || "").trim() || "5853455550669758392";
const WORKER = String(process.env.KOROVA_MATCH_WORKER || "https://korovasa.hakimziour762.workers.dev").replace(/\/+$/, "");
const SITE = "https://korovasa.blogspot.com/";
const MAX = Math.min(12, Math.max(1, Number(process.env.MAX_POSTS || 10)));
const UA = "KorovaLeagueStats/1.0";

const LEAGUES = [
  /* منتخبات — الجزائر/أفريقيا أولًا */
  { id: "10608", name: "تصفيات كأس أمم أفريقيا", slug: "تصفيات-أمم-أفريقيا", en: "afcon-q", nt: true },
  { id: "289", name: "كأس أمم أفريقيا", slug: "كأس-أمم-أفريقيا", en: "afcon", nt: true },
  { id: "9806", name: "دوري الأمم الأوروبية", slug: "دوري-الأمم-الأوروبية", en: "nations-league", nt: true },
  { id: "77", name: "كأس العالم", slug: "كأس-العالم", en: "world-cup", nt: true },
  { id: "44", name: "كوبا أمريكا", slug: "كوبا-أمريكا", en: "copa-america", nt: true },
  /* أندية */
  { id: "516", name: "الدوري الجزائري", slug: "الدوري-الجزائري", en: "algeria" },
  { id: "47", name: "الدوري الإنجليزي", slug: "الدوري-الإنجليزي", en: "premier-league" },
  { id: "87", name: "الدوري الإسباني", slug: "الدوري-الإسباني", en: "la-liga" },
  { id: "55", name: "الدوري الإيطالي", slug: "الدوري-الإيطالي", en: "serie-a" },
  { id: "54", name: "الدوري الألماني", slug: "الدوري-الألماني", en: "bundesliga" },
  { id: "53", name: "الدوري الفرنسي", slug: "الدوري-الفرنسي", en: "ligue-1" },
  { id: "42", name: "دوري أبطال أوروبا", slug: "دوري-أبطال-أوروبا", en: "ucl" },
  { id: "526", name: "دوري أبطال أفريقيا", slug: "دوري-أبطال-أفريقيا", en: "caf-cl" },
];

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
function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
function arN(n, one, two, few, many) {
  n = Math.round(num(n));
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return n + " " + few;
  return n + " " + many;
}
function arGoals(n) {
  return arN(n, "هدف واحد", "هدفان", "أهداف", "هدفًا");
}
function arGoalsGen(n) {
  return arN(n, "هدف واحد", "هدفين", "أهداف", "هدفًا");
}
function arAssists(n) {
  return arN(n, "تمريرة حاسمة واحدة", "تمريرتان حاسمتان", "تمريرات حاسمة", "تمريرة حاسمة");
}
function who(p, lg) {
  const t = esc(p.team);
  return lg && lg.nt ? "مع منتخب " + t : "لاعب " + t;
}
function sideOf(p, lg) {
  return lg && lg.nt ? "منتخب " + esc(p.team) : esc(p.team);
}
function roundBit(round) {
  return round > 0 ? " بعد الجولة " + round : "";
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
async function fetchJson(url) {
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) return null;
  return r.json().catch(() => null);
}

function wrap(html) {
  return (
    '<div class="ktn-stats" style="max-width:780px;margin:0 auto;background:#0b1118;color:#e2e8f0;padding:8px 4px 28px;font-family:Tahoma,sans-serif;direction:rtl">' +
    html +
    '<div style="border-top:1px solid #233242;padding-top:14px;margin-top:28px;font-size:12.5px;color:#94a3b8">المصدر: مركز بيانات كوروفا لنفس المسابقة. الأرقام تتبدّل مع كل جولة.</div></div>'
  );
}
function h2(t) {
  return (
    '<h2 style="color:#e7aa20 !important;font-size:19.5px;font-weight:800;margin:28px 0 12px;border-bottom:2px solid #233242;padding-bottom:8px">' +
    esc(t) +
    "</h2>"
  );
}
function p(t) {
  return '<p style="margin:0 0 16px;line-height:2;color:#e2e8f0 !important;font-size:16px;text-align:justify">' + t + "</p>";
}

function mergePlayers(scorers, assists) {
  const gs = new Map();
  const as = new Map();
  for (const p of scorers || []) {
    const k = String(p.player_key || p.player_name || "");
    if (k) gs.set(k, p);
  }
  for (const p of assists || []) {
    const k = String(p.player_key || p.player_name || "");
    if (k) as.set(k, p);
  }
  const keys = new Set([...gs.keys(), ...as.keys()]);
  const out = [];
  for (const k of keys) {
    const g = gs.get(k) || {};
    const a = as.get(k) || {};
    const goals = num(g.goals);
    const ast = num(a.assists) || num(g.assists);
    const pen = num(g.penalty_goals);
    out.push({
      key: k,
      name: String(g.player_name || a.player_name || "").trim(),
      team: String(g.team_name || a.team_name || "").trim(),
      team_key: String(g.team_key || a.team_key || ""),
      img: String(g.player_image || a.player_image || ""),
      logo: String(g.team_logo || a.team_logo || ""),
      goals,
      assists: ast,
      pen,
      open: Math.max(0, goals - pen),
      ga: goals + ast,
    });
  }
  return out.filter((p) => p.name && (p.goals > 0 || p.assists > 0));
}

function attachTeam(rows, standings) {
  const byKey = new Map();
  const byName = new Map();
  for (const r of standings || []) {
    byKey.set(String(r.team_key || ""), r);
    byName.set(String(r.team_name || ""), r);
  }
  for (const p of rows) {
    const st = byKey.get(p.team_key) || byName.get(p.team) || null;
    p.teamGf = st ? num(st.goals_for) : 0;
    p.played = st ? num(st.played) : 0;
    p.share = p.teamGf ? Math.round((p.goals / p.teamGf) * 100) : 0;
    p.rate = p.played ? p.goals / p.played : 0;
  }
  return rows;
}

function rankBy(rows, key) {
  const s = rows.slice().sort((a, b) => {
    if (b[key] !== a[key]) return b[key] - a[key];
    if (key === "ga" && b.assists !== a.assists) return b.assists - a.assists;
    if (b.goals !== a.goals) return b.goals - a.goals;
    return b.assists - a.assists;
  });
  let last = null;
  let place = 0;
  return s.map((p, i) => {
    if (last == null || p[key] !== last) place = i + 1;
    last = p[key];
    return Object.assign({}, p, { place });
  });
}

function tiedNames(list, p, key) {
  return list.filter((x) => x[key] === p[key] && x.name !== p.name).map((x) => x.name);
}

function scorerBlurb(p, list, lg) {
  const league = lg.name;
  const tied = tiedNames(list, p, "goals");
  const next = list.find((x) => x.place === p.place + 1) || list.find((x) => x.goals < p.goals);
  const gap = next ? p.goals - next.goals : 0;
  const bits = [];
  if (p.place === 1 && tied.length) {
    bits.push(
      "صدارة مشتركة في هدّافي " +
        league +
        ": <b>" +
        esc(p.name) +
        "</b> " +
        who(p, lg) +
        " على الرأس برصيد " +
        arGoals(p.goals) +
        "، بنفس العدد مع " +
        tied.map(esc).join(" و") +
        "."
    );
  } else if (p.place === 1 && gap >= 3) {
    bits.push(
      "<b>" +
        esc(p.name) +
        "</b> يبتعد في صدارة هدّافي " +
        league +
        " بـ" +
        arGoals(p.goals) +
        " " +
        who(p, lg) +
        "، بفارق " +
        arGoalsGen(gap) +
        " عن " +
        esc(next.name) +
        "."
    );
  } else if (p.place === 1) {
    bits.push(
      "يتصدّر <b>" +
        esc(p.name) +
        "</b> " +
        who(p, lg) +
        " قائمة هدّافي " +
        league +
        " برصيد " +
        arGoals(p.goals) +
        (next ? "، أمام " + esc(next.name) + " بفارق " + arGoalsGen(gap) : "") +
        "."
    );
  } else if (tied.length) {
    bits.push(
      "<b>" +
        esc(p.name) +
        "</b> يتقاسم المركز " +
        p.place +
        " مع " +
        tied.slice(0, 2).map(esc).join(" و") +
        " برصيد " +
        arGoals(p.goals) +
        " لـ" +
        sideOf(p, lg) +
        "."
    );
  } else if (p.place <= 3) {
    bits.push(
      "في المركز " +
        p.place +
        "، <b>" +
        esc(p.name) +
        "</b> " +
        who(p, lg) +
        " سجّل " +
        arGoals(p.goals) +
        " وما زال قريبًا من دائرة الصدارة."
    );
  } else if (p.place >= 8 && p.goals >= 5) {
    bits.push(
      "من خارج المراكز الأولى: <b>" +
        esc(p.name) +
        "</b> (" +
        sideOf(p, lg) +
        ") يحتفظ بـ" +
        arGoals(p.goals) +
        " في المرتبة " +
        p.place +
        "."
    );
  } else {
    bits.push(
      "<b>" + esc(p.name) + "</b> " + who(p, lg) + " في المرتبة " + p.place + " بـ" + arGoals(p.goals) + "."
    );
  }
  if (p.pen > 0 && p.pen * 2 >= p.goals) {
    bits.push("نصف رصيده أو أكثر من ركلات الجزاء (" + p.pen + " من " + p.goals + ").");
  } else if (p.pen === 0 && p.goals >= 4) {
    bits.push("كل أهدافه من اللعب المفتوح، بلا أي ركلة جزاء.");
  } else if (p.pen > 0) {
    bits.push("منها " + arGoals(p.pen) + " من الجزاء، و" + arGoals(p.open) + " من اللعب المفتوح.");
  }
  if (p.share >= 40 && p.teamGf) {
    bits.push(
      "يمثّل " +
        p.share +
        "٪ من أهداف " +
        sideOf(p, lg) +
        " (" +
        p.goals +
        " من " +
        p.teamGf +
        ") — " +
        (lg.nt ? "المنتخب" : "الفريق") +
        " يعتمد عليه هجوميًا."
    );
  } else if (p.share >= 25 && p.teamGf) {
    bits.push("حصّته " + p.share + "٪ من أهداف " + sideOf(p, lg) + " في البطولة.");
  }
  if (p.assists >= 5) {
    bits.push("ولا يكتفي بالتسجيل: أضاف " + arAssists(p.assists) + " ليصل مجموع مساهماته إلى " + p.ga + ".");
  } else if (p.assists >= 2) {
    bits.push("أضاف أيضًا " + arAssists(p.assists) + ".");
  } else if (p.assists === 0 && p.goals >= 6) {
    bits.push("لم تُحتسب له تمريرة حاسمة حتى الآن؛ تأثيره تهديدي بحت.");
  }
  if (p.played && p.rate >= 0.7) {
    bits.push(
      "معدّله " +
        p.rate.toFixed(2) +
        " هدف في المباراة من " +
        p.played +
        (lg.nt ? " لقاءات لمنتخبه." : " لقاءات لفريقه.")
    );
  }
  return bits.join(" ");
}

function assistBlurb(p, list, lg) {
  const league = lg.name;
  const tied = tiedNames(list, p, "assists");
  const next = list.find((x) => x.assists < p.assists);
  const bits = [];
  if (p.place === 1 && tied.length) {
    bits.push(
      "صناعة الأهداف في " +
        league +
        " موزّعة في القمة: <b>" +
        esc(p.name) +
        "</b> (" +
        sideOf(p, lg) +
        ") يتقاسم الصدارة بـ" +
        arAssists(p.assists) +
        "."
    );
  } else if (p.place === 1) {
    bits.push(
      "يتصدّر <b>" +
        esc(p.name) +
        "</b> " +
        who(p, lg) +
        " صنّاع " +
        league +
        " بـ" +
        arAssists(p.assists) +
        (next ? "، أمام " + esc(next.name) : "") +
        "."
    );
  } else if (tied.length) {
    bits.push(
      "<b>" +
        esc(p.name) +
        "</b> يتقاسم المركز " +
        p.place +
        " بين صنّاع التمرير برصيد " +
        arAssists(p.assists) +
        " مع " +
        sideOf(p, lg) +
        "."
    );
  } else {
    bits.push(
      "في المرتبة " +
        p.place +
        "، <b>" +
        esc(p.name) +
        "</b> (" +
        sideOf(p, lg) +
        ") صنع " +
        arAssists(p.assists) +
        "."
    );
  }
  if (p.goals === 0 && p.assists >= 4) {
    bits.push("صانع بلا تسجيل حتى الآن: تأثيره يمرّ عبر الآخرين.");
  } else if (p.goals >= 8 && p.assists >= 4) {
    bits.push("مهاجم/جناح كامل: " + arGoals(p.goals) + " إلى جانب الصناعة، بمجموع " + p.ga + " مساهمة.");
  } else if (p.goals > 0) {
    bits.push("وسجّل أيضًا " + arGoals(p.goals) + " ليصل تأثيره المباشر إلى " + p.ga + ".");
  }
  return bits.join(" ");
}

function impactBlurb(p, list, lg) {
  const league = lg.name;
  const tied = tiedNames(list, p, "ga");
  const bits = [];
  if (p.place === 1 && tied.length) {
    bits.push(
      "قمة المساهمة في " +
        league +
        " مشتركة: <b>" +
        esc(p.name) +
        "</b> (" +
        sideOf(p, lg) +
        ") بـ" +
        p.ga +
        " (" +
        arGoals(p.goals) +
        " و" +
        arAssists(p.assists) +
        ") مع " +
        tied.slice(0, 2).map(esc).join(" و") +
        "."
    );
  } else if (p.place === 1 && p.assists === 0) {
    bits.push(
      "الأكثر تهديفًا في " +
        league +
        " وبالتالي الأعلى مساهمة رقمًا: <b>" +
        esc(p.name) +
        "</b> (" +
        sideOf(p, lg) +
        ") بـ" +
        arGoals(p.goals) +
        " بلا صناعة محتسبة."
    );
  } else if (p.place === 1) {
    bits.push(
      "الأكثر تأثيرًا في " +
        league +
        " رقمًا: <b>" +
        esc(p.name) +
        "</b> (" +
        sideOf(p, lg) +
        ") بـ" +
        p.ga +
        " مساهمة مباشرة (" +
        arGoals(p.goals) +
        " و" +
        arAssists(p.assists) +
        ")."
    );
  } else if (p.assists >= p.goals && p.assists >= 3) {
    bits.push(
      "<b>" +
        esc(p.name) +
        "</b> يبني أكثر ممّا يسجّل: " +
        arAssists(p.assists) +
        " مقابل " +
        arGoals(p.goals) +
        " مع " +
        sideOf(p, lg) +
        "، ومجموعه " +
        p.ga +
        " في المرتبة " +
        p.place +
        "."
    );
  } else if (p.goals >= 6 && p.assists === 0) {
    bits.push(
      "<b>" +
        esc(p.name) +
        "</b> رأس حربة كلاسيكي: " +
        arGoals(p.goals) +
        " بلا صناعة محتسبة، ومع ذلك يبقى في دائرة الأبرز (المركز " +
        p.place +
        ")."
    );
  } else if (p.goals >= 3 && p.assists >= 3) {
    bits.push(
      "توازن هجومي عند <b>" +
        esc(p.name) +
        "</b> " +
        who(p, lg) +
        ": " +
        arGoals(p.goals) +
        " و" +
        arAssists(p.assists) +
        " (مجموع " +
        p.ga +
        ")."
    );
  } else {
    bits.push(
      "<b>" +
        esc(p.name) +
        "</b> (" +
        sideOf(p, lg) +
        ") في المرتبة " +
        p.place +
        " بين الأكثر مساهمة بـ" +
        p.ga +
        " (" +
        p.goals +
        "+" +
        p.assists +
        ")."
    );
  }
  if (p.share >= 30 && p.goals) {
    bits.push("أهدافه تمثّل " + p.share + "٪ من إنتاج " + sideOf(p, lg) + ".");
  }
  if (p.pen > 0 && p.pen * 2 >= p.goals && p.goals) {
    bits.push("جزء كبير من أهدافه من الجزاء (" + p.pen + ").");
  }
  return bits.join(" ");
}

function playerCard(p, blurb, statsLine) {
  const accent = p.place === 1 ? "#e7aa20" : p.place === 2 ? "#38bdf8" : "#334155";
  const img = p.img
    ? '<img src="' +
      esc(p.img) +
      '" width="52" height="52" alt="' +
      esc(p.name) +
      '" style="border-radius:50%;border:2px solid ' +
      accent +
      ';background:#111;object-fit:cover">'
    : "";
  return (
    '<div style="background:#0e1722;border-right:3px solid ' +
    accent +
    ';border-radius:8px;padding:14px 16px;margin:0 0 14px">' +
    '<div style="display:flex;gap:12px;align-items:center">' +
    img +
    "<div>" +
    '<div style="font-weight:800;color:#e7aa20;font-size:16.5px">' +
    p.place +
    ". " +
    esc(p.name) +
    "</div>" +
    '<div style="color:#94a3b8;font-size:13px;margin-top:2px">' +
    esc(p.team) +
    (statsLine ? " · " + statsLine : "") +
    "</div></div></div>" +
    '<p style="margin:10px 0 0;line-height:1.95;color:#e2e8f0;font-size:15.5px">' +
    blurb +
    "</p></div>"
  );
}

function tableHtml(rows, cols) {
  let h =
    '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px;color:#e2e8f0">' +
    '<thead><tr style="background:#111c28">';
  for (const c of cols) {
    h += '<th style="padding:8px;text-align:center;color:#e7aa20">' + esc(c.label) + "</th>";
  }
  h += "</tr></thead><tbody>";
  rows.forEach((p, i) => {
    h += '<tr style="background:' + (i % 2 ? "#0e1722" : "transparent") + '">';
    for (const c of cols) {
      const v = typeof c.val === "function" ? c.val(p, i) : p[c.val];
      const extra = c.key ? 'font-weight:800;color:#e7aa20' : "";
      h += '<td style="padding:8px;text-align:center;border-bottom:1px solid #1e293b;' + extra + '">' + v + "</td>";
    }
    h += "</tr>";
  });
  return h + "</tbody></table></div>";
}

function stamp(kind, leagueId, sig) {
  return "<!-- korova-stats:" + leagueId + ":" + kind + ":" + sig + " -->";
}

function buildScorersArticle(lg, pack) {
  const { season, round, scorers, merged } = pack;
  const top = rankBy(
    merged.filter((p) => p.goals > 0),
    "goals"
  ).slice(0, 10);
  const tableRows = rankBy(
    merged.filter((p) => p.goals > 0),
    "goals"
  ).slice(0, 25);
  if (!top.length) return null;
  const leader = top[0];
  const title = "هدافو " + lg.name + (season ? " " + season : "") + roundBit(round) + " — " + leader.name;
  const desc =
    "قائمة هدّافي " + lg.name + roundBit(round) + ": " + leader.name + " بـ" + leader.goals + " أهداف، مع قراءة مستقلة لكل لاعب.";
  const sig = [round, leader.name, leader.goals, top.slice(0, 5).map((p) => p.goals).join("-")].join(":");
  let html = stamp("scorers", lg.id, sig);
  html +=
    '<div style="background:#111c29;border-radius:14px;padding:18px;margin-bottom:18px;border:1px solid #22364c">' +
    '<div style="color:#e7aa20;font-weight:900;font-size:13px;letter-spacing:.04em">KOROVA · هدّافو البطولة</div>' +
    '<div style="font-size:22px;font-weight:900;margin:8px 0 4px;color:#f8fafc">' +
    esc(leader.name) +
    "</div>" +
    '<div style="color:#38bdf8">' +
    esc(leader.team) +
    " · " +
    arGoals(leader.goals) +
    (round > 0 ? " · الجولة " + round : "") +
    "</div></div>";
  html += p(
    (round > 0 ? "بعد الجولة " + round : "في المرحلة الحالية") +
      (season ? " من موسم " + esc(season) : "") +
      " في " +
      esc(lg.name) +
      "، هذه قراءة رقمية لكل اسم في العشرة الأوائل — ليست جملة واحدة تُعاد على الجميع."
  );
  html += h2("العشرة الأوائل — لاعبًا لاعبًا");
  for (const pl of top) {
    html += playerCard(pl, scorerBlurb(pl, top, lg), arGoals(pl.goals) + (pl.assists ? " · " + arAssists(pl.assists) : ""));
  }
  html += h2("الترتيب الكامل");
  html += tableHtml(tableRows, [
    { label: "#", val: (p) => p.place },
    { label: "اللاعب", val: (p) => esc(p.name) },
    { label: lg.nt ? "المنتخب" : "النادي", val: (p) => esc(p.team) },
    { label: "أهداف", val: (p) => p.goals, key: true },
    { label: "جزاء", val: (p) => p.pen || "—" },
    { label: "صناعة", val: (p) => p.assists || "—" },
  ]);
  const over3 = merged.filter((p) => p.goals >= 3).length;
  html += p(
    "بلغ " +
      over3 +
      " لاعبًا حاجز الثلاثة أهداف فأكثر، من أصل " +
      merged.filter((p) => p.goals > 0).length +
      " مسجّل في المصدر."
  );
  return { title, desc, html: wrap(html), labels: [lg.slug, "هدافون", "إحصائيات", "KOROVA أصلي"].concat(lg.nt ? ["منتخبات"] : []), sig, kind: "scorers", marker: stamp("scorers", lg.id, sig) };
}

function buildStarsArticle(lg, pack) {
  const { season, round, merged } = pack;
  const impact = rankBy(
    merged.filter((p) => p.ga > 0),
    "ga"
  ).slice(0, 8);
  const makers = rankBy(
    merged.filter((p) => p.assists > 0),
    "assists"
  ).slice(0, 8);
  if (!impact.length) return null;
  if (!makers.length) return null;
  const star = impact[0];
  const title = "أبرز لاعبي " + lg.name + (season ? " " + season : "") + roundBit(round) + " — " + star.name;
  const desc =
    "أبرز لاعبي " + lg.name + roundBit(round) + " حسب المساهمة المباشرة (هدف+صناعة)، مع صنّاع التمرير وقراءة لكل اسم.";
  const sig = [round, star.name, star.ga, makers[0] ? makers[0].name + makers[0].assists : "0"].join(":");
  let html = stamp("stars", lg.id, sig);
  html +=
    '<div style="background:#111c29;border-radius:14px;padding:18px;margin-bottom:18px;border:1px solid #22364c">' +
    '<div style="color:#38bdf8;font-weight:900;font-size:13px">KOROVA · أبرز اللاعبين</div>' +
    '<div style="font-size:22px;font-weight:900;margin:8px 0 4px;color:#f8fafc">' +
    esc(star.name) +
    "</div>" +
    '<div style="color:#e7aa20">' +
    esc(star.team) +
    " · " +
    star.ga +
    " مساهمة (" +
    star.goals +
    "+" +
    star.assists +
    ")" +
    (round > 0 ? " · الجولة " + round : "") +
    "</div></div>";
  html += p(
    "ليست قائمة هدّافين مكرَّرة: هنا نرتّب لاعبي " +
      esc(lg.name) +
      " حسب المساهمة المباشرة (هدف + تمريرة حاسمة)" +
      (round > 0 ? " بعد الجولة " + round : "") +
      "، ثم صنّاع التمرير. كل فقرة مبنية على أرقام اللاعب نفسه."
  );
  html += h2("الأكثر تأثيرًا (هدف + صناعة)");
  for (const pl of impact) {
    html += playerCard(pl, impactBlurb(pl, impact, lg), pl.ga + " مساهمة · " + pl.goals + "G / " + pl.assists + "A");
  }
  if (makers.length) {
    html += h2("صنّاع التمرير");
    for (const pl of makers) {
      html += playerCard(pl, assistBlurb(pl, makers, lg), arAssists(pl.assists) + (pl.goals ? " · " + arGoals(pl.goals) : ""));
    }
  } else {
    html += p("المصدر لم يُرجع تمريرات حاسمة لهذه المسابقة حالياً.");
  }
  html += h2("جدول المساهمة");
  html += tableHtml(impact.concat(makers.filter((m) => !impact.some((i) => i.key === m.key))).slice(0, 20), [
    { label: "#", val: (p, i) => i + 1 },
    { label: "اللاعب", val: (p) => esc(p.name) },
    { label: lg.nt ? "المنتخب" : "النادي", val: (p) => esc(p.team) },
    { label: "أهداف", val: (p) => p.goals },
    { label: "صناعة", val: (p) => p.assists },
    { label: "المجموع", val: (p) => p.ga, key: true },
  ]);
  return { title, desc, html: wrap(html), labels: [lg.slug, "أفضل-لاعبين", "إحصائيات", "KOROVA أصلي"].concat(lg.nt ? ["منتخبات"] : []), sig, kind: "stars", marker: stamp("stars", lg.id, sig) };
}

async function loadLeague(lg) {
  const sc = await fetchJson(WORKER + "/?type=topscorers&league=" + encodeURIComponent(lg.id) + "&t=" + Date.now());
  if (!sc || !sc.success) return null;
  const st = await fetchJson(WORKER + "/?type=standings&league=" + encodeURIComponent(lg.id) + "&t=" + Date.now());
  const standings = (st && st.standings) || [];
  const round = standings.reduce((m, r) => Math.max(m, num(r.played)), 0) || 0;
  const merged = attachTeam(mergePlayers(sc.topscorers || [], sc.topassists || []), standings);
  return { season: sc.season || (st && st.season) || "", round, scorers: sc.topscorers || [], assists: sc.topassists || [], merged, standings };
}

function parseMarker(html) {
  const m = String(html || "").match(/<!-- korova-stats:([^>]+) -->/);
  return m ? m[1].trim() : "";
}

async function listExisting() {
  const out = [];
  const url =
    SITE + "feeds/posts/default/-/" + encodeURIComponent("إحصائيات") + "?alt=json&max-results=50&t=" + Date.now();
  const j = await fetchJson(url);
  const ents = (j && j.feed && j.feed.entry) || [];
  for (const e of ents) {
    const content = (e.content && e.content.$t) || "";
    const marker = parseMarker(content);
    const idRaw = (e.id && e.id.$t) || "";
    const id = (idRaw.match(/post-(\d+)/) || [])[1] || "";
    const title = (e.title && e.title.$t) || "";
    out.push({ id, title, marker });
  }
  return out;
}

function slugOf(lg, kind, round) {
  return (lg.en + "-" + kind + "-r" + round).replace(/[^a-z0-9-]/g, "").slice(0, 70);
}

async function main() {
  console.log(APPLY ? "🔧 apply — نشر إحصائيات الدوريات" : "👀 preview — بلا نشر");
  const want = LEAGUE_ARG ? LEAGUES.filter((l) => l.id === LEAGUE_ARG || l.en === LEAGUE_ARG) : LEAGUES;
  if (!want.length) fail("دوري مجهول " + LEAGUE_ARG);

  const existing = await listExisting().catch(() => []);
  const jobs = [];
  for (const lg of want) {
    const pack = await loadLeague(lg);
    if (!pack || !pack.merged.length) {
      console.log("⏭️ بلا بيانات:", lg.name);
      continue;
    }
    const arts = [buildScorersArticle(lg, pack), buildStarsArticle(lg, pack)].filter(Boolean);
    for (const art of arts) {
      const prefix = lg.id + ":" + art.kind + ":";
      const hit = existing.find((x) => x.marker.indexOf(prefix) === 0);
      const same = hit && hit.marker === lg.id + ":" + art.kind + ":" + art.sig;
      art.lg = lg;
      art.hit = hit;
      art.same = same;
      if (DUMP) {
        const plain = art.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
        console.log("P", art.title);
        console.log(" ", plain.slice(0, 500));
      }
      if (same) {
        console.log("⏭️ بدون تغيير:", art.title);
        continue;
      }
      jobs.push(art);
    }
  }

  console.log("🎯 مقالات تنتظر:", jobs.length, "(حد", MAX + ")");
  if (!jobs.length) {
    console.log(JSON.stringify({ apply: APPLY, published: 0, pending: 0 }));
    return;
  }

  const tok = APPLY ? await token() : "";
  let published = 0;
  for (const art of jobs) {
    if (published >= MAX) break;
    const action = art.hit && art.hit.id ? "تحديث" : "نشر جديد";
    console.log((APPLY ? "✍️ " : "📝 ") + action + " · " + art.title);
    if (!APPLY) {
      published++;
      continue;
    }
    const labels = art.labels.filter(Boolean);
    let r;
    let j;
    if (art.hit && art.hit.id) {
      r = await api(tok, "/posts/" + art.hit.id, {
        method: "PUT",
        body: JSON.stringify({
          kind: "blogger#post",
          id: art.hit.id,
          title: art.title,
          content: art.html,
          labels,
        }),
      });
      j = await r.json().catch(() => ({}));
    } else {
      const slug = slugOf(art.lg, art.kind, art.sig.split(":")[0] || "0");
      r = await api(tok, "/posts?isDraft=false", {
        method: "POST",
        body: JSON.stringify({ kind: "blogger#post", title: slug, content: art.html, labels }),
      });
      j = await r.json().catch(() => ({}));
      if (r.ok && j.id) {
        await sleep(1200);
        const p2 = await api(tok, "/posts/" + j.id, {
          method: "PATCH",
          body: JSON.stringify({ kind: "blogger#post", id: j.id, title: art.title }),
        });
        if (!p2.ok) console.log("⚠️ PATCH العنوان", p2.status);
      }
    }
    if (r.status === 429) {
      console.log("🚫 429 — نوقفو.");
      break;
    }
    if (!r.ok) {
      console.log("⚠️ فشل", r.status, JSON.stringify(j).slice(0, 180));
      continue;
    }
    published++;
    await sleep(2500);
  }
  console.log(JSON.stringify({ apply: APPLY, published, pending: jobs.length }));
}

main().catch((e) => fail(String(e && e.stack ? e.stack : e)));
