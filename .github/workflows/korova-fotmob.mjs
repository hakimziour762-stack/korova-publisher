// KOROVA – match statistics from FotMob's public match pages.
//
// The site Worker now serves ESPN data, which has no xG, box touches or big chances.
// When those are missing, this reads the statistics of the same match from FotMob's
// public HTML pages (/leagues/ and /match/, both allowed by fotmob.com/robots.txt;
// the /api/ path is disallowed there and is not used). Team and player names, goals,
// cards and substitutions still come from the Worker.
//
// A match is used only when league, kickoff time, final score AND both starting
// line-ups agree. Anything doubtful is rejected, never guessed.
//
// Used by both match series. `node korova-fotmob.mjs --check` tells whether the pages are still readable.

import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const FOTMOB_USER_AGENT = 'KorovaStatsBot/1.0 (+https://korovasa.blogspot.com)';
const SITE = 'https://www.fotmob.com';
const KICKOFF_TOLERANCE_MS = 45 * 60_000;
const MAX_MATCH_PAGES = 6;
const MIN_COMMON_STARTERS = 5;

const REQUIRED_STATS = [
  'Ball possession',
  'Expected goals (xG)',
  'Total shots',
  'Shots on target',
  'Touches in opposition box',
  'Big chances'
];
// FotMob stat keys (stable across languages) → names used by the article renderers.
const STAT_NAMES = {
  BallPossesion: 'Ball possession',
  expected_goals: 'Expected goals (xG)',
  total_shots: 'Total shots',
  ShotsOnTarget: 'Shots on target',
  touches_opp_box: 'Touches in opposition box',
  big_chance: 'Big chances',
  big_chance_missed_title: 'Big chances missed',
  shots_inside_box: 'Shots inside box',
  shots_outside_box: 'Shots outside box',
  corners: 'Corners',
  accurate_passes: 'Accurate passes',
  expected_goals_on_target: 'xG on target (xGOT)'
};

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const hasNumber = value => /\d/.test(String(value ?? ''));

export function hasRequiredStats(match) {
  const stats = match?.statistics || [];
  return REQUIRED_STATS.every(name => stats.some(stat => (stat.type_en === name || stat.type === name) && hasNumber(stat.home) && hasNumber(stat.away)));
}

/** Kickoff instant. The Worker's times are Africa/Algiers (UTC+1) without a suffix. */
export function kickoffMs(match) {
  let raw = String(match?.time || '');
  if (/^\d{2}:\d{2}/.test(raw) && match?.date) raw = `${match.date}T${raw.slice(0, 5)}`;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw)) return NaN;
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(raw)) raw += '+01:00';
  return Date.parse(raw);
}

/** Finished fixtures of the league with the same score and a kickoff within 45 minutes, closest first. */
export function fixtureCandidates(fixtures, match) {
  const kickoff = kickoffMs(match);
  const gap = fixture => Math.abs(Date.parse(fixture?.status?.utcTime) - kickoff);
  return (fixtures || []).filter(fixture => {
    const status = fixture?.status || {};
    if (!/^\d+$/.test(String(fixture?.id || '')) || !status.finished || status.cancelled || status.awarded) return false;
    const score = String(status.scoreStr || '').match(/^\s*(\d+)\s*-\s*(\d+)\s*$/);
    return Boolean(score) && Number(score[1]) === Number(match.home_score) && Number(score[2]) === Number(match.away_score) && gap(fixture) <= KICKOFF_TOLERANCE_MS;
  }).sort((a, b) => gap(a) - gap(b));
}

const PARTICLES = new Set(['van', 'von', 'der', 'den', 'del', 'dos', 'das', 'junior']);
export function nameTokens(name) {
  return String(name || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/đ|ð/g, 'd').replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ı/g, 'i').replace(/þ/g, 'th')
    .split(/[^a-z0-9]+/).filter(token => token.length >= 3 && !PARTICLES.has(token));
}
function commonStarters(worker, fotmob) {
  const used = new Set();
  for (const player of worker) {
    const index = fotmob.findIndex((other, i) => !used.has(i) && (player.tokens.at(-1) === other.tokens.at(-1) ||
      (player.number && player.number === other.number && player.tokens.some(token => other.tokens.includes(token)))));
    if (index >= 0) used.add(index);
  }
  return used.size;
}
/** Number of starters found on both sides, per team. */
export function lineupAgreement(match, pageProps) {
  const count = side => {
    const worker = (match?.lineups?.[`${side}_team`]?.starting_lineups || [])
      .map(p => ({ tokens: nameTokens(p.player_latin || p.player), number: String(p.player_number || '') })).filter(p => p.tokens.length);
    const fotmob = (pageProps?.content?.lineup?.[`${side}Team`]?.starters || [])
      .map(p => ({ tokens: nameTokens(p.name), number: String(p.shirtNumber || '') })).filter(p => p.tokens.length);
    return commonStarters(worker, fotmob);
  };
  return { home: count('home'), away: count('away') };
}

