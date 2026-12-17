import { fmt, teamPlayers, form, statValue, normalizedVarEvents } from './korova-tactics-engine.mjs';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeHttps = u => {
  const s = String(u ?? '').trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : '';
};
const cleanLabel = v => String(v ?? '').replace(/^[^\p{L}]+/u, '').trim();

const STAT_ROWS = [
  ['Ball possession', 'الاستحواذ', true],
  ['Expected goals (xG)', 'الأهداف المتوقعة (xG)', false],
  ['Total shots', 'إجمالي التسديدات', false],
  ['Shots on target', 'التسديدات على المرمى', false],
  ['Blocked shots', 'تسديدات مصدودة', false],
  ['Big chances', 'الفرص المحققة', false],
  ['Touches in opposition box', 'لمسات داخل منطقة الخصم', false],
  ['Corners', 'الركنيات', false],
  ['Accurate passes', 'التمريرات الدقيقة', false],
  ['Accurate crosses', 'العرضيات الدقيقة', false],
  ['Accurate long balls', 'الكرات الطويلة الدقيقة', false],
  ['Saves', 'التصديات', false],
  ['Offsides', 'التسلّل', false],
  ['Fouls committed', 'الأخطاء', false],
  ['Tackles won', 'تدخلات ناجحة', false],
  ['Interceptions', 'الاعتراضات', false],
  ['Clearances', 'الإبعادات', false],
  ['Yellow cards', 'البطاقات الصفراء', false],
  ['Red cards', 'البطاقات الحمراء', false],
];

const EXPAND_VERBS = ['عزّز', 'أضاف', 'رفع', 'وسّع'];
const LEAD_VERBS = ['وضع', 'منح'];
const EQ_VERBS = ['أعاد', 'أدرك'];
const PULL_VERBS = ['قلّص', 'ذلّل'];

function formatArabicDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return '';
  const d = new Date(`${iso}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return String(iso);
  try {
    return new Intl.DateTimeFormat('ar-DZ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
  } catch {
    return String(iso);
  }
}

function minText(g) {
  if (!g) return '';
  if (Number.isFinite(g.base) && g.base > 0) return g.added ? `${g.base}+${g.added}` : String(g.base);
  const raw = String(g.time ?? '').replace(/['′’]/g, '').replace(/\s+/g, '');
  return /^\d{1,3}(?:\+\d{1,2})?$/.test(raw) ? raw : '';
}

function formBadges(arr) {
  if (!Array.isArray(arr) || !arr.length) return '';
  const items = arr.slice(-5).map(v => {
    const ch = String(v || '').trim().toUpperCase();
    if (ch === 'W') return '<span title="فوز" style="display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:5px;background:#14532d;color:#86efac;font-size:11px;font-weight:800">ف</span>';
    if (ch === 'L') return '<span title="خسارة" style="display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:5px;background:#7f1d1d;color:#fca5a5;font-size:11px;font-weight:800">خ</span>';
    if (ch === 'D') return '<span title="تعادل" style="display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:5px;background:#334155;color:#cbd5e1;font-size:11px;font-weight:800">ت</span>';
    return '';
  }).filter(Boolean);
  return items.length ? `<div style="display:inline-flex;gap:4px;margin-top:6px;direction:ltr">${items.join('')}</div>` : '';
}

function parseClockNum(raw) {
  const m = String(raw ?? '').match(/(\d{1,3})(?:\s*\+\s*(\d{1,2}))?/);
  if (!m) return null;
  const base = Number(m[1]), added = m[2] ? Number(m[2]) : 0;
  return { base, added, key: base + added / 100, label: added ? `${base}+${added}` : String(base) };
}

function bothStat(m, key) {
  const h = statValue(m, key, 'home');
  const a = statValue(m, key, 'away');
  if (h == null || a == null || !Number.isFinite(h) || !Number.isFinite(a)) return null;
  return { h, a };
}

function exactStat(m, exactKey) {
  const target = String(exactKey || '').trim().toLowerCase();
  const list = Array.isArray(m?.statistics) ? m.statistics : [];
  const row = list.find(s => s && (String(s.type_en || '').trim().toLowerCase() === target || String(s.type || '').trim().toLowerCase() === target));
  if (!row) return null;
  const parse = v => {
    const mm = String(v ?? '').trim().match(/^-?\d+(?:\.\d+)?/);
    return mm ? Number(mm[0]) : NaN;
  };
  const h = parse(row.home), a = parse(row.away);
  return Number.isFinite(h) && Number.isFinite(a) ? { h, a } : null;
}

function fmtPct(n) {
  if (!Number.isFinite(n)) return fmt(n);
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(1)));
}

function arShots(n) {
  const k = Math.round(Number(n));
  if (k === 1) return 'تسديدة واحدة';
  if (k === 2) return 'تسديدتين';
  if (k >= 3 && k <= 10) return `${fmt(n)} تسديدات`;
  return `${fmt(n)} تسديدة`;
}

function goalScoreStr(g) {
  if (Number.isFinite(g?.homeAfter) && Number.isFinite(g?.awayAfter)) return `${g.homeAfter} - ${g.awayAfter}`;
  const m = String(g?.score ?? '').match(/(\d{1,2})\s*[-:–]\s*(\d{1,2})/);
  return m ? `${m[1]} - ${m[2]}` : '';
}

function computeRunningScores(path) {
  let h = 0, a = 0;
  return path.map(g => {
    const parsed = String(g?.score ?? '').match(/(\d{1,2})\s*[-:–]\s*(\d{1,2})/);
    if (parsed) {
      h = Number(parsed[1]); a = Number(parsed[2]);
    } else if (g.credited === 'home') h++;
    else if (g.credited === 'away') a++;
    return { ...g, homeAfter: h, awayAfter: a, scoreLabel: `${h} - ${a}` };
  });
}

function renderScorerStrip(goals, side) {
  const list = goals.filter(g => (g.credited || (g.ownGoal ? '' : g.side)) === side && g.player);
  if (!list.length) return '';
  const byPlayer = new Map();
  for (const g of list) {
    const mt = minText(g);
    const suffix = g.ownGoal ? ' عكسي' : g.penalty ? ' ج' : '';
    const tag = mt ? `${mt}'${suffix}` : (g.ownGoal ? 'عكسي' : g.penalty ? 'ركلة جزاء' : '');
    if (!byPlayer.has(g.player)) byPlayer.set(g.player, []);
    if (tag) byPlayer.get(g.player).push(tag);
  }
  return `<div style="font-size:12.5px;color:#cbd5e1;line-height:1.75">${[...byPlayer].map(([name, mins]) =>
    `<div>⚽ ${esc(name)}${mins.length ? ` <span style="color:#94a3b8"><bdi dir="ltr">(${esc(mins.join(', '))})</bdi></span>` : ''}</div>`
  ).join('')}</div>`;
}

