import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { beyondFootballConfig, validateBeyondFootballArticle } from './beyond-football-guard.mjs';
import { createFotmobSource } from './korova-fotmob.mjs';

export const WORKER_DETAILS = 'https://korovasa.hakimziour762.workers.dev/?type=details&matchId=';
const CORE_STATS = [
  'Ball possession',
  'Expected goals (xG)',
  'Total shots',
  'Shots on target',
  'Touches in opposition box',
  'Big chances'
];
const LABELS = {
  possession: 'الاستحواذ',
  xg: 'الأهداف المتوقعة',
  shots: 'التسديدات',
  onTarget: 'التسديدات على المرمى',
  touches: 'اللمسات داخل منطقة الخصم',
  bigChances: 'الفرص المحققة',
  bigMissed: 'الفرص المحققة الضائعة',
  corners: 'الركنيات'
};

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const firstNumber = value => {
  const match = String(value ?? '').replace(/,/g, '.').match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
};
const fmt = value => Number.isInteger(Number(value)) ? String(Number(value)) : Number(value).toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
const plain = value => String(value ?? '').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const minuteValue = value => {
  const parts = String(value ?? '').match(/\d+/g);
  return parts?.length ? parts.reduce((sum, part) => sum + Number(part), 0) : null;
};
const minuteSortKey = value => {
  const match = String(value ?? '').trim().match(/(\d+)(?:\s*\+\s*(\d+))?/);
  return match ? Number(match[1]) + (Number(match[2] || 0) / 100) : null;
};
const minuteLabel = value => String(value ?? '').replace(/['′’\s]+/g, '');
const sideOther = side => side === 'home' ? 'away' : 'home';
function isRedCard(card) {
  const raw = String(card?.card ?? card?.type ?? card?.card_type ?? card?.info ?? '').toLowerCase();
  return /red|حمر|حمراء|طرد|ريد\s*كارد|second.?yellow|yellowred|إنذار ثان/i.test(raw);
}

function rawStat(match, englishName) {
  return (match.statistics || []).find(stat => stat.type_en === englishName || stat.type === englishName);
}
function pair(match, englishName) {
  const stat = rawStat(match, englishName);
  if (!stat) return null;
  const home = firstNumber(stat.home);
  const away = firstNumber(stat.away);
  if (home === null || away === null) return null;
  return { home, away, homeRaw: String(stat.home ?? ''), awayRaw: String(stat.away ?? ''), englishName };
}
function normalizeSubstitutions(match) {
  const output = [];
  const seen = new Set();
  const pushSub = (minute, playerIn, playerOut, team) => {
    const min = minuteLabel(minute);
    const inName = String(playerIn ?? '').trim();
    const outName = String(playerOut ?? '').trim();
    const teamName = String(team ?? '').trim();
    if (!min || !inName || !outName || !teamName) return;
    const key = `${min}|${teamName}|${inName}|${outName}`;
    if (seen.has(key)) return;
    seen.add(key);
    output.push({ minute: min, playerIn: inName, playerOut: outName, team: teamName });
  };
  for (const event of match.substitutes || []) {
    if (!event) continue;
    let nestedFound = false;
    for (const [key, team] of [['home_scorer', match.home], ['away_scorer', match.away]]) {
      const value = event?.[key];
      if (value && typeof value === 'object' && value.in && value.out) {
        pushSub(event.time ?? event.minute, value.in, value.out, team);
        nestedFound = true;
      }
    }
    if (!nestedFound && (event.player_in || event.in) && (event.player_out || event.out)) {
      const team = event.team || (event.side === 'home' || event.isHome === true ? match.home : event.side === 'away' || event.isHome === false ? match.away : '');
      pushSub(event.time ?? event.minute, event.player_in ?? event.in, event.player_out ?? event.out, team);
    }
  }
  for (const event of match.substitutions || []) {
    if (!event) continue;
    const nested = event.home_scorer || event.away_scorer;
    const team = event.team || (event.home_scorer ? match.home : event.away_scorer ? match.away : event.side === 'home' || event.isHome === true ? match.home : event.side === 'away' || event.isHome === false ? match.away : '');
    const inName = event.player_in ?? event.in ?? (typeof nested === 'object' ? nested?.in : '');
    const outName = event.player_out ?? event.out ?? (typeof nested === 'object' ? nested?.out : '');
    pushSub(event.time ?? event.minute, inName, outName, team);
  }
  return output;
}
function goalView(match, goal, index) {
  const side = goal.home_scorer ? 'home' : 'away';
  return {
    index,
    side,
    minute: String(goal.time),
    minuteNumber: minuteValue(goal.time),
    sortKey: minuteSortKey(goal.time),
    scorer: String(goal.home_scorer || goal.away_scorer || ''),
    assist: String(goal.home_assist || goal.away_assist || ''),
    ownGoal: Boolean(goal.own_goal),
    penalty: Boolean(goal.penalty || goal.is_penalty),
    score: String(goal.score || '')
  };
}
function benchContributions(match, substitutions, goals) {
  const contributions = [];
  for (const goal of goals) {
    if (goal.ownGoal || goal.minuteNumber === null || goal.sortKey === null) continue;
    for (const [role, player] of [['score', goal.scorer], ['assist', goal.assist]]) {
      if (!player) continue;
      const sub = substitutions.find(item => item.playerIn === player && item.team === (goal.side === 'home' ? match.home : match.away) && minuteSortKey(item.minute) !== null && minuteSortKey(item.minute) <= goal.sortKey);
      if (!sub) continue;
      contributions.push({
        player,
        role,
        team: sub.team,
        side: goal.side,
        entry: sub.minute,
        eventMinute: goal.minute,
        delta: Math.max(0, goal.minuteNumber - (minuteValue(sub.minute) ?? goal.minuteNumber)),
        goalIndex: goal.index
      });
    }
  }
  return contributions;
}
function arabicBenchCount(count) {
  if (count === 1) return 'بديل واحد';
  if (count === 2) return 'بديلان';
  if (count === 3) return 'ثلاثة بدلاء';
  if (count === 4) return 'أربعة بدلاء';
  return 'البدلاء';
}
function contributionCountPhrase(count) {
  if (count === 1) return 'مساهمة تهديفية واحدة للبدلاء';
  if (count === 2) return 'مساهمتين تهديفيتين للبدلاء';
  if (count >= 3 && count <= 10) return `${count} مساهمات تهديفية للبدلاء`;
  return `${count} مساهمة تهديفية للبدلاء`;
}
function impactPhrase(item) {
  return `${item.player} دخل ${minuteLabel(item.entry)} و${item.role === 'score' ? 'سجل' : 'صنع'} ${minuteLabel(item.eventMinute)}`;
}
function durationPhrase(minutes) {
  if (minutes <= 0) return 'في نفس دقيقة دخوله';
  if (minutes === 1) return 'بعد دقيقة واحدة من دخوله';
  if (minutes === 2) return 'بعد دقيقتين من دخوله';
  if (minutes >= 3 && minutes <= 10) return `بعد ${minutes} دقائق من دخوله`;
  return `بعد ${minutes} دقيقة من دخوله`;
}
function goalsAfterPhrase(count) {
  if (count === 0) return 'لم تُسجل بعد هذه البطاقة أي أهداف في السجل.';
  if (count === 1) return 'جاء بعد هذه البطاقة هدف واحد في السجل.';
  if (count === 2) return 'جاء بعد هذه البطاقة هدفان في السجل.';
  if (count >= 3 && count <= 10) return `جاءت بعد هذه البطاقة ${count} أهداف في السجل.`;
  return `جاء بعد هذه البطاقة ${count} هدفًا في السجل.`;
}
function arabicDate(value) {
  const date = new Date(String(value).length === 10 ? `${value}T12:00:00Z` : value);
  if (!Number.isFinite(date.getTime())) return String(value || '');
  return new Intl.DateTimeFormat('ar-DZ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
}
function sideName(match, side) {
  return side === 'home' ? match.home : match.away;
}
function sideScore(match, side) {
  return Number(side === 'home' ? match.home_score : match.away_score);
}
function valueFor(data, side) {
  return data ? data[side] : null;
}
function percentageWidths(data) {
  const total = Number(data.home) + Number(data.away);
  if (!total) return { home: 50, away: 50 };
  const home = data.home / total * 100;
  return { home, away: 100 - home };
}

export function analyzeMatch(inputMatch) {
  const match = inputMatch?.match || inputMatch;
  if (!match || !match.home || !match.away || match.home === match.away) {
    return { eligible: false, code: 'MATCH_TEAMS_REQUIRED', missing: ['home', 'away'] };
  }
  const finished = match.status === 'finished' || match.status_ar === 'انتهت' || match.status_text === 'FT';
  if (!finished) return { eligible: false, code: 'MATCH_NOT_FINISHED', missing: ['finished status'] };
  if (!Number.isFinite(Number(match.home_score)) || !Number.isFinite(Number(match.away_score))) {
    return { eligible: false, code: 'MATCH_SCORE_REQUIRED', missing: ['home_score', 'away_score'] };
  }
  const missing = CORE_STATS.filter(name => !pair(match, name));
  if (missing.length) return { eligible: false, code: 'INSUFFICIENT_MATCH_DATA', missing };

  const stats = {
    possession: pair(match, 'Ball possession'),
    xg: pair(match, 'Expected goals (xG)'),
    shots: pair(match, 'Total shots'),
    onTarget: pair(match, 'Shots on target'),
    touches: pair(match, 'Touches in opposition box'),
    bigChances: pair(match, 'Big chances'),
    bigMissed: pair(match, 'Big chances missed'),
    inside: pair(match, 'Shots inside box'),
    outside: pair(match, 'Shots outside box'),
    corners: pair(match, 'Corners'),
    passes: pair(match, 'Accurate passes'),
    xgot: pair(match, 'xG on target (xGOT)')
  };
  const substitutions = normalizeSubstitutions(match);
  const goals = (match.goalscorers || []).map((goal, index) => goalView(match, goal, index)).sort((a, b) => (a.sortKey ?? 999) - (b.sortKey ?? 999));
  const contributions = benchContributions(match, substitutions, goals);
  const reds = (match.cards || []).filter(isRedCard).map(card => {
    const isHome = Boolean(card.home_fault || card.home_player_id || card.isHome === true || (card.team && card.team === match.home));
    return {
      minute: String(card.time ?? card.minute ?? ''),
      minuteNumber: minuteValue(card.time ?? card.minute),
      sortKey: minuteSortKey(card.time ?? card.minute),
      side: isHome ? 'home' : 'away',
      player: String(card.home_fault || card.away_fault || card.player || card.name || '').trim()
    };
  }).sort((a, b) => (a.sortKey ?? 999) - (b.sortKey ?? 999));
  const winnerSide = Number(match.home_score) === Number(match.away_score) ? 'draw' : Number(match.home_score) > Number(match.away_score) ? 'home' : 'away';
  let angle = 'balance';
  let focalSide = winnerSide === 'draw' ? (stats.xg.home >= stats.xg.away ? 'home' : 'away') : winnerSide;

  if (contributions.length >= 2 && new Set(contributions.map(item => item.player)).size >= 2) {
    angle = 'bench';
    focalSide = contributions[0].side;
  } else if (winnerSide !== 'draw') {
    const loser = sideOther(winnerSide);
    if (valueFor(stats.xg, winnerSide) + 0.75 <= valueFor(stats.xg, loser)) {
      angle = 'efficiency';
      focalSide = winnerSide;
    }
  }
  if (angle === 'balance') {
    const candidates = winnerSide === 'draw' ? ['home', 'away'] : [sideOther(winnerSide)];
    const wasted = candidates.filter(side => {
      const other = sideOther(side);
      const xgEdge = valueFor(stats.xg, side) - valueFor(stats.xg, other) >= 0.6;
      const missed = stats.bigMissed ? valueFor(stats.bigMissed, side) >= 4 : false;
      return xgEdge || missed;
    });
    if (wasted.length) {
      angle = 'wasted';
      focalSide = wasted.sort((a, b) => valueFor(stats.xg, b) - valueFor(stats.xg, a))[0];
    }
  }
  if (angle === 'balance' && winnerSide !== 'draw') {
    const other = sideOther(winnerSide);
    if (valueFor(stats.possession, winnerSide) <= 50 && valueFor(stats.touches, winnerSide) >= valueFor(stats.touches, other) * 1.5) {
      angle = 'territory';
      focalSide = winnerSide;
    }
  }
  const totalShots = stats.shots.home + stats.shots.away;
  const totalXg = stats.xg.home + stats.xg.away;
  const totalBigChances = stats.bigChances.home + stats.bigChances.away;
  if (angle === 'balance' && totalBigChances === 0 && totalShots >= 15) angle = 'low_quality';

  return {
    eligible: true,
    match,
    stats,
    substitutions,
    goals,
    contributions,
    reds,
    winnerSide,
    focalSide,
    angle,
    totalShots,
    totalXg,
    totalBigChances,
    modules: ['quality', 'territory', ...(contributions.length ? ['bench'] : []), ...(reds.length ? ['discipline'] : [])]
  };
}

function narrative(analysis) {
  const { match: m, stats: s, angle, contributions, winnerSide, focalSide, totalShots, totalXg, totalBigChances } = analysis;
  const score = `${m.home_score}-${m.away_score}`;
  const focal = sideName(m, focalSide);
  const other = sideName(m, sideOther(focalSide));
  const impactText = contributions.map(impactPhrase).join('، ');
  let title;
  let question;
  let lead;
  let quick;
  let railNumber;
  let railText;
  let conclusion;

  if (angle === 'bench') {
    const uniqueBenchPlayers = new Set(contributions.map(c => `${c.side}|${c.player}`)).size;
    title = `${m.home} × ${m.away}: ${totalBigChances === 0 ? 'مباراة بلا فرص محققة، ' : ''}كيف صنع ${arabicBenchCount(uniqueBenchPlayers)} الفارق؟`;
    question = `كيف أثرت مساهمات البدلاء الموثقة في نتيجة مباراة ${m.home} و${m.away}؟`;
    lead = `النتيجة ${score} لا تروي وحدها شكل المباراة: ${totalShots} تسديدة، ${totalBigChances} فرص محققة، و${fmt(totalXg)} أهداف متوقعة للفريقين. وفي وسط هذه الأرقام ظهر أثر مباشر للبدلاء في المساهمات الحاسمة.`;
    quick = `${impactText}. هذه ليست ملاحظة عن «الطاقة» أو الانطباع؛ هي مساهمات تسجيل وصناعة مثبتة في سجل المباراة، مع فارق زمني واضح بين الدخول والتأثير.`;
    railNumber = String(contributions.length);
    railText = 'مساهمات تهديفية من لاعبين دخلوا خلال المباراة، موثقة بالدقائق والأسماء.';
    conclusion = `المباراة لا تُقرأ فقط من التشكيل الأساسي. سجلت البيانات ${contributionCountPhrase(contributions.length)}، لذلك كانت الدكة جزءًا مباشرًا من النتيجة، بينما تضع أرقام جودة الفرص والحضور الهجومي هذا الأثر في سياقه الكامل.`;
  } else if (angle === 'efficiency') {
    const loser = sideOther(winnerSide);
    title = `${m.home} × ${m.away}: كيف حسم ${focal} المباراة رغم تفوق ${sideName(m, loser)} في الأهداف المتوقعة؟`;
    question = `كيف تختلف ترجمة الفرص عن حجمها في مباراة ${m.home} و${m.away}؟`;
    lead = `${focal} أنهى المباراة بـ${sideScore(m, focalSide)} أهداف من ${fmt(valueFor(s.xg, focalSide))} xG، بينما سجل ${sideName(m, loser)} ${sideScore(m, loser)} من ${fmt(valueFor(s.xg, loser))} xG. الفارق بين جودة الفرص وترجمتها هو مركز هذه القراءة.`;
    quick = `الأرقام لا تقول إن الفائز تفوق في كل شيء. ${sideName(m, loser)} تقدم في الأهداف المتوقعة، لكن ${focal} حوّل فرصه إلى أهداف أكثر. نفصل هنا بين الإنتاج الهجومي والفعالية أمام المرمى.`;
    railNumber = fmt(valueFor(s.xg, focalSide));
    railText = `xG للفائز ${focal}، مقابل ${fmt(valueFor(s.xg, loser))} للطرف الآخر؛ النتيجة والفعالية لا تساويان دائمًا حجم الفرص.`;
    conclusion = `هذه النتيجة لا تلغي ما صنعه ${sideName(m, loser)}، ولا تعني أن تكرار المباراة يضمن السيناريو نفسه. ما تثبته الأرقام هو أن ${focal} ترجم فرصًا أقل تقييمًا إلى أهداف أكثر في هذا اللقاء تحديدًا.`;
  } else if (angle === 'wasted') {
    title = `${m.home} × ${m.away}: ${fmt(valueFor(s.xg, focalSide))} xG و${fmt(valueFor(s.shots, focalSide))} تسديدة لـ${sideName(m, focalSide)}… لماذا انتهت ${score}؟`;
    question = `لماذا لم تتحول أفضلية ${focal} في صناعة المحاولات إلى فوز؟`;
    lead = `${focal} سدد ${fmt(valueFor(s.shots, focalSide))} مرة وبلغ ${fmt(valueFor(s.xg, focalSide))} xG، لكن ذلك لم يمنحه الفوز. المباراة تفتح سؤالًا أدق من الاستحواذ: ماذا حدث بين صناعة الفرصة وتسجيلها؟`;
    quick = `${focal} تفوق في حجم المحاولات، بينما كانت النتيجة ${score}. نقرأ التسديدات على المرمى والفرص المحققة والضائعة، من دون تحويل xG إلى حكم على ما «كان يجب» أن يحدث.`;
    railNumber = fmt(valueFor(s.xg, focalSide));
    railText = `xG لـ${focal} من ${fmt(valueFor(s.shots, focalSide))} تسديدة؛ حجم جيد لم يتحول إلى النتيجة المأمولة.`;
    conclusion = `الفريق الذي يصنع أكثر لا يضمن الفوز في مباراة واحدة. قصة ${focal} هي الفجوة بين بناء المحاولات وإنهائها، لا دليلًا على أن الأرقام المتوقعة تلغي النتيجة الفعلية.`;
  } else if (angle === 'territory') {
    title = `${m.home} × ${m.away}: كيف تفوق ${focal} من دون أفضلية الاستحواذ؟`;
    question = `ما الفرق بين امتلاك الكرة والوصول إلى المناطق الأخطر في مباراة ${m.home} و${m.away}؟`;
    lead = `${other} استحوذ بنسبة ${fmt(valueFor(s.possession, sideOther(focalSide)))}%، لكن ${focal} سجل ${fmt(valueFor(s.touches, focalSide))} لمسة داخل منطقة الخصم مقابل ${fmt(valueFor(s.touches, sideOther(focalSide)))}. هنا ظهر الفارق بين الكرة والعمق.`;
    quick = `نسبة الاستحواذ وحدها لا تصف الخريطة الهجومية. المقارنة بين التمرير واللمسات داخل المنطقة والتسديدات على المرمى توضح أي فريق نقل الكرة إلى مواقع أقرب للهدف.`;
    railNumber = fmt(valueFor(s.touches, focalSide));
    railText = `لمسة داخل منطقة الخصم لـ${focal}، مقابل ${fmt(valueFor(s.touches, sideOther(focalSide)))} لـ${other}.`;
    conclusion = `الفوز من دون أفضلية استحواذ ليس مفارقة بحد ذاته. الأهم هو ما فعله ${focal} عندما امتلك الكرة، وكيف تفوق في الحضور داخل المنطقة مقارنة بمنافسه.`;
  } else if (angle === 'low_quality') {
    title = `${m.home} × ${m.away}: ${totalShots} تسديدة وصفر فرص محققة… أين كان الفارق؟`;
    question = `كيف انتهت مباراة ${m.home} و${m.away} من دون فرص محققة رغم كثرة التسديدات؟`;
    lead = `${totalShots} تسديدة لم تنتج أي فرصة محققة وفق تصنيف البيانات، وبلغ مجموع الأهداف المتوقعة ${fmt(totalXg)}. العدد الكبير للمحاولات يخفي هنا سؤالًا عن جودتها ومواقعها.`;
    quick = `لا تكفي قراءة مجموع التسديدات. نقارن xG والتسديدات داخل المنطقة وخارجها وعلى المرمى لنفهم لماذا كان حجم المحاولات أكبر من وضوح الفرص.`;
    railNumber = '0';
    railText = `فرصة محققة في المباراة رغم ${totalShots} تسديدة و${fmt(totalXg)} xG للفريقين.`;
    conclusion = 'هذه مباراة تُقرأ بجودة المحاولة قبل عددها. التسديد المتكرر لا يعني بالضرورة فرصًا واضحة، والأهداف المتوقعة تساعد على رؤية الفرق من دون إلغاء النتيجة.';
  } else {
    title = `${m.home} × ${m.away}: ماذا تكشف الأرقام عن نتيجة ${score}؟`;
    question = `ما الذي تفسره إحصائيات مباراة ${m.home} و${m.away}، وما الذي لا يجوز استنتاجه منها؟`;
    lead = `خلف نتيجة ${score} توجد ${totalShots} تسديدة و${fmt(totalXg)} أهداف متوقعة. نقرأ العلاقة بين الاستحواذ والوصول إلى المنطقة وجودة المحاولات، بدل الاكتفاء بترتيب الفريقين في رقم واحد.`;
    quick = 'نبدأ من جودة الفرص، ثم ننتقل إلى مكان اللعب، ونستخدم الأحداث والتبديلات فقط عندما تضيف دليلًا مباشرًا على النتيجة.';
    railNumber = fmt(totalXg);
    railText = `مجموع الأهداف المتوقعة للفريقين من ${totalShots} تسديدة.`;
    conclusion = 'النتيجة هي الحقيقة الأولى، والأرقام تشرح ملامحها ولا تعيد كتابتها. الاستحواذ والتسديد وxG يصبحون مفيدين عندما تُقرأ معًا، لا كأحكام منفصلة.';
  }
  return { title, question, lead, quick, railNumber, railText, conclusion, score };
}

function finding(value, label, blue = false) {
  return `<div class="finding${blue ? ' blue' : ''}"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`;
}
function duel(m, label, data, suffix = '') {
  const widths = percentageWidths(data);
  return `<div class="duel"><div class="duel-labels"><span class="home">${esc(m.home)} <b>${esc(fmt(data.home))}${esc(suffix)}</b></span><span class="metric">${esc(label)}</span><span class="away"><b>${esc(fmt(data.away))}${esc(suffix)}</b> ${esc(m.away)}</span></div><div class="duel-bar"><i class="h" style="width:${widths.home.toFixed(2)}%"></i><i class="a" style="width:${widths.away.toFixed(2)}%"></i></div></div>`;
}
function sectionHead(index, title, subtitle) {
  return `<div class="section-title"><span class="index">${index}</span><div><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div></div>`;
}
function passText(pairData) {
  if (!pairData) return null;
  const accuracy = raw => String(raw).match(/\((\d+)%\)/)?.[1] || null;
  return { home: pairData.home, away: pairData.away, homeAccuracy: accuracy(pairData.homeRaw), awayAccuracy: accuracy(pairData.awayRaw) };
}
function scoreAtMinute(m, goals, minuteOrSortKey) {
  const before = goals.filter(goal => {
    const k = goal.sortKey ?? goal.minuteNumber;
    return k !== null && minuteOrSortKey !== null && k < minuteOrSortKey;
  });
  return {
    home: before.filter(goal => goal.side === 'home').length,
    away: before.filter(goal => goal.side === 'away').length
  };
}

export async function renderMatchArticle(inputMatch, options = {}) {
  const analysis = analyzeMatch(inputMatch);
  if (!analysis.eligible) {
    const error = new Error(`${analysis.code}: ${(analysis.missing || []).join(', ')}`);
    error.code = analysis.code;
    error.missing = analysis.missing;
    throw error;
  }
  const a = analysis;
  const m = a.match;
  const s = a.stats;
  const n = narrative(a);
  const retrievedAt = options.retrievedAt || new Date().toISOString();
  const matchId = String(m.id || m.event_key || '');
  if (!matchId) throw new Error('MATCH_ID_REQUIRED');
  const url = WORKER_DETAILS + encodeURIComponent(matchId);
  // Set when the statistics were completed from FotMob's public match page.
  const fotmob = m.stats_source?.provider === 'fotmob' ? m.stats_source : null;
  const statsProvider = fotmob ? 'fotmob' : 'worker';
  const statsIndex = fotmob ? 1 : 0;
  const css = options.css || await fs.readFile(new URL('./beyond-football-theme.css', import.meta.url), 'utf8');
  const pass = passText(s.passes);
  const sections = [];
  const claims = [{ kind: 'fact', text: `انتهت مباراة ${m.home} و${m.away} بنتيجة ${m.home_score}-${m.away_score}.`, evidence: { sourceIndex: 0, locator: 'match.home_score; match.away_score' } }];
  const statistics = [];
  const addStats = (name, data, unit) => {
    if (!data) return;
    statistics.push({ name: `${name} — ${m.home}`, value: data.home, ...(unit ? { unit } : {}), provider: statsProvider, sourceIndex: statsIndex });
    statistics.push({ name: `${name} — ${m.away}`, value: data.away, ...(unit ? { unit } : {}), provider: statsProvider, sourceIndex: statsIndex });
  };
  addStats(LABELS.possession, s.possession, '%');
  addStats(LABELS.xg, s.xg);
  addStats(LABELS.shots, s.shots);
  addStats(LABELS.onTarget, s.onTarget);
  addStats(LABELS.touches, s.touches);
  addStats(LABELS.bigChances, s.bigChances);
  addStats(LABELS.bigMissed, s.bigMissed);
  addStats('التسديدات داخل المنطقة', s.inside);
  addStats('التسديدات خارج المنطقة', s.outside);
  addStats(LABELS.corners, s.corners);
  if (pass) {
    statistics.push({ name: `التمريرات الدقيقة — ${m.home}`, value: pass.home, provider: statsProvider, sourceIndex: statsIndex });
    statistics.push({ name: `التمريرات الدقيقة — ${m.away}`, value: pass.away, provider: statsProvider, sourceIndex: statsIndex });
    if (pass.homeAccuracy !== null) statistics.push({ name: `دقة التمرير — ${m.home}`, value: Number(pass.homeAccuracy), unit: '%', provider: statsProvider, sourceIndex: statsIndex });
    if (pass.awayAccuracy !== null) statistics.push({ name: `دقة التمرير — ${m.away}`, value: Number(pass.awayAccuracy), unit: '%', provider: statsProvider, sourceIndex: statsIndex });
  }

  let index = 1;
  const qualityExtra = a.angle === 'wasted' && s.bigMissed
    ? `<p>${esc(sideName(m, a.focalSide))} أضاع <strong>${esc(fmt(valueFor(s.bigMissed, a.focalSide)))} فرص محققة</strong> وفق السجل. هذا يوضح حجم الفرص غير المترجمة، لكنه لا يحوّل xG إلى نتيجة بديلة للمباراة.</p>`
    : a.angle === 'efficiency'
      ? `<p>الفارق بين الأهداف وxG هو مركز القصة: <strong>${esc(sideName(m, a.focalSide))} سجل ${esc(sideScore(m, a.focalSide))} من ${esc(fmt(valueFor(s.xg, a.focalSide)))} xG</strong>، بينما سجل ${esc(sideName(m, sideOther(a.focalSide)))} ${esc(sideScore(m, sideOther(a.focalSide)))} من ${esc(fmt(valueFor(s.xg, sideOther(a.focalSide))))} xG. هذا وصف للفعالية في مباراة واحدة، وليس ضمانًا لتكرارها.</p>`
      : '';
  const outsideText = s.outside && s.inside
    ? `<p>توزيع المحاولات يضيف طبقة أخرى: ${esc(m.home)} سدد ${esc(fmt(s.inside.home))} مرات داخل المنطقة و${esc(fmt(s.outside.home))} خارجها، بينما سدد ${esc(m.away)} ${esc(fmt(s.inside.away))} داخلها و${esc(fmt(s.outside.away))} خارجها. لذلك لا تُقرأ التسديدات ككتلة واحدة متساوية الجودة.</p>`
    : '';
  const formulaRows = [ ['home', m.home], ['away', m.away] ].filter(([side]) => valueFor(s.shots, side) > 0).map(([side, name]) => `${esc(fmt(valueFor(s.xg, side)))} ÷ ${esc(fmt(valueFor(s.shots, side)))} ≈ <b>${(valueFor(s.xg, side) / valueFor(s.shots, side)).toFixed(3)}</b> xG للتسديدة لـ${esc(name)}`).join('؛ ');
  sections.push(`<section class="block" id="quality">${sectionHead(String(index++).padStart(2, '0'), a.angle === 'wasted' ? 'صناعة الفرص لم تكن كافية للفوز' : `${a.totalShots} تسديدة، لكن ما جودتها؟`, 'التسديد وحده لا يشرح قيمة المحاولة')}
    <div class="big-finding">${finding(a.totalShots, 'تسديدة في المباراة')}${finding(a.totalBigChances, 'فرصة محققة للفريقين', true)}${finding(fmt(a.totalXg), 'مجموع الأهداف المتوقعة')}</div>
    <div class="prose"><p>سدد ${esc(m.home)} ${esc(fmt(s.shots.home))} مرات وبلغ ${esc(fmt(s.xg.home))} xG، بينما سدد ${esc(m.away)} ${esc(fmt(s.shots.away))} مرات وبلغ ${esc(fmt(s.xg.away))} xG. وسجل تصنيف البيانات ${esc(fmt(s.bigChances.home))} فرص محققة لأصحاب الأرض و${esc(fmt(s.bigChances.away))} للضيوف.</p><p>الأهداف المتوقعة تقيس جودة الفرص قبل التسديد؛ <strong>لا تخبرنا بنتيجة كان يجب أن تحدث</strong>، لكنها تساعد على فصل حجم المحاولات عن وضوحها.</p>${outsideText}${qualityExtra}</div>
    ${formulaRows ? `<div class="formula"><b>متوسط حسابي تقريبي:</b> ${formulaRows}.<small>القيم محسوبة من أرقام ${fotmob ? 'FotMob' : 'Worker'} المعروضة، وليست مقاييس مستقلة${fotmob ? '' : ' أو بيانات من مزود آخر'}.</small></div>` : ''}
  </section>`);
  claims.push({ kind: 'fact', text: `سجلت المباراة ${a.totalShots} تسديدة و${fmt(a.totalXg)} xG و${a.totalBigChances} فرص محققة.`, evidence: { sourceIndex: statsIndex, locator: 'match.statistics: Total shots; Expected goals (xG); Big chances' } });
  claims.push({ kind: 'analysis', text: 'تُقرأ كثافة التسديد مع جودة الفرص، لا كبديل عنها.', evidence: { sourceIndex: statsIndex, locator: 'match.statistics: Total shots; Expected goals (xG); Big chances' } });

  const possessionLeader = s.possession.home === s.possession.away ? null : s.possession.home > s.possession.away ? 'home' : 'away';
  const touchesLeader = s.touches.home === s.touches.away ? null : s.touches.home > s.touches.away ? 'home' : 'away';
  const territoryReading = possessionLeader && touchesLeader && possessionLeader !== touchesLeader
    ? `الفريق الذي تقدم في الاستحواذ لم يكن نفسه المتقدم في اللمسات داخل المنطقة. هذه هي الفجوة بين امتلاك الكرة ونقلها إلى المساحة الأقرب للمرمى.`
    : possessionLeader && touchesLeader
      ? `${sideName(m, touchesLeader)} جمع بين أفضلية الاستحواذ وأفضلية اللمسات داخل المنطقة في هذه المباراة، ثم تُقرأ التسديدات على المرمى لمعرفة مقدار ترجمة ذلك الحضور.`
      : 'لم تمنح المقارنة تفوقًا واضحًا لطرف واحد في الاستحواذ واللمسات داخل المنطقة معًا، لذلك نبقي القراءة على القيم المعروضة من دون اختراع سيطرة كاملة.';
  const passParagraph = pass
    ? `<p>أكمل ${esc(m.home)} ${esc(fmt(pass.home))} تمريرة دقيقة${pass.homeAccuracy ? ` بنسبة ${esc(pass.homeAccuracy)}%` : ''}، مقابل ${esc(fmt(pass.away))} لـ${esc(m.away)}${pass.awayAccuracy ? ` بنسبة ${esc(pass.awayAccuracy)}%` : ''}. لكن الحكم على العمق يحتاج إلى مكان تقدم الكرة، لا إلى عدد التمريرات فقط.</p>`
    : '';
  sections.push(`<section class="block" id="territory">${sectionHead(String(index++).padStart(2, '0'), 'الاستحواذ شيء… والوصول إلى المنطقة شيء آخر', 'مقارنة مكان اللعب وترجمته إلى محاولات')}
    <div class="duels" aria-label="مقارنة إحصائيات الفريقين">${duel(m, LABELS.possession, s.possession, '%')}${duel(m, LABELS.shots, s.shots)}${duel(m, LABELS.touches, s.touches)}${duel(m, LABELS.onTarget, s.onTarget)}</div>
    <div class="prose">${passParagraph}<p>${esc(territoryReading)}</p><p>الأرقام تحدد أين ظهر الفارق، لكنها لا تثبت وحدها سبب أسلوب اللعب أو نية المدرب. لذلك نبقي الاستنتاج على العلاقة بين الاستحواذ والعمق والترجمة إلى تسديد.</p></div>
  </section>`);
  claims.push({ kind: 'fact', text: `الاستحواذ ${s.possession.home}-${s.possession.away}، واللمسات داخل المنطقة ${s.touches.home}-${s.touches.away}، والتسديدات على المرمى ${s.onTarget.home}-${s.onTarget.away}.`, evidence: { sourceIndex: statsIndex, locator: 'match.statistics: Ball possession; Touches in opposition box; Shots on target' } });
  claims.push({ kind: 'analysis', text: territoryReading, evidence: { sourceIndex: statsIndex, locator: 'match.statistics: Ball possession; Touches in opposition box; Shots on target' } });

  if (a.contributions.length) {
    const cards = a.contributions.map(item => `<article class="impact" data-watermark="${item.delta}"><span class="role">${item.role === 'score' ? 'تسجيل' : 'صناعة'} • ${esc(item.team)}</span><h3>${esc(item.player)}</h3><div class="impact-route"><span>دخل ${esc(minuteLabel(item.entry))}</span><i></i><span>${item.role === 'score' ? 'سجل' : 'صنع'} ${esc(minuteLabel(item.eventMinute))}</span></div><strong>${esc(durationPhrase(item.delta))}</strong></article>`).join('');
    sections.push(`<section class="block" id="bench">${sectionHead(String(index++).padStart(2, '0'), 'البدلاء تركوا أثرًا مباشرًا', 'الدخول والمساهمة موثقان بالدقائق')}
      <div class="impact-grid">${cards}</div><div class="prose"><p>توضح البطاقات الزمنية أن الأثر لم يكن انطباعًا عن «تغيير الإيقاع»؛ سجل المباراة يربط أسماء الداخلين بالتسجيل أو الصناعة مباشرة، مع فارق محسوب بين الدخول والمساهمة.</p><p>قيمة التبديل في هذا التحليل ليست عدده، بل الأثر القابل للتحقق. ولا ننسب كل الهدف إلى البديل وحده، لأن كرة القدم جماعية، لكننا نوثق المساهمة التي ظهرت فعلًا في بيانات اللقاء.</p></div>
    </section>`);
    for (const item of a.contributions) claims.push({ kind: 'fact', text: impactPhrase(item) + '.', evidence: { sourceIndex: 0, locator: `match.substitutes; match.goalscorers[${item.goalIndex}]` } });
    claims.push({ kind: 'analysis', text: 'البدلاء قدموا مساهمات تهديفية مباشرة موثقة في المباراة.', evidence: { sourceIndex: 0, locator: 'match.substitutes; match.goalscorers' } });
  }

  if (a.reds.length) {
    const redBlocks = a.reds.map(red => {
      const redKey = red.sortKey ?? red.minuteNumber;
      const at = scoreAtMinute(m, a.goals, redKey);
      const after = a.goals.filter(goal => {
        const k = goal.sortKey ?? goal.minuteNumber;
        return k !== null && redKey !== null && k >= redKey;
      }).length;
      const redTitle = red.player ? `طرد ${red.player}` : 'بطاقة حمراء';
      return `<div class="red-minute"><b>${esc(minuteLabel(red.minute))}</b><div><h3>${esc(redTitle)} • ${esc(sideName(m, red.side))}</h3><p>النتيجة قبل الطرد: ${esc(m.home)} ${at.home} — ${at.away} ${esc(m.away)}</p></div></div><p>${esc(goalsAfterPhrase(after))} نذكر موقعها الزمني لأنها تغيّر سياق اللقاء، لكن مجرد حدوث هدف بعدها لا يثبت أنها سببه الوحيد.</p>`;
    }).join('');
    sections.push(`<section class="block" id="discipline">${sectionHead(String(index++).padStart(2, '0'), 'البطاقات الحمراء في سياقها الزمني', 'لا اختصار للمباراة في حدث واحد')}
      <div class="red-context">${redBlocks}</div>
    </section>`);
    for (const red of a.reds) {
      const redFact = red.player ? `طرد ${red.player} في الدقيقة ${minuteLabel(red.minute)}.` : `بطاقة حمراء لـ${sideName(m, red.side)} في الدقيقة ${minuteLabel(red.minute)}.`;
      claims.push({ kind: 'fact', text: redFact, evidence: { sourceIndex: 0, locator: 'match.cards: red card' } });
    }
    claims.push({ kind: 'analysis', text: 'يُقرأ أثر الطرد مع ترتيب الأهداف، ولا يُستنتج سبب الهدف من التتابع الزمني وحده.', evidence: { sourceIndex: 0, locator: 'match.cards; match.goalscorers' } });
  }

  const goalMinutes = a.goals.map(goal => minuteLabel(goal.minute)).filter(Boolean).join('، ');
  const railRows = [
    ['النتيجة', `${m.home} ${m.home_score} — ${m.away_score} ${m.away}`],
    ['الأهداف المتوقعة', `${fmt(s.xg.home)} — ${fmt(s.xg.away)}`],
    ['الفرص المحققة', `${fmt(s.bigChances.home)} — ${fmt(s.bigChances.away)}`],
    ...(s.corners ? [['الركنيات', `${fmt(s.corners.home)} — ${fmt(s.corners.away)}`]] : []),
    ...(m.home_formation && m.away_formation ? [['التشكيلان المسجلان', `${m.home_formation} / ${m.away_formation}`]] : []),
    ...(goalMinutes ? [['دقائق الأهداف', goalMinutes]] : [])
  ];
  const nav = [['quality', 'جودة الفرص'], ['territory', 'الاستحواذ والعمق'], ...(a.contributions.length ? [['bench', 'أثر البدلاء']] : []), ...(a.reds.length ? [['discipline', 'سياق الطرد']] : []), ['conclusion', 'الخلاصة']];
  let article = `<article class="kbf" id="article">
    <header class="hero"><div class="brand"><span>KOROVA<small>ما وراء كرة القدم</small></span><span class="brand-mark">K</span></div>
      <div class="meta"><span class="pill gold">تحليل بالأرقام</span><span class="pill">بعد المباراة</span><span class="pill">قراءة __READ_TIME__ دقائق</span></div>
      <div class="hero-grid"><div><p class="eyebrow">${esc((m.league_name || 'مباراة كرة القدم').replace(/^[^\p{L}\p{N}]+/u, ''))}${m.round ? ` • الجولة ${esc(m.round)}` : ''}</p><h1>${esc(n.title.split(':')[0])}${n.title.includes(':') ? `<span>${esc(n.title.split(':').slice(1).join(':').trim())}</span>` : ''}</h1><p class="lead">${esc(n.lead)}</p></div>
        <section class="scoreboard" aria-label="نتيجة مباراة ${esc(m.home)} و${esc(m.away)}"><div class="team"><img src="${esc(m.home_logo || '')}" alt="شعار ${esc(m.home)}" width="64" height="64"><h2>${esc(m.home)}</h2><strong aria-label="${m.home_score} أهداف لـ${esc(m.home)}">${m.home_score}</strong></div><div class="score-mid"><b>انتهت</b><span>${esc(arabicDate(m.date || ''))}</span></div><div class="team away"><img src="${esc(m.away_logo || '')}" alt="شعار ${esc(m.away)}" width="64" height="64"><h2>${esc(m.away)}</h2><strong aria-label="${m.away_score} أهداف لـ${esc(m.away)}">${m.away_score}</strong></div></section>
      </div>
    </header>
    <div class="layout"><div class="main-col"><section class="quick"><p class="eyebrow">الفكرة التي تقود التحليل</p><p>${esc(n.quick)}</p></section><nav class="chips" aria-label="أقسام التحليل">${nav.map(([id, label]) => `<a href="#${id}">${esc(label)}</a>`).join('')}</nav>${sections.join('')}
      <section class="takeaway" id="conclusion"><p class="eyebrow">الفكرة التي تبقى</p><h2>${esc(n.title.split(':').slice(-1)[0].trim())}</h2><p>${esc(n.conclusion)}</p></section>
      <details class="method"><summary>منهجية الحساب والمصادر</summary><div>${fotmob ? 'إحصائيات المباراة (الاستحواذ والتسديدات وxG وغيرها) من صفحة المباراة العامة في FotMob، والنتيجة والأهداف والتبديلات والبطاقات والأسماء من Worker الموقع. مجموع التسديدات ومجموع xG ومتوسطات xG للتسديدة وفترات تأثير البدلاء قيم حسابية مشتقة من السجل، ومُعلنة كذلك. لم تُخلط إحصائيات مزودين ولم تُستكمل البيانات الناقصة بالتخمين.' : 'كل أرقام المباراة والأحداث والتبديلات من Worker الموقع فقط. مجموع التسديدات ومجموع xG ومتوسطات xG للتسديدة وفترات تأثير البدلاء قيم حسابية مشتقة من السجل، ومُعلنة كذلك. لم تُضف إحصائيات من مزود آخر ولم تُستكمل البيانات الناقصة بالتخمين.'}</div></details>
      <p><a href="https://korovasa.blogspot.com/p/matches.html?m=${esc(matchId)}" style="display:inline-flex;align-items:center;gap:8px;background:#38bdf8;color:#08131f;font-weight:800;font-size:15px;padding:10px 20px;border-radius:999px;text-decoration:none;margin:0 0 14px">⚽ بطاقة المباراة الكاملة — التشكيلات والأحداث والمواجهات والترتيب ↗</a></p>
      <footer class="source"><b>مصدر المباراة:</b> Worker الموقع، <span dir="ltr">matchId: ${esc(matchId)}</span>${m.round ? ` • الجولة ${esc(m.round)}` : ''}.<br>تاريخ المباراة: ${esc(arabicDate(m.date || ''))} • آخر جلب: ${esc(arabicDate(retrievedAt))}.${fotmob ? `<br><b>مصدر الإحصائيات:</b> <a href="${esc(fotmob.url)}" target="_blank" rel="noopener">FotMob ↗</a>` : ''}<br><a href="${esc(url)}" target="_blank" rel="noopener">فتح سجل المباراة والإحصائيات ↗</a></footer>
    </div>
    <aside class="rail" aria-label="بطاقة الأرقام الجانبية"><div class="rail-inner"><section class="rail-card gold"><h2>القراءة في رقم</h2><div class="rail-hero-number">${esc(n.railNumber)}</div><p class="rail-hero-text">${esc(n.railText)}</p></section><section class="rail-card"><h2>بطاقة المباراة</h2><ul class="rail-list">${railRows.map(([label, value]) => `<li><span>${esc(label)}</span><b>${esc(value)}</b></li>`).join('')}</ul></section><section class="rail-card"><h2>مفتاح القراءة</h2><p class="rail-note"><b>xG</b> يقيس جودة الفرص قبل التسديد. لا يعيد حساب النتيجة ولا يحكم على ما كان يجب أن يحدث؛ يضع جودة المحاولات بجانب عددها.</p></section></div></aside>
    </div>
  </article>`;
  const wordCount = (plain(article).match(/[\p{L}\p{N}]+/gu) || []).length;
  const readTime = Math.max(1, Math.round(wordCount / 200));
  article = article.replace('__READ_TIME__', String(readTime));
  const fragment = `<!-- KOROVA Beyond Football — Blogger HTML view. No automatic publishing. -->\n<style>\n${css}\n</style>\n${article}\n`;
  const description = plain(n.lead).slice(0, 185);
  const preview = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${esc(description)}"><title>${esc(n.title)}</title><style>body{margin:0;background:#070b10}.page{width:min(100%,1220px);margin:auto;padding:24px 18px 46px}@media(max-width:560px){.page{padding:0}}\n${css}</style></head><body><main class="page">${article}</main></body></html>`;
  const input = {
    category: 'match_file',
    phase: 'post',
    title: n.title,
    question: n.question,
    bodyHtml: article,
    scope: { mode: 'current', season: beyondFootballConfig.currentSeason, dataAsOf: retrievedAt },
    sources: [{ type: 'worker', url, retrievedAt }, ...(fotmob ? [{ type: 'fotmob', url: fotmob.url, retrievedAt }] : [])],
    claims,
    statistics,
    match: { matchId, home: m.home, away: m.away, homeScore: Number(m.home_score), awayScore: Number(m.away_score), provider: 'worker', statsProvider, ...(fotmob ? { statsMatchId: fotmob.matchId, statsUrl: fotmob.url } : {}), fetchedAt: retrievedAt, url, substitutions: a.substitutions },
    seo: { description, labels: ['ما وراء كرة القدم', 'تحليل مباريات', m.home, m.away] },
    editorial: { angle: a.angle, modules: a.modules, generatedAt: retrievedAt, publication: 'manual-review-only' }
  };
  const guard = validateBeyondFootballArticle(input, { now: options.now instanceof Date ? options.now : new Date() });
  if (!guard.ok) {
    const error = new Error('EDITORIAL_GUARD_FAILED: ' + guard.errors.map(item => item.code).join(', '));
    error.code = 'EDITORIAL_GUARD_FAILED';
    error.errors = guard.errors;
    throw error;
  }
  return { analysis: a, input, article, fragment, preview, css };
}

async function embedPreviewLogos(preview, match) {
  let output = preview;
  for (const url of [match.home_logo, match.away_logo]) {
    if (!url || !/^https:\/\//.test(url)) continue;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`LOGO_FETCH_FAILED: ${response.status}`);
    const contentType = response.headers.get('content-type') || 'image/png';
    const base64 = Buffer.from(await response.arrayBuffer()).toString('base64');
    output = output.split(`src="${url}"`).join(`src="data:${contentType};base64,${base64}"`);
  }
  return output;
}

async function cli() {
  const args = process.argv.slice(2);
  const matchId = args.find(arg => /^\d+$/.test(arg));
  if (!matchId) {
    console.error('Usage: node beyond-football-render.mjs <matchId> [--out /tmp/beyond-football-draft] [--embed-logos]');
    process.exitCode = 2;
    return;
  }
  const outIndex = args.indexOf('--out');
  const prefix = outIndex >= 0 ? args[outIndex + 1] : path.join(process.cwd(), 'beyond-football-draft');
  if (!prefix) throw new Error('OUTPUT_PREFIX_REQUIRED');
  const retrievedAt = new Date().toISOString();
  const response = await fetch(WORKER_DETAILS + encodeURIComponent(matchId), { cache: 'no-store' });
  if (!response.ok) throw new Error(`WORKER_HTTP_${response.status}`);
  const raw = await response.json();
  if (!raw?.success || !raw.match) throw new Error('WORKER_MATCH_NOT_FOUND');
  const stats = await createFotmobSource()(raw.match);
  if (stats.ok) raw.match = stats.match;
  else console.error(`FotMob statistics not used: ${stats.reason}`);
  const rendered = await renderMatchArticle(raw.match, { retrievedAt });
  let preview = rendered.preview;
  if (args.includes('--embed-logos')) preview = await embedPreviewLogos(preview, raw.match);
  const base = `${prefix}-${matchId}`;
  await fs.mkdir(path.dirname(base), { recursive: true });
  await Promise.all([
    fs.writeFile(`${base}-blogger.html`, rendered.fragment),
    fs.writeFile(`${base}-preview.html`, preview),
    fs.writeFile(`${base}-input.json`, JSON.stringify(rendered.input, null, 2)),
    fs.writeFile(`${base}-raw.json`, JSON.stringify({ ...raw, retrievedAt }, null, 2))
  ]);
  console.log(JSON.stringify({ ok: true, matchId, angle: rendered.analysis.angle, modules: rendered.analysis.modules, title: rendered.input.title, files: [`${base}-blogger.html`, `${base}-preview.html`, `${base}-input.json`, `${base}-raw.json`], publication: 'manual-review-only' }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  cli().catch(error => {
    console.error(JSON.stringify({ ok: false, code: error.code || 'RENDER_FAILED', message: error.message, missing: error.missing, errors: error.errors }, null, 2));
    process.exitCode = error.code === 'INSUFFICIENT_MATCH_DATA' ? 2 : 1;
  });
}
