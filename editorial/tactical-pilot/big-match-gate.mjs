#!/usr/bin/env node
/**
 * KOROVA — بوابة «ماتش كبير» للتكتيك الليلي.
 *
 * كتخدّم قبل خطوة التكتيك: كتشوف ماتشات اليوم/البارح فالـworker، وكان ما كانش
 * ماتش من الدوريات/الفرق الكبار ⇒ كتطبع SKIP وكتخرج بـbig=0 (الخطوة كتتخطى).
 *
 * - fail-open: كان الـworker طاح ولا الرد خايب ⇒ big=1 (ما نوقفوش النشر بالغلط).
 * - TACTICAL_BIG_ONLY=0 ⇒ كتخدّم دايمًا (ترجع للسلوك القديم).
 *
 * الاستعمال:
 *   node editorial/tactical-pilot/big-match-gate.mjs
 *   node editorial/tactical-pilot/big-match-gate.mjs --date 2026-12-24
 */
import { appendFileSync } from 'node:fs';

const WORKER = process.env.KOROVA_WORKER_URL || 'https://api.korova.dpdns.org/';

/* الدوريات الكبار — مطابقة نصية مرنة (عربي/إنجليزي) */
const BIG_LEAGUE_PATTERNS = [
  /دوري\s*أبطال\s*أوروبا|أبطال\s*أوروبا|champions\s*league|\bucl\b/i,
  /الدوري\s*الأوروبي|يوروبا\s*ليغ|europa\s*league/i,
  /الدوري\s*الإنجليزي|البريميرليغ|premier\s*league|\bepl\b/i,
  /الدوري\s*الإسباني|الليغا|la\s*liga/i,
  /الدوري\s*الإيطالي|الكالتشيو|serie\s*a/i,
  /الدوري\s*الألماني|البوندسليغا|bundesliga/i,
  /الدوري\s*الفرنسي|ligue\s*1|ليغ\s*1/i,
  /كأس\s*العالم|world\s*cup/i,
  /كأس\s*أمم\s*إفريقيا|كأس\s*إفريقيا|\bcan\b|afcon/i,
  /الدوري\s*الجزائري|الرابطة\s*المحترفة|ligue\s*1\s*mobilis|championnat\s*d'alg[ée]rie/i,
  /كأس\s*الجزائر|coupe\s*d'alg[ée]rie/i,
  /دوري\s*أبطال\s*إفريقيا|caf\s*champions/i,
];

/* الفرق الكبار */
const BIG_CLUB_PATTERNS = [
  /ريال\s*مدريد|real\s*madrid/i, /برشلونة|barcelona/i, /مانشستر\s*سيتي|man(?:chester)?\s*city/i,
  /مانشستر\s*يونايتد|man(?:chester)?\s*united/i, /ليفربول|liverpool/i, /أرسنال|arsenal/i,
  /تشيلسي|chelsea/i, /توتنهام|tottenham/i, /بايرن|bayern/i, /دورتموند|dortmund/i,
  /باريس\s*سان\s*جيرمان|paris\s*saint|psg/i, /يوفنتوس|juventus/i, /إنتر|inter/i,
  /ميلان|\bmilan\b/i, /نابولي|napoli/i, /أتلتيكو\s*مدريد|atl[ée]tico/i,
  /اتحاد\s*العاصمة|\busma\b/i, /مولودية\s*الجزائر|\bmca\b/i, /شباب\s*بلوزداد|\bcrb\b/i,
  /شبيبة\s*القبائل|\bjsk\b/i, /وفاق\s*سطيف|\bessa\b/i,
];

const norm = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const matchesAny = (value, patterns) => patterns.some((re) => re.test(norm(value)));

export function isBigMatch(match) {
  const league = norm(match?.league_name);
  const home = norm(match?.home);
  const away = norm(match?.away);
  if (matchesAny(league, BIG_LEAGUE_PATTERNS)) return true;
  return matchesAny(home, BIG_CLUB_PATTERNS) || matchesAny(away, BIG_CLUB_PATTERNS);
}

function editorialDay(ms = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
}
const shiftDay = (day, delta) => new Date(Date.parse(`${day}T12:00:00Z`) + delta * 86400000).toISOString().slice(0, 10);
const isFinished = (m) => /^(?:ft|full time|finished|انتهت المباراة|انتهت)$/i.test(norm(m?.status_text)) || String(m?.status).toLowerCase() === 'finished';

export async function gate({ days, fetchImpl = fetch, timeoutMs = 20000 } = {}) {
  const report = { checkedDays: days, big: false, matches: [], error: null };
  for (const day of days) {
    const url = new URL(WORKER);
    url.searchParams.set('type', 'matches');
    url.searchParams.set('date', day);
    let listing;
    try {
      const response = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      listing = await response.json();
    } catch (error) {
      report.error = `${day}: ${String(error?.message || error).slice(0, 160)}`;
      continue;
    }
    if (listing?.success !== true || !Array.isArray(listing.matches)) {
      report.error = `${day}: WORKER_LIST_UNCONFIRMED`;
      continue;
    }
    for (const match of listing.matches) {
      report.matches.push({
        day,
        id: String(match?.id ?? ''),
        league: norm(match?.league_name),
        match: `${norm(match?.home)} × ${norm(match?.away)}`,
        finished: isFinished(match),
        big: isBigMatch(match),
      });
    }
  }
  report.big = report.matches.some((m) => m.finished && m.big);
  report.bigMatches = report.matches.filter((m) => m.finished && m.big).map((m) => `${m.day} · ${m.league} · ${m.match}`);
  return report;
}

async function main() {
  const args = process.argv.slice(2);
  const dateIndex = args.indexOf('--date');
  const today = editorialDay();
  const days = dateIndex >= 0 && args[dateIndex + 1]
    ? [args[dateIndex + 1]]
    : [...new Set([shiftDay(today, -1), today])];
  const onlyBig = String(process.env.TACTICAL_BIG_ONLY ?? '1') !== '0';

  const report = await gate({ days });
  /* fail-open: كان الـworker طاح ما نوقفوش النشر */
  const big = report.error && report.matches.length === 0 ? true : report.big;
  const decision = onlyBig ? (big ? '1' : '0') : '1';

  console.log(JSON.stringify({
    mode: onlyBig ? 'big-match-only' : 'always',
    days,
    decision: decision === '1' ? 'RUN' : 'SKIP',
    finishedBigMatches: report.bigMatches,
    finishedMatches: report.matches.filter((m) => m.finished).length,
    error: report.error,
  }, null, 2));

  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `big=${decision}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = [
      '## Tactical gate — كوروفا',
      '',
      `- **الوضع:** ${onlyBig ? 'غير الماتشات الكبار' : 'دايمًا'}`,
      `- **القرار:** ${decision === '1' ? 'RUN ✅' : 'SKIP ⏭️ (ما كانش ماتش كبير مكمّل)'}`,
      `- **الأيام:** ${days.join(', ')}`,
    ];
    if (report.bigMatches.length) lines.push('', '### ماتشات كبيرة مكملة', ...report.bigMatches.map((m) => `- ${m}`));
    if (report.error) lines.push('', `- **ملاحظة:** ${report.error}`);
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  await main();
}