function richGoalSentence(a, g, index, totalGoals, strikeText, counters) {
  const team = a[g.credited];
  const opp = a[g.credited === 'home' ? 'away' : 'home'];
  const subject = g.player || team;
  const mt = minText(g);
  const at = mt ? ` في الدقيقة <bdi dir="ltr">${esc(mt)}</bdi>` : '';
  const sc = goalScoreStr(g);
  const scBadge = sc ? ` <span style="color:#94a3b8">(<bdi dir="ltr">${esc(sc)}</bdi>)</span>` : '';
  const route = g.penalty
    ? ' من ركلة جزاء'
    : [strikeText ? ` ${esc(strikeText)}` : '', g.assist && g.assist !== subject ? ` بعد تمريرة من <b>${esc(g.assist)}</b>` : ''].join('');

  if (g.ownGoal) {
    return g.player
      ? `وجاء هدف لصالح <b>${esc(team)}</b>${at} بالخطأ من <b>${esc(g.player)}</b> في مرماه${scBadge}.`
      : `وجاء هدف عكسي لصالح <b>${esc(team)}</b>${at}${scBadge}.`;
  }
  if (!g.player && index !== 0) {
    return `وسجّل <b>${esc(team)}</b> هدفًا${at}${scBadge}.`;
  }
  if (index === 0) {
    return `افتتح <b>${esc(subject)}</b> التسجيل${g.player ? ` لصالح <b>${esc(team)}</b>` : ''}${route}${at}${scBadge}.`;
  }
  const isLast = index === totalGoals - 1 && totalGoals >= 3;
  if (!g.after) {
    const v = EQ_VERBS[counters.eq++ % EQ_VERBS.length];
    return v === 'أدرك'
      ? `أدرك <b>${esc(subject)}</b> التعادل لصالح <b>${esc(team)}</b>${route}${at}${scBadge}.`
      : `أعاد <b>${esc(subject)}</b> <b>${esc(team)}</b> إلى التعادل${route}${at}${scBadge}.`;
  }
  if (!g.before) {
    const v = LEAD_VERBS[counters.lead++ % LEAD_VERBS.length];
    return v === 'منح'
      ? `منح <b>${esc(subject)}</b> التقدّم لـ<b>${esc(team)}</b>${route}${at}${scBadge}.`
      : `وضع <b>${esc(subject)}</b> <b>${esc(team)}</b> في المقدّمة${route}${at}${scBadge}.`;
  }
  const expanding = Math.sign(g.margin) === (g.credited === 'home' ? 1 : -1);
  if (expanding) {
    if (isLast) {
      return `واختتم <b>${esc(subject)}</b> أهداف <b>${esc(team)}</b>${route}${at}${scBadge}.`;
    }
    const v = EXPAND_VERBS[counters.exp++ % EXPAND_VERBS.length];
    if (v === 'أضاف') return `أضاف <b>${esc(subject)}</b> هدفًا جديدًا لـ<b>${esc(team)}</b>${route}${at}${scBadge}.`;
    if (v === 'رفع') return `رفع <b>${esc(subject)}</b> حصيلة <b>${esc(team)}</b>${route}${at}${scBadge}.`;
    return `${v} <b>${esc(subject)}</b> تقدّم <b>${esc(team)}</b>${route}${at}${scBadge}.`;
  }
  const v = PULL_VERBS[counters.pull++ % PULL_VERBS.length];
  if (isLast && Math.abs(g.margin) === 1) {
    return `${v} <b>${esc(subject)}</b> الفارق لـ<b>${esc(team)}</b>${route}${at} دون أن يدرك التعادل أمام <b>${esc(opp)}</b>${scBadge}.`;
  }
  return `${v} <b>${esc(subject)}</b> الفارق لصالح <b>${esc(team)}</b>${route}${at}${scBadge}.`;
}

function sectionTitle(icon, text) {
  return `<h3 style="display:flex;align-items:center;gap:8px;color:#fbbf24;font-size:17px;font-weight:800;margin:24px 0 12px;padding-bottom:8px;border-bottom:1px solid #1f334a"><span>${icon}</span><span>${esc(text)}</span></h3>`;
}

