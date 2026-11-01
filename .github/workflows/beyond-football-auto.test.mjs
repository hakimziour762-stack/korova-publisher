import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { runBeyondFootballAuto } from './beyond-football-auto.mjs';

const NOW = new Date('2026-11-01T21:00:00.000Z');
const json = data => new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });
const stat = (type_en, home, away) => ({ type: type_en, type_en, home: String(home), away: String(away) });

function strongMatch(id, home = 'يوفنتوس', away = 'نابولي') {
  return {
    id: String(id), event_key: String(id), date: '2026-11-01', time: '2026-11-01T20:00', status: 'finished', status_ar: 'انتهت',
    home, away, home_score: 2, away_score: 0, home_logo: `https://images.fotmob.com/${id}h.png`, away_logo: `https://images.fotmob.com/${id}a.png`,
    league_name: '🇮🇹 الدوري الإيطالي', round: '10', home_formation: '4-4-2', away_formation: '4-3-3',
    statistics: [stat('Ball possession', 49, 51), stat('Expected goals (xG)', 0.79, 0.52), stat('Total shots', 18, 8), stat('Shots on target', 4, 1), stat('Touches in opposition box', 36, 11), stat('Big chances', 0, 0), stat('Big chances missed', 0, 0), stat('Shots inside box', 9, 6), stat('Shots outside box', 9, 2), stat('Corners', 13, 4), stat('Accurate passes', '372 (84%)', '420 (87%)')],
    goalscorers: [
      { time: '70', home_scorer: 'الأساسي', home_assist: 'البديل صانع', away_scorer: '', away_assist: '', score: '1 - 0' },
      { time: '87', home_scorer: 'البديل هداف', home_assist: 'البديل أخير', away_scorer: '', away_assist: '', score: '2 - 0' }
    ],
    cards: [],
    substitutes: [
      { time: '59', home_scorer: { in: 'البديل صانع', out: 'خارج 1' }, away_scorer: '' },
      { time: '72', home_scorer: { in: 'البديل هداف', out: 'الأساسي' }, away_scorer: '' },
      { time: '83', home_scorer: { in: 'البديل أخير', out: 'خارج 2' }, away_scorer: '' }
    ]
  };
}
function balanceMatch(id) {
  const match = strongMatch(id, 'فريق متوازن أ', 'فريق متوازن ب');
  match.home_score = 1; match.away_score = 0; match.goalscorers = []; match.substitutes = [];
  match.statistics = [stat('Ball possession', 60, 40), stat('Expected goals (xG)', 1.5, 1.0), stat('Total shots', 12, 10), stat('Shots on target', 4, 3), stat('Touches in opposition box', 20, 18), stat('Big chances', 2, 1)];
  return match;
}
function summary(match) {
  return { id: match.id, event_key: match.id, date: match.date, time: match.time, status: match.status, status_ar: match.status_ar, home: match.home, away: match.away, home_score: match.home_score, away_score: match.away_score, league_name: match.league_name };
}
function router(details, calls = []) {
  return async url => {
    const u = new URL(String(url));
    calls.push(String(url));
    if (u.searchParams.get('type') === 'matches') return json({ matches: Object.values(details).map(summary) });
    if (u.searchParams.get('type') === 'details') {
      const match = details[u.searchParams.get('matchId')];
      if (!match) throw new Error('Unexpected details request ' + url);
      return json({ success: true, match });
    }
    throw new Error('Unexpected network request ' + url);
  };
}
function publisher(calls) {
  return async ({ prefix }) => {
    calls.push(prefix);
    const input = JSON.parse(await fs.readFile(`${prefix}-input.json`, 'utf8'));
    return { ok: true, published: true, alreadyPublished: false, matchId: input.match.matchId, title: input.title, id: 'post-' + input.match.matchId, url: 'https://korova.blogspot.com/' + input.match.matchId };
  };
}
function options(details, posts = []) {
  const publishCalls = [];
  const networkCalls = [];
  return {
    publishCalls, networkCalls,
    options: {
      now: NOW, env: { BEYOND_FOOTBALL_DAILY_LIMIT: '2', BEYOND_FOOTBALL_MAX_CANDIDATES: '8' },
      fetchImpl: router(details, networkCalls), listPostsImpl: async () => ({ posts }),
      publishImpl: publisher(publishCalls), summaryPath: null
    }
  };
}

test('daily limit stops before any Worker request', async () => {
  const details = { 1: strongMatch(1) };
  const posts = [1, 2].map(id => ({ id: String(id), published: '2026-11-01T10:00:00Z', content: `KOROVA_BEYOND_MATCH_ID:${id};` }));
  const f = options(details, posts);
  const result = await runBeyondFootballAuto(f.options);
  assert.equal(result.reason, 'daily_limit');
  assert.equal(result.published, 0);
  assert.equal(f.networkCalls.length, 0);
  assert.equal(f.publishCalls.length, 0);
});

test('skips an already published matchId and selects the next strong match', async () => {
  const details = { 1: strongMatch(1, 'منشور أ', 'منشور ب'), 2: strongMatch(2) };
  const posts = [{ id: 'old', published: '2026-10-31T10:00:00Z', content: '<!-- KOROVA_BEYOND_MATCH_ID:1; -->' }];
  const f = options(details, posts);
  const result = await runBeyondFootballAuto(f.options);
  assert.equal(result.matchId, '2');
  assert.equal(result.reason, 'published');
  assert.equal(f.publishCalls.length, 1);
  assert.equal(f.networkCalls.some(url => url.includes('type=details&matchId=1')), false);
});

test('rejects incomplete match data and publishes nothing', async () => {
  const match = strongMatch(3); match.statistics = [];
  const f = options({ 3: match });
  const result = await runBeyondFootballAuto(f.options);
  assert.equal(result.reason, 'no_eligible_match');
  assert.equal(result.rejected[0].reason, 'INSUFFICIENT_MATCH_DATA');
  assert.equal(f.publishCalls.length, 0);
});

test('publishes at most one article even when two matches are eligible', async () => {
  const f = options({ 4: strongMatch(4, 'فريق أ', 'فريق ب'), 5: strongMatch(5, 'فريق ج', 'فريق د') });
  const result = await runBeyondFootballAuto(f.options);
  assert.equal(result.reason, 'published');
  assert.equal(f.publishCalls.length, 1);
  assert.ok(['4', '5'].includes(result.matchId));
});

test('automatic mode rejects a generic balance angle', async () => {
  const f = options({ 6: balanceMatch(6) });
  const result = await runBeyondFootballAuto(f.options);
  assert.equal(result.reason, 'no_eligible_match');
  assert.equal(result.rejected[0].reason, 'WEAK_ANGLE');
  assert.equal(result.rejected[0].angle, 'balance');
  assert.equal(f.publishCalls.length, 0);
});

test('empty GitHub variables use safe defaults instead of disabling publication', async () => {
  const f = options({ 7: strongMatch(7) });
  f.options.env.BEYOND_FOOTBALL_DAILY_LIMIT = '';
  f.options.env.BEYOND_FOOTBALL_MAX_CANDIDATES = '';
  const result = await runBeyondFootballAuto(f.options);
  assert.equal(result.reason, 'published');
  assert.equal(result.dailyLimit, 5);
  assert.equal(f.publishCalls.length, 1);
});