export function fotmobStatistics(pageProps) {
  const found = new Map();
  for (const group of pageProps?.content?.stats?.Periods?.All?.stats || []) {
    for (const stat of group?.stats || []) {
      const name = STAT_NAMES[stat?.key];
      const values = stat?.stats;
      if (!name || found.has(name) || !Array.isArray(values) || values.length !== 2 || !values.every(hasNumber)) continue;
      found.set(name, { type: name, type_en: name, home: String(values[0]), away: String(values[1]) });
    }
  }
  return [...found.values()];
}

export function parsePageProps(html) {
  const data = String(html || '').match(/<script id="__NEXT_DATA__" type="application\/json"[^>]*>([\s\S]*?)<\/script>/);
  try {
    const props = JSON.parse(data[1]).props.pageProps;
    if (props) return props;
  } catch { /* handled below */ }
  throw new Error('FOTMOB_PAGE_FORMAT');
}

function createReader({ fetchImpl = fetch, waitImpl = sleep, pauseMs = 700 } = {}) {
  const leagues = new Map();
  let requests = 0;

  async function page(url) {
    if (requests++) await waitImpl(pauseMs);
    for (let attempt = 0; ; attempt += 1) {
      let response;
      let html = '';
      try {
        response = await fetchImpl(url, { headers: { 'User-Agent': FOTMOB_USER_AGENT, Accept: 'text/html', 'Accept-Language': 'en' }, signal: AbortSignal.timeout(20000) });
        if (response.ok) html = await response.text();
      } catch {
        if (attempt) throw new Error('FOTMOB_NETWORK');
        await waitImpl(2000);
        continue;
      }
      if (response.ok) return parsePageProps(html);
      try { await response.body?.cancel(); } catch { /* ignore */ }
      if (attempt || (response.status !== 429 && response.status < 500)) throw new Error(`FOTMOB_HTTP_${response.status}`);
      await waitImpl(3000);
    }
  }

  function leagueFixtures(id) {
    if (!leagues.has(id)) {
      leagues.set(id, page(`${SITE}/leagues/${id}/fixtures/x`).then(props => {
        if (!Array.isArray(props?.fixtures?.allMatches)) throw new Error('FOTMOB_PAGE_FORMAT');
        return props.fixtures.allMatches;
      }));
    }
    return leagues.get(id);
  }

  return { page, leagueFixtures };
}

/**
 * Returns complete(match) → { ok:true, match, provider } or { ok:false, reason, sourceError }.
 * sourceError marks a problem with FotMob itself (blocked, down, page changed).
 */
export function createFotmobSource(options) {
  const { page, leagueFixtures } = createReader(options);

  return async function complete(match) {
    const fail = (reason, sourceError = false) => ({ ok: false, reason, sourceError });
    if (hasRequiredStats(match)) return { ok: true, match, provider: 'worker' };
    const league = String(match?.league_key || '').trim();
    if (!/^\d+$/.test(league)) return fail('FOTMOB_LEAGUE_UNKNOWN');
    if (!Number.isFinite(kickoffMs(match))) return fail('FOTMOB_KICKOFF_UNKNOWN');
    if (!match?.lineups?.home_team?.starting_lineups?.length || !match?.lineups?.away_team?.starting_lineups?.length) return fail('FOTMOB_NO_LINEUPS_TO_VERIFY');
    try {
      const candidates = fixtureCandidates(await leagueFixtures(league), match).slice(0, MAX_MATCH_PAGES);
      if (!candidates.length) return fail('FOTMOB_MATCH_NOT_FOUND');
      for (const candidate of candidates) {
        const url = `${SITE}/match/${candidate.id}`;
        const props = await page(url);
        const common = lineupAgreement(match, props);
        if (Math.min(common.home, common.away) < MIN_COMMON_STARTERS) continue;
        const completed = {
          ...match,
          statistics: fotmobStatistics(props),
          stats_source: { provider: 'fotmob', matchId: String(candidate.id), url }
        };
        if (!hasRequiredStats(completed)) return fail('FOTMOB_STATS_MISSING');
        return { ok: true, match: completed, provider: 'fotmob' };
      }
      return fail('FOTMOB_PLAYERS_MISMATCH');
    } catch (error) {
      return fail(String(error?.message || error).slice(0, 80), true);
    }
  };
}

/** Reads the latest finished Premier League match and requires every core statistic. */
export async function checkFotmob(options) {
  const { page, leagueFixtures } = createReader(options);
  const latest = (await leagueFixtures('47'))
    .filter(fixture => fixture?.status?.finished && !fixture.status.cancelled && !fixture.status.awarded)
    .sort((a, b) => Date.parse(b.status.utcTime) - Date.parse(a.status.utcTime))[0];
  if (!latest) throw new Error('FOTMOB_NO_FINISHED_MATCH');
  const statistics = fotmobStatistics(await page(`${SITE}/match/${latest.id}`));
  if (!hasRequiredStats({ statistics })) throw new Error('FOTMOB_STATS_MISSING');
  return { matchId: String(latest.id), match: `${latest.home?.name} ${latest.status.scoreStr} ${latest.away?.name}`, statistics: statistics.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href && process.argv.includes('--check')) {
  // GitHub annotations, so the result is readable from the run page.
  checkFotmob().then(
    result => console.log(`::notice title=FotMob::OK: ${result.match} (${result.statistics} statistics)`),
    error => { console.log(`::error title=FotMob::${error.message}`); process.exitCode = 1; }
  );
}