function renderGoalTable(a, path) {
  if (!path.length) return '';
  const rows = path.map(g => {
    const isHome = g.credited === 'home';
    const isAway = g.credited === 'away';
    const accent = isHome ? '#38bdf8' : isAway ? '#fbbf24' : '#94a3b8';
    const team = isHome ? a.home : isAway ? a.away : '—';
    const mt = minText(g);
    const badges = [
      g.penalty ? '<span style="background:#1e3a8a;color:#bfdbfe;font-size:11px;padding:1px 6px;border-radius:999px;margin-right:4px">ركلة جزاء</span>' : '',
      g.ownGoal ? '<span style="background:#7f1d1d;color:#fecaca;font-size:11px;padding:1px 6px;border-radius:999px;margin-right:4px">هدف عكسي</span>' : '',
    ].join('');
    const assist = g.assist && g.assist !== g.player && !g.ownGoal
      ? `<div style="font-size:12px;color:#94a3b8">صناعة: ${esc(g.assist)}</div>` : '';
    return `<div style="display:grid;grid-template-columns:56px 1fr auto;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid #18293d;border-right:3px solid ${accent};background:#0d1a2a">
      <div style="font-weight:800;color:${accent};font-size:13.5px;text-align:center"><bdi dir="ltr">${esc(mt ? `${mt}'` : '—')}</bdi></div>
      <div><div style="font-weight:700;color:#f1f5f9;font-size:14px">${esc(g.player || 'هدف')} ${badges}</div><div style="font-size:12px;color:${accent}">${esc(team)}</div>${assist}</div>
      <div style="font-weight:800;color:#f8fafc;background:#16283d;border:1px solid #263f5b;padding:4px 10px;border-radius:8px;font-size:13.5px"><bdi dir="ltr">${esc(goalScoreStr(g) || '•')}</bdi></div>
    </div>`;
  }).join('');
  return `<div style="border:1px solid #1f334a;border-radius:10px;overflow:hidden;margin-top:12px">${rows}</div>`;
}

function renderStatBars(m, home, away) {
  const passes = exactStat(m, 'Passes') || exactStat(m, 'Total passes');
  const rows = [];
  for (const [key, label, isPct] of STAT_ROWS) {
    const pair = exactStat(m, key) || bothStat(m, key);
    if (!pair) continue;
    const sum = pair.h + pair.a;
    const hw = sum > 0 ? Math.max(0, Math.min(100, (pair.h / sum) * 100)) : 50;
    const aw = sum > 0 ? 100 - hw : 50;
    let hDisp = (isPct ? fmtPct(pair.h) : fmt(pair.h)) + (isPct ? '%' : '');
    let aDisp = (isPct ? fmtPct(pair.a) : fmt(pair.a)) + (isPct ? '%' : '');
    if (key === 'Accurate passes' && passes && passes.h >= pair.h && passes.a >= pair.a && passes.h > 0 && passes.a > 0) {
      hDisp = `${fmt(pair.h)}/${fmt(passes.h)} (${Math.round((pair.h / passes.h) * 100)}%)`;
      aDisp = `${fmt(pair.a)}/${fmt(passes.a)} (${Math.round((pair.a / passes.a) * 100)}%)`;
    }
    rows.push(`<div style="margin-bottom:11px">
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;margin-bottom:4px">
        <span style="font-weight:800;color:#38bdf8;min-width:96px;white-space:nowrap;text-align:right"><bdi dir="ltr">${esc(hDisp)}</bdi></span>
        <span style="color:#cbd5e1;font-weight:600;text-align:center;padding:0 8px">${esc(label)}</span>
        <span style="font-weight:800;color:#fbbf24;min-width:96px;white-space:nowrap;text-align:left"><bdi dir="ltr">${esc(aDisp)}</bdi></span>
      </div>
      <div style="display:flex;height:7px;border-radius:999px;overflow:hidden;background:#162638;gap:2px">
        <div style="width:${hw.toFixed(1)}%;background:#38bdf8"></div>
        <div style="width:${aw.toFixed(1)}%;background:#fbbf24"></div>
      </div>
    </div>`);
  }
  if (!rows.length) return '';
  const legend = `<div style="display:flex;justify-content:space-between;font-size:12px;color:#94a3b8;margin-bottom:12px">
    <span><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:#38bdf8;margin-left:5px"></span>${esc(home)}</span>
    <span>${esc(away)}<span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:#fbbf24;margin-right:5px"></span></span>
  </div>`;
  return `${sectionTitle('📊', 'إحصائيات المباراة')}<div style="background:#0c1826;border:1px solid #1f334a;border-radius:12px;padding:14px 16px">${legend}${rows.join('')}</div>`;
}

function renderKpiStrip(m, home, away) {
  const poss = bothStat(m, 'Ball possession');
  const xg = bothStat(m, 'Expected goals (xG)');
  const shots = bothStat(m, 'Total shots');
  const onT = bothStat(m, 'Shots on target');
  const corners = bothStat(m, 'Corners');
  const passes = bothStat(m, 'Accurate passes');
  const picks = [];
  if (poss) picks.push(['الاستحواذ', `${fmtPct(poss.h)}%`, `${fmtPct(poss.a)}%`]);
  if (xg) picks.push(['الأهداف المتوقعة', fmt(xg.h), fmt(xg.a)]);
  if (shots) picks.push(['التسديدات', fmt(shots.h), fmt(shots.a)]);
  if (onT) picks.push(['على المرمى', fmt(onT.h), fmt(onT.a)]);
  if (picks.length < 4 && corners) picks.push(['الركنيات', fmt(corners.h), fmt(corners.a)]);
  if (picks.length < 4 && passes) picks.push(['تمريرات دقيقة', fmt(passes.h), fmt(passes.a)]);
  if (picks.length < 2) return '';
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;margin:16px 0" aria-label="أبرز أرقام ${esc(home)} و${esc(away)}">${picks.slice(0, 4).map(([label, h, a]) =>
    `<div style="background:#0d1a2a;border:1px solid #1f334a;border-radius:10px;padding:10px 12px;text-align:center">
      <div style="font-size:11.5px;color:#94a3b8;margin-bottom:4px">${esc(label)}</div>
      <div style="font-size:16px;font-weight:800"><span style="color:#38bdf8"><bdi dir="ltr">${esc(h)}</bdi></span> <span style="color:#475569;margin:0 4px">:</span> <span style="color:#fbbf24"><bdi dir="ltr">${esc(a)}</bdi></span></div>
    </div>`
  ).join('')}</div>`;
}

function renderDataReading(a, m, bench, previous, highlight) {
  const { home, away } = a;
  const notes = [];
  const poss = bothStat(m, 'Ball possession');
  const shots = bothStat(m, 'Total shots');
  const onT = bothStat(m, 'Shots on target');
  const corners = bothStat(m, 'Corners');
  const saves = bothStat(m, 'Saves');
  const xg = bothStat(m, 'Expected goals (xG)');

  if (poss) {
    const diff = Math.abs(poss.h - poss.a);
    if (diff >= 10) {
      const dom = poss.h > poss.a ? home : away;
      const hi = Math.max(poss.h, poss.a), lo = Math.min(poss.h, poss.a);
      notes.push(`فرض <b>${esc(dom)}</b> سيطرة واضحة على الكرة بنسبة استحواذ بلغت <b><bdi dir="ltr">${esc(fmtPct(hi))}%</bdi></b> مقابل <bdi dir="ltr">${esc(fmtPct(lo))}%</bdi>.`);
    } else if (diff >= 3) {
      const dom = poss.h > poss.a ? home : away;
      const hi = Math.max(poss.h, poss.a), lo = Math.min(poss.h, poss.a);
      notes.push(`مال الاستحواذ قليلاً لصالح <b>${esc(dom)}</b> (<bdi dir="ltr">${esc(fmtPct(hi))}%</bdi> مقابل <bdi dir="ltr">${esc(fmtPct(lo))}%</bdi>).`);
    } else {
      notes.push(`تقاسم الفريقان الاستحواذ بشكل متكافئ تقريبًا (<bdi dir="ltr">${esc(fmtPct(poss.h))}%</bdi> مقابل <bdi dir="ltr">${esc(fmtPct(poss.a))}%</bdi>).`);
    }
  }
  if (shots) {
    const hOn = onT ? ` (منها ${fmt(onT.h)} على المرمى)` : '';
    const aOn = onT ? ` (منها ${fmt(onT.a)} على المرمى)` : '';
    notes.push(`أطلق <b>${esc(home)}</b> <b>${esc(arShots(shots.h))}</b>${esc(hOn)}، مقابل <b>${esc(arShots(shots.a))}</b> لـ<b>${esc(away)}</b>${esc(aOn)}.`);
  }
  if (xg) {
    notes.push(`بلغ مؤشر الأهداف المتوقعة <bdi dir="ltr">xG</bdi> <b>${esc(fmt(xg.h))}</b> لـ<b>${esc(home)}</b> مقابل <b>${esc(fmt(xg.a))}</b> لـ<b>${esc(away)}</b>.`);
  }
  if (corners && Math.abs(corners.h - corners.a) >= 4) {
    const top = corners.h > corners.a ? home : away;
    notes.push(`حصل <b>${esc(top)}</b> على أفضلية واضحة في الركلات الركنية (<b><bdi dir="ltr">${esc(fmt(corners.h))} - ${esc(fmt(corners.a))}</bdi></b>).`);
  }
  if (saves && (saves.h >= 5 || saves.a >= 5)) {
    const busy = saves.h >= saves.a ? home : away;
    notes.push(`برز حارس مرمى <b>${esc(busy)}</b> بـ<b>${esc(fmt(Math.max(saves.h, saves.a)))}</b> تصديات خلال اللقاء.`);
  }
  if (bench) notes.push(esc(bench));
  if (highlight) notes.push(esc(highlight));
  if (previous) notes.push(esc(previous));
  if (!notes.length) return '';
  return `${sectionTitle('🔎', 'قراءة سريعة في الأرقام')}<ul style="margin:0;padding:0 18px 0 0;color:#cbd5e1;line-height:1.95;font-size:14.5px">${notes.slice(0, 6).map(n => `<li style="margin-bottom:6px">${n}</li>`).join('')}</ul>`;
}

function renderDisciplineAndSubs(a, m) {
  const { home, away } = a;
  const rawCards = Array.isArray(m.cards) ? m.cards : [];
  const yellows = { home: [], away: [] };
  for (const c of rawCards) {
    const kind = String(c?.card ?? c?.type ?? c?.card_type ?? '').toLowerCase();
    if (/red|حمر|طرد|ريد|second/.test(kind)) continue;
    const isH = Boolean(c?.home_fault || c?.home_player_id);
    const isA = Boolean(c?.away_fault || c?.away_player_id);
    const who = String(c?.home_fault || c?.away_fault || c?.player || '').trim();
    if (!who || (!isH && !isA)) continue;
    const clk = parseClockNum(c?.time);
    yellows[isH ? 'home' : 'away'].push({ who, clk });
  }
  const subs = { home: [], away: [] };
  for (const s of (a.context?.substitutions || [])) {
    if (!s?.side || !s.in || !s.out) continue;
    subs[s.side === 'home' ? 'home' : 'away'].push({ in: s.in, out: s.out, clk: parseClockNum(s.time), injury: Boolean(s.injury) });
  }
  for (const side of ['home', 'away']) {
    yellows[side].sort((x, y) => (x.clk?.key ?? 999) - (y.clk?.key ?? 999));
    subs[side].sort((x, y) => (x.clk?.key ?? 999) - (y.clk?.key ?? 999));
  }
  const hasYellows = yellows.home.length || yellows.away.length;
  const hasSubs = subs.home.length || subs.away.length;
  if (!hasYellows && !hasSubs) return '';

  const col = (side, name, color) => {
    const yHtml = yellows[side].length
      ? `<div style="margin-bottom:10px"><div style="font-size:12px;color:#94a3b8;font-weight:700;margin-bottom:4px">🟨 بطاقات صفراء (${yellows[side].length})</div>${yellows[side].map(y =>
          `<div style="font-size:13px;color:#e2e8f0;padding:2px 0">${y.clk ? `<span style="color:#fde047;font-weight:700"><bdi dir="ltr">${esc(y.clk.label)}'</bdi></span> ` : ''}${esc(y.who)}</div>`
        ).join('')}</div>` : '';
    const sHtml = subs[side].length
      ? `<div><div style="font-size:12px;color:#94a3b8;font-weight:700;margin-bottom:4px">🔄 التبديلات (${subs[side].length})</div>${subs[side].map(s =>
          `<div style="font-size:13px;color:#cbd5e1;padding:3px 0;border-bottom:1px dashed #1a2d42">${s.clk ? `<span style="color:${color};font-weight:700"><bdi dir="ltr">${esc(s.clk.label)}'</bdi></span> ` : ''}<span style="color:#4ade80">▲</span> <b style="color:#f1f5f9">${esc(s.in)}</b> <span style="color:#f87171">▼</span> ${esc(s.out)}${s.injury ? ' <small style="color:#fca5a5">(إصابة)</small>' : ''}</div>`
        ).join('')}</div>` : '';
    return `<div style="background:#0c1826;border:1px solid #1f334a;border-top:3px solid ${color};border-radius:10px;padding:12px 14px"><div style="font-weight:800;color:${color};font-size:14px;margin-bottom:8px">${esc(name)}</div>${yHtml || sHtml ? yHtml + sHtml : '<div style="font-size:12.5px;color:#64748b">لا توجد أحداث مسجّلة.</div>'}</div>`;
  };
  return `${sectionTitle('🔄', 'التبديلات والبطاقات')}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px">${col('home', home, '#38bdf8')}${col('away', away, '#fbbf24')}</div>`;
}

function renderLineups(a, m, pitchSvg) {
  const { home, away } = a;
  const hp = teamPlayers(m, 'home');
  const ap = teamPlayers(m, 'away');
  const hf = form(m, 'home');
  const af = form(m, 'away');
  if (hp.length < 7 && ap.length < 7) return '';

  const canPitch = hp.length === 11 && ap.length === 11 && /^\d(?:-\d){2,4}$/.test(hf) && /^\d(?:-\d){2,4}$/.test(af);
  const svgBlock = canPitch ? `<div style="max-width:560px;margin:0 auto 14px">${pitchSvg(m)}</div>` : '';

  const lu = m.lineups || {};
  const coachOf = side => {
    const raw = (lu[`${side}_team`] || lu[side] || {}).coaches;
    const c0 = Array.isArray(raw) ? raw[0] : null;
    return String(c0?.name || c0?.player || '').trim();
  };
  const listCol = (side, name, players, shape, color) => {
    const coach = coachOf(side);
    const items = players.map(p =>
      `<div style="display:flex;align-items:center;justify-content:space-between;padding:5px 0;border-bottom:1px solid #162638;font-size:13px">
        <div style="display:flex;align-items:center;gap:8px">
          <span style="display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:22px;border-radius:6px;background:#16283d;color:${color};font-weight:800;font-size:11.5px"><bdi dir="ltr">${esc(p.number ?? '•')}</bdi></span>
          <span style="color:#f1f5f9;font-weight:600">${esc(p.name)}</span>
        </div>
        ${p.position ? `<span style="font-size:11px;color:#94a3b8">${esc(p.position)}</span>` : ''}
      </div>`
    ).join('');
    return `<div style="background:#0c1826;border:1px solid #1f334a;border-top:3px solid ${color};border-radius:10px;padding:12px 14px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <span style="font-weight:800;color:${color};font-size:14px">${esc(name)}</span>
        ${shape ? `<span style="font-size:12px;font-weight:800;color:#e2e8f0;background:#16283d;padding:2px 8px;border-radius:6px"><bdi dir="ltr">${esc(shape)}</bdi></span>` : ''}
      </div>
      ${items || '<div style="font-size:12.5px;color:#64748b">التشكيل غير متاح.</div>'}
      ${coach ? `<div style="margin-top:8px;font-size:12px;color:#94a3b8">المدرب: <b style="color:#cbd5e1">${esc(coach)}</b></div>` : ''}
    </div>`;
  };
  return `${sectionTitle('📋', 'التشكيلة الأساسية')}${svgBlock}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px">${listCol('home', home, hp, hf, '#38bdf8')}${listCol('away', away, ap, af, '#fbbf24')}</div>`;
}

export function renderRichMatchReport({
  a, id, score, sourceLookup, path, story, hasShootout, shootout,
  reportClock, reportTime, reportStrike, reportRestart, reportBench, reportHighlight, reportPrevious,
  quickReadingLinks, pitchSvg, eventPeriod,
}) {
  const m = a.match;
  const { home, away } = a;
  const richPath = computeRunningScores(path);
  const total = Number(m.home_score ?? m.homeScore) + Number(m.away_score ?? m.awayScore);
  const league = cleanLabel(m.league_name ?? m.league);
  const leagueLogo = safeHttps(m.league_logo);
  const homeLogo = safeHttps(m.home_logo);
  const awayLogo = safeHttps(m.away_logo);
  const round = String(m.stage_name || m.round || m.stage || '').trim();
  const dateAr = formatArabicDate(m.date);
  const rawVenue = String(m.venue ?? m.stadium ?? '').trim();
  const venue = /^(?:ستاد|ملعب) دو 5 جويلليت 1962$/.test(rawVenue) ? 'ملعب الخامس من يوليو' : (rawVenue && !/^\d+$/.test(rawVenue) ? rawVenue : '');
  const referee = String(m.referee ?? '').trim();
  const attendance = m.attendance && /^\d{2,}$/.test(String(m.attendance).replace(/[,\s]/g, '')) ? Number(String(m.attendance).replace(/[,\s]/g, '')).toLocaleString('en-US') : '';

  const hf = form(m, 'home');
  const af = form(m, 'away');
  const stBadge = hasShootout ? 'بركلات الترجيح' : m.aet ? 'بعد وقت إضافي' : 'انتهت';

  const firstHalfLast = richPath.filter(g => eventPeriod(g) === 0).at(-1);
  const htScore = String(m.halftime || '').trim() || (richPath.length ? (firstHalfLast ? firstHalfLast.scoreLabel : '0 - 0') : '');

  const homeStrip = renderScorerStrip(richPath.length ? richPath : a.context.goals, 'home');
  const awayStrip = renderScorerStrip(richPath.length ? richPath : a.context.goals, 'away');

  const metaBits = [
    venue ? `🏟️ ${esc(venue)}` : '',
    referee ? `🏁 الحكم: ${esc(referee)}` : '',
    attendance ? `👥 الحضور: <bdi dir="ltr">${esc(attendance)}</bdi>` : '',
  ].filter(Boolean);

  const logoImg = (src, alt) => src
    ? `<img src="${esc(src)}" alt="${esc(alt)}" width="56" height="56" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none'" style="width:56px;height:56px;object-fit:contain;display:block;margin:0 auto 8px;filter:drop-shadow(0 2px 6px rgba(0,0,0,.45))">`
    : '';

  const headerCard = `<div style="background:linear-gradient(135deg,#07111d 0%,#10253c 50%,#0a192a 100%);border:1px solid #223850;border-radius:14px;padding:18px 16px;text-align:center">
    <div style="display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:8px;font-size:12.5px;color:#94a3b8;margin-bottom:14px">
      ${leagueLogo ? `<img src="${esc(leagueLogo)}" alt="" width="18" height="18" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'" style="width:18px;height:18px;object-fit:contain">` : ''}
      ${league ? `<span style="color:#e2e8f0;font-weight:700">${esc(league)}</span>` : ''}
      ${round ? `<span>· ${esc(round)}</span>` : ''}
      ${dateAr ? `<span>· ${esc(dateAr)}</span>` : ''}
      <span style="background:#14532d;color:#86efac;font-size:11px;font-weight:700;padding:2px 9px;border-radius:999px">${esc(stBadge)}</span>
    </div>
    <div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px">
      <div>
        ${logoImg(homeLogo, home)}
        <div style="font-size:16.5px;font-weight:800;color:#ffffff;line-height:1.35">${esc(home)}</div>
        ${hf ? `<div style="font-size:12px;color:#38bdf8;font-weight:700;margin-top:3px"><bdi dir="ltr">${esc(hf)}</bdi></div>` : ''}
        ${formBadges(m.home_form)}
      </div>
      <div style="padding:0 6px">
        <div style="font-size:36px;font-weight:900;color:#fbbf24;letter-spacing:2px;line-height:1.1"><bdi dir="ltr">${esc(score)}</bdi></div>
        ${htScore ? `<div style="font-size:11.5px;color:#94a3b8;margin-top:5px">الشوط الأول: <bdi dir="ltr">${esc(htScore)}</bdi></div>` : ''}
        ${hasShootout ? `<div style="font-size:12px;color:#7dd3fc;font-weight:700;margin-top:3px">ركلات الترجيح: <bdi dir="ltr">${esc(shootout[1])} - ${esc(shootout[2])}</bdi></div>` : ''}
      </div>
      <div>
        ${logoImg(awayLogo, away)}
        <div style="font-size:16.5px;font-weight:800;color:#ffffff;line-height:1.35">${esc(away)}</div>
        ${af ? `<div style="font-size:12px;color:#fbbf24;font-weight:700;margin-top:3px"><bdi dir="ltr">${esc(af)}</bdi></div>` : ''}
        ${formBadges(m.away_form)}
      </div>
    </div>
    ${homeStrip || awayStrip ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px;padding-top:12px;border-top:1px solid #1d3249;text-align:center"><div>${homeStrip}</div><div>${awayStrip}</div></div>` : ''}
    ${metaBits.length ? `<div style="margin-top:12px;padding-top:10px;border-top:1px solid #182b3f;font-size:12px;color:#94a3b8;display:flex;flex-wrap:wrap;justify-content:center;gap:12px">${metaBits.map(b => `<span>${b}</span>`).join('')}</div>` : ''}
  </div>`;

  // Narrative intro + half-by-half timeline
  const context = venue && league ? `أُقيمت المواجهة ضمن ${league} على ${venue}.` : league ? `أُقيمت المواجهة ضمن منافسات ${league}.` : '';
  const intro = story.text
    ? `<p class="ktn-report-copy" style="margin:16px 0 12px;line-height:2;font-size:15.5px;color:#f1f5f9">${esc(story.text)}${context ? ` ${esc(context)}` : ''}</p>`
    : context ? `<p class="ktn-report-copy" style="margin:16px 0 12px;line-height:2;font-size:15.5px;color:#f1f5f9">${esc(context)}</p>` : '';

  const counters = { eq: 0, lead: 0, exp: 0, pull: 0 };
  let timelineHtml = '';
  if (richPath.length) {
    const groups = new Map([0, 1, 2].map(half => [half, richPath.filter(g => eventPeriod(g) === half)]).filter(([, items]) => items.length));
    const headings = ['قبل الاستراحة', 'بعد الاستراحة', 'في الوقت الإضافي'];
    const halfTime = groups.get(0)?.at(-1);
    const parts = [...groups].map(([period, items]) => {
      const clauses = [];
      for (let i = 0; i < items.length; i++) {
        const g = items[i], next = items[i + 1];
        const twins = Boolean(g.player && next?.player === g.player && g.credited === next.credited && !g.ownGoal && !next.ownGoal && g.after && next.after && g.base === 90 && g.added && next.base === 90 && next.added && g.after !== (g.credited === 'home' ? 1 : -1));
        if (twins) {
          const detail = x => x.penalty ? 'من ركلة جزاء' : x.assist && x.assist !== x.player ? `بصناعة ${esc(x.assist)}` : '';
          const first = detail(g), second = detail(next);
          clauses.push(`سجّل <b>${esc(g.player)}</b> هدفَي <b>${esc(a[g.credited])}</b> في الوقت بدل الضائع من الشوط الثاني${first && second && first !== second ? `، الأول ${first} والثاني ${second}` : first && second ? `، كلاهما ${first}` : first ? `، وكان الأول ${first}` : second ? `، وكان الثاني ${second}` : ''}.`);
          i++;
          continue;
        }
        const idx = richPath.indexOf(g);
        clauses.push(richGoalSentence(a, g, idx, richPath.length, reportStrike(a, g), counters));
      }
      const close = period === 0 && groups.has(1) && halfTime
        ? (!halfTime.after ? ' ودخل الفريقان الاستراحة على التعادل.' : ` وأنهى <b>${esc(a[halfTime.after > 0 ? 'home' : 'away'])}</b> الشوط الأول متقدّمًا (<bdi dir="ltr">${esc(halfTime.scoreLabel)}</bdi>).`)
        : '';
      const restart = period === 1 ? reportRestart(a, richPath) : '';
      return `<h4 style="font-size:15px;color:#7dd3fc;margin:14px 0 6px;font-weight:800">${headings[period]}</h4>${restart ? `<p class="ktn-report-copy" style="margin:0 0 8px;line-height:1.95;color:#cbd5e1">${esc(restart)}</p>` : ''}<p class="ktn-report-copy" style="margin:0 0 12px;line-height:2;color:#e2e8f0">${clauses.join(' ')}${close}</p>`;
    }).join('');
    timelineHtml = `${sectionTitle('⚽', 'مجريات المباراة والأهداف')}${parts}${renderGoalTable(a, richPath)}`;
  } else if (total > 0) {
    const rawGoals = a.context.goals || [];
    if (rawGoals.length) {
      const bySide = { home: [], away: [] };
      for (const g of rawGoals) if (g.player && (g.side === 'home' || g.side === 'away')) bySide[g.side].push(`${g.player}${minText(g) ? ` (${minText(g)}')` : ''}`);
      const segs = [bySide.home.length ? `<b>${esc(home)}:</b> ${esc(bySide.home.join('، '))}` : '', bySide.away.length ? `<b>${esc(away)}:</b> ${esc(bySide.away.join('، '))}` : ''].filter(Boolean);
      if (segs.length) timelineHtml = `<p style="margin:10px 0"><strong>الأهداف:</strong> ${segs.join('؛ ')}.</p>`;
    } else {
      timelineHtml = '<p style="margin:10px 0;color:#94a3b8">أسماء مسجّلي الأهداف غير متاحة في السجل.</p>';
    }
  }

  // Key incidents (shootout, red cards, VAR, missed penalties)
  const moments = a.context.redCards.map(x => {
    if (!x.player) return { kind: 'red', text: 'بطاقة حمراء مسجّلة من دون اسم' };
    const t = reportClock(x.time), first = richPath[0];
    const before = first && t && (t.base < first.base || (t.base === first.base && t.added < first.added));
    const team = x.side === 'home' ? home : x.side === 'away' ? away : '';
    const mt = t ? ` في الدقيقة ${t.added ? `${t.base}+${t.added}` : t.base}` : '';
    return { kind: 'red', text: `طُرد ${x.player}${team ? ` من ${team}` : ''}${before ? ' قبل افتتاح التسجيل' : ''}${mt}` };
  });
  for (const v of normalizedVarEvents(m)) {
    const detail = `${v.kind} ${v.info} ${v.assistText} ${v.explicitLabel}`;
    const who = v.player ? ` — ${v.player}` : '';
    const t = reportClock(v.time);
    const when = t ? ` ${reportTime(t) || (t.base <= 45 ? 'في الشوط الأول' : 'في الشوط الثاني')} (${t.added ? `${t.base}+${t.added}` : t.base}')` : '';
    if (/missed|ضائع|ضايع|أهدر/i.test(detail)) { moments.push({ kind: 'pen', text: `ركلة جزاء ضائعة${who}${when}` }); continue; }
    if (/off.?side|تسلل/i.test(detail)) { moments.push({ kind: 'var', text: `قرار تسلّل بعد مراجعة تقنية الفيديو${who}${when}` }); continue; }
    if (/cancel|disallow|ملغ|إلغاء/i.test(detail)) {
      const subject = /هدف|goal/i.test(detail) ? 'هدف' : /جزاء|penalt/i.test(detail) ? 'قرار ركلة جزاء' : '';
      if (subject) { moments.push({ kind: 'var', text: `إلغاء ${subject} بعد مراجعة تقنية الفيديو${who}${when}` }); continue; }
    }
    if (/red|حمر|طرد/i.test(detail)) { moments.push({ kind: 'red', text: `بطاقة حمراء بعد مراجعة تقنية الفيديو${who}${when}` }); continue; }
    moments.push({ kind: 'var', text: `مراجعة تقنية الفيديو${/جزاء|penalt/i.test(detail) ? ' لركلة جزاء' : ''}${who}${when}` });
  }
  if (hasShootout) {
    moments.unshift({ kind: 'so', text: `حسم ${Number(shootout[1]) > Number(shootout[2]) ? home : away} المواجهة بركلات الترجيح (${shootout[1]} - ${shootout[2]})` });
  }
  const seenM = new Set();
  const uniqueMoments = moments.filter(x => !seenM.has(x.text) && seenM.add(x.text));
  const incidentsHtml = uniqueMoments.length
    ? `${sectionTitle('⚡', 'أبرز الأحداث')}${uniqueMoments.map(x => {
        const border = x.kind === 'red' ? '#ef4444' : x.kind === 'so' ? '#22c55e' : '#38bdf8';
        const icon = x.kind === 'red' ? '🟥' : x.kind === 'so' ? '🏆' : x.kind === 'pen' ? '❌' : '📺';
        return `<div style="background:#0d1a2a;border-right:3px solid ${border};border-radius:8px;padding:10px 14px;margin-bottom:8px;color:#e2e8f0;font-size:14px">${icon} ${esc(x.text)}.</div>`;
      }).join('')}`
    : '';

  const bench = reportBench(a, richPath, total === 0 && !hasShootout && Boolean(story.text));
  const previous = !hasShootout && Boolean(story.text) ? reportPrevious(a) : '';
  const highlight = reportHighlight(a, richPath);

  const kpiHtml = renderKpiStrip(m, home, away);
  const statsHtml = renderStatBars(m, home, away);
  const readingHtml = renderDataReading(a, m, bench, previous, highlight);
  const discHtml = renderDisciplineAndSubs(a, m);
  const lineupsHtml = renderLineups(a, m, pitchSvg);

  const rawSrc = String(m.source || '').trim();
  const provider = /fotmob/i.test(rawSrc) ? 'FotMob' : /^espn$/i.test(rawSrc) ? 'ESPN' : (rawSrc || 'مزود غير محدد');
  const rawLink = /^\d{1,12}$/.test(id) ? ` · <a href="https://api.korova.dpdns.org/?type=details&amp;matchId=${id}" rel="noopener" style="color:#7dd3fc">السجل الخام</a>` : '';
  const ctaHtml = `<div style="text-align:center;margin:22px 0 14px"><a href="https://korovasa.blogspot.com/p/matches.html?m=${esc(encodeURIComponent(id))}" style="display:inline-flex;align-items:center;gap:8px;background:#38bdf8;color:#07111d;font-weight:800;font-size:14.5px;padding:10px 22px;border-radius:999px;text-decoration:none">⚽ بطاقة المباراة الكاملة — التشكيلات والأحداث والترتيب ↗</a></div>`;
  const footerHtml = `<div style="border-top:1px solid #1f334a;padding-top:12px;margin-top:16px;font-size:12.5px;color:#94a3b8;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px">
    <span>✍️ فريق تحرير <b>كوروفا سبور</b></span>
    <span>مصدر بيانات المباراة: <b>${esc(provider)}</b> عبر KOROVA Worker${rawLink}</span>
  </div>${quickReadingLinks(sourceLookup)}`;

  return `<div style="background:#09121d;color:#e2e8f0;padding:18px;border-radius:14px;line-height:1.85;border:1px solid #1a2d42" dir="rtl">${headerCard}${intro}${kpiHtml}${timelineHtml}${incidentsHtml}${statsHtml}${readingHtml}${discHtml}${lineupsHtml}${ctaHtml}${footerHtml}</div>`;
}
