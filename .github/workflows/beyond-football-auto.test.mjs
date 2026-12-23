import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { matchEditorialRank, matchPriority, runBeyondFootballAuto } from './beyond-football-auto.mjs';
import { checkFotmob, createFotmobSource } from './korova-fotmob.mjs';
import { validateBeyondFootballArticle } from './beyond-football-guard.mjs';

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
  const details = { 1: strongMatch(1, 'منشور أ', 'منشور ب'), 2: strongMatch(2, 'ريال مدريد', 'فريق ب') };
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

test('priority matches exact team aliases, not competition names, club cities, or youth teams', () => {
  assert.equal(matchPriority({ home:'منتخب الجزائر', away:'France' }), 2);
  for (const home of ['Côte d’Ivoire', 'شَباب بلوزداد', 'ريال مدريد', 'Deutschland', 'Argentina', 'البرازيل']) {
    assert.equal(matchPriority({ home }), 1, home);
  }
  assert.equal(matchPriority({ home:'أولمبيك أقبو', away:'فريق آخر', league_name:'الدوري الجزائري' }), 0);
  assert.equal(matchPriority({ home:'Real Madrid Castilla', away:'France U21' }), 0);
  assert.equal(matchPriority({ home:'اتحاد الجزائر' }), 1);
});

test('an eligible match today outranks an Algeria match yesterday', async () => {
  const old = strongMatch(10, 'الجزائر', 'تونس');
  old.date = '2026-10-31'; old.time = '2026-10-31T20:30Z';
  const today = strongMatch(11, 'فريق أ', 'فريق ب');
  const f = options({10:old,11:today});
  f.options.env.BEYOND_FOOTBALL_MAX_CANDIDATES = '1';
  const result = await runBeyondFootballAuto(f.options);
  assert.equal(result.matchId,'11');
  assert.equal(result.matchDay,'2026-11-01');
  assert.equal(result.editorialPriority,'normal');
  assert.equal(f.networkCalls.some(url => url.includes('matchId=10')),false);
});

test('Algeria wins within today; incomplete Algeria does not block the latest eligible priority team', async () => {
  const dz=strongMatch(12,'الجزائر','المغرب'); dz.time='2026-11-01T16:00Z';
  const world=strongMatch(13,'البرازيل','الأرجنتين'); world.time='2026-11-01T19:15Z';
  const club=strongMatch(14,'ريال مدريد','برشلونة'); club.time='2026-11-01T18:00Z';
  const recent=strongMatch(15,'فريق أ','فريق ب'); recent.time='2026-11-01T20:50Z';
  const details={12:dz,13:world,14:club,15:recent};
  const first=await runBeyondFootballAuto(options(details).options);
  assert.equal(first.matchId,'12'); assert.equal(first.editorialPriority,'algeria');
  dz.statistics=[];
  const second=await runBeyondFootballAuto(options(details).options);
  assert.equal(second.matchId,'13'); assert.equal(second.editorialPriority,'priority_team');
});

test('within a day and tier, a bigger team outranks a more recent match', async () => {
  const smaller=strongMatch(20,'أرسنال','فريق أ'); smaller.time='2026-11-01T20:30Z';
  const larger=strongMatch(21,'Real Madrid CF','فريق ب'); larger.time='2026-11-01T17:30Z';
  const result=await runBeyondFootballAuto(options({20:smaller,21:larger}).options);
  assert.equal(result.matchId,'21');
  assert.equal(result.priorityHeadToHead,false);
});

test('a meeting between two priority teams outranks a later match involving only one', async () => {
  const single=strongMatch(22,'Real Madrid','فريق أ'); single.time='2026-11-01T20:30Z';
  const meeting=strongMatch(23,'MC Alger','JS Kabylie'); meeting.time='2026-11-01T17:30Z';
  const f=options({22:single,23:meeting});
  f.options.env.BEYOND_FOOTBALL_MAX_CANDIDATES='1';
  const result=await runBeyondFootballAuto(f.options);
  assert.equal(result.matchId,'23');
  assert.equal(result.priorityHeadToHead,true);
  assert.deepEqual(result.teamStature,[2,2]);
});

test('head-to-head recognizes world teams, but never counts two aliases of the same team', () => {
  assert.equal(matchEditorialRank({home:'Brasil',away:'Argentina'}).spotlight,true);
  assert.equal(matchEditorialRank({home:'Real Madrid',away:'ريال مدريد'}).spotlight,false);
  assert.equal(matchEditorialRank({home:'الجزائر',away:'France'}).priority,2);
});

test('quiet today and no publication yesterday allow only a finished ordinary match from today', async () => {
  const old=strongMatch(31,'فريق أ','فريق ب'); old.date='2026-10-31'; old.time='2026-10-31T19:00Z';
  const current=strongMatch(32,'فريق ج','فريق د');
  const f=options({31:old,32:current},[{published:'2026-10-31T18:00Z',status:'DRAFT'}]);
  const result=await runBeyondFootballAuto(f.options);
  assert.equal(result.matchId,'32');
  assert.deepEqual(result.ordinaryFallback,{allowed:true,yesterdayPosts:0,priorityMatchesToday:0});
  assert.equal(f.networkCalls.some(url=>url.includes('matchId=31')),false);
});

test('a live series post yesterday blocks ordinary today, even without a match marker', async () => {
  const f=options({33:strongMatch(33,'فريق أ','فريق ب')},[{published:'2026-10-31T18:00Z'}]);
  const result=await runBeyondFootballAuto(f.options);
  assert.equal(result.published,0);
  assert.deepEqual(result.ordinaryFallback,{allowed:false,yesterdayPosts:1,priorityMatchesToday:0});
  assert.equal(f.publishCalls.length,0);
});

test('upcoming priority fixtures and finished priority fixtures without complete stats both block ordinary matches', async () => {
  const normal=strongMatch(34,'فريق أ','فريق ب');
  const large=strongMatch(35,'الجزائر','تونس');
  large.status='scheduled'; large.status_ar='لم تبدأ'; large.time='2026-11-01T21:45Z';
  const f=options({34:normal,35:large});
  const first=await runBeyondFootballAuto(f.options);
  assert.equal(first.published,0);
  assert.deepEqual(first.ordinaryFallback,{allowed:false,yesterdayPosts:0,priorityMatchesToday:1});
  large.status='finished'; large.status_ar='انتهت'; large.time='2026-11-01T18:00Z'; large.statistics=[];
  const second=await runBeyondFootballAuto(f.options);
  assert.equal(second.published,0);
  assert.equal(second.rejected[0].reason,'INSUFFICIENT_MATCH_DATA');
  assert.equal(f.networkCalls.some(url=>url.includes('matchId=34')),false);
});

test('a cancelled or postponed priority fixture does not block an ordinary match', async () => {
  const normal=strongMatch(36,'فريق أ','فريق ب');
  const cancelled=strongMatch(37,'ريال مدريد','فريق ج'); cancelled.status='cancelled';
  const postponed=strongMatch(38,'France','Brazil'); postponed.status='postponed';
  const f=options({36:normal,37:cancelled,38:postponed});
  const result=await runBeyondFootballAuto(f.options);
  assert.equal(result.matchId,'36');
  assert.equal(result.ordinaryFallback.allowed,true);
  assert.equal(f.networkCalls.some(url=>/matchId=3[78]/.test(url)),false);
});

test('invalid Worker schedule is not mistaken for a quiet day', async () => {
  const f=options({});
  f.options.fetchImpl=async()=>json({success:true});
  await assert.rejects(runBeyondFootballAuto(f.options),/INVALID_MATCH_LIST/);
  assert.equal(f.publishCalls.length,0);
});

test('skips a recent legacy Beyond angle even when the fixture itself is new', async () => {
  const f = options({ 81: strongMatch(81) }, [{ published: '2026-10-30T09:00:00Z', title: 'فريق أ × فريق ب: كيف صنع بديلان الفارق؟' }]);
  const result = await runBeyondFootballAuto(f.options);
  assert.equal(result.published, 0);
  assert.deepEqual(result.rejected, [{id:'81',reason:'RECENT_EDITORIAL_ANGLE',angle:'bench'}]);
});

test('structured angle history falls through to another supported angle', async () => {
  const m = strongMatch(83); m.home_score=1; m.away_score=1; m.goalscorers=[]; m.substitutes=[];
  m.statistics = m.statistics.map(s => s.type_en === 'Expected goals (xG)' ? stat(s.type_en, 2.8, 0.9) : s);
  const f = options({ 82: strongMatch(82), 83: m }, [{ published:'2026-10-30T09:00:00Z', content:'<!-- KOROVA_BEYOND_ANGLE:bench; -->' }]);
  const result = await runBeyondFootballAuto(f.options);
  assert.equal(result.matchId, '83');
  assert.equal(result.angle, 'wasted');
  assert.equal(f.publishCalls.length, 1);
});

test('old and draft issues do not consume an angle', async () => {
  const f = options({ 84: strongMatch(84) }, [
    {status:'LIVE',published:'2026-10-29T20:00:00Z',content:'<!-- KOROVA_BEYOND_ANGLE:bench; -->'},
    {status:'DRAFT',published:'2026-10-31T10:00:00Z',content:'<!-- KOROVA_BEYOND_ANGLE:bench; -->'}
  ]);
  assert.equal((await runBeyondFootballAuto(f.options)).published,1);
});

// ── Statistics completed from FotMob's public match pages ──
const LINEUP = side => Array.from({ length: 11 }, (_, i) => ({ player: `لاعب ${side} ${i + 1}`, player_latin: `${side}player${i + 1} Surname${side}${i + 1}`, player_number: String(i + 1) }));
function espnMatch(id) {
  const match = strongMatch(id);
  match.statistics = [stat('Ball possession', 49, 51), stat('Total shots', 18, 8), stat('Shots on target', 4, 1), stat('Corners', 13, 4)];
  match.league_key = '55';
  match.lineups = { home_team: { starting_lineups: LINEUP('home') }, away_team: { starting_lineups: LINEUP('away') } };
  return match;
}
const nextData = pageProps => new Response(`<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps } })}</script></html>`);
function fotmobPages({ lineup = side => side, status = 200 } = {}) {
  const starters = side => Array.from({ length: 11 }, (_, i) => ({ name: `${lineup(side)}player${i + 1} Surname${lineup(side)}${i + 1}`, shirtNumber: String(i + 1) }));
  const row = (key, home, away) => ({ key, stats: [home, away], type: 'text' });
  return async url => {
    if (status !== 200) return new Response('blocked', { status });
    const path = new URL(String(url)).pathname;
    // Kickoff 19:00 UTC = the Worker's 20:00 Algiers time.
    if (path === '/leagues/55/fixtures/x') return nextData({ fixtures: { allMatches: [{ id: '777', status: { utcTime: '2026-11-01T19:00:00Z', finished: true, scoreStr: '2 - 0' } }] } });
    if (path === '/match/777') return nextData({ general: { matchRound: '10' }, content: {
      lineup: { homeTeam: { starters: starters('home') }, awayTeam: { starters: starters('away') } },
      stats: { Periods: { All: { stats: [{ stats: [row('BallPossesion', 49, 51), row('expected_goals', '0.79', '0.52'), row('total_shots', 18, 8), row('ShotsOnTarget', 4, 1), row('touches_opp_box', 36, 11), row('big_chance', 0, 0), row('corners', 13, 4)] }] } } } } });
    throw new Error('Unexpected FotMob request ' + url);
  };
}
function fotmobOptions(match, pages) {
  const f = options({ [match.id]: match });
  const worker = f.options.fetchImpl;
  f.options.statsImpl = createFotmobSource({ fetchImpl: url => String(url).startsWith('https://www.fotmob.com/') ? pages(url) : worker(url), pauseMs: 0, waitImpl: async () => {} });
  return f;
}

test('completes missing statistics from FotMob and names FotMob as their source', async () => {
  const f = fotmobOptions(espnMatch(8), fotmobPages());
  let input;
  f.options.publishImpl = async ({ prefix }) => {
    input = JSON.parse(await fs.readFile(`${prefix}-input.json`, 'utf8'));
    return { ok: true, published: true, id: 'p', url: 'https://korova.blogspot.com/8', title: input.title };
  };
  const result = await runBeyondFootballAuto(f.options);
  assert.equal(result.reason, 'published');
  assert.equal(result.statsProvider, 'fotmob');
  assert.equal(input.match.statsMatchId, '777');
  assert.ok(input.statistics.every(item => item.provider === 'fotmob' && input.sources[item.sourceIndex].url === 'https://www.fotmob.com/match/777'));
  assert.match(input.bodyHtml, /مصدر الإحصائيات:<\/b> <a href="https:\/\/www\.fotmob\.com\/match\/777"/);
  assert.doesNotMatch(input.bodyHtml, /لم تُضف إحصائيات من مزود آخر/);
  assert.equal(validateBeyondFootballArticle(input, { now: NOW }).ok, true);
  input.sources.pop();
  assert.ok(validateBeyondFootballArticle(input, { now: NOW }).errors.some(error => error.code === 'FOTMOB_SOURCE_MISSING'));
});

test('never uses a FotMob page whose line-ups differ from the Worker match', async () => {
  const f = fotmobOptions(espnMatch(9), fotmobPages({ lineup: side => 'other' + side }));
  const result = await runBeyondFootballAuto(f.options);
  assert.equal(result.reason, 'no_eligible_match');
  assert.deepEqual([result.rejected[0].reason, result.rejected[0].stats], ['INSUFFICIENT_MATCH_DATA', 'FOTMOB_PLAYERS_MISMATCH']);
  assert.equal(f.publishCalls.length, 0);
});

test('a blocked FotMob fails the run instead of passing silently', async () => {
  const f = fotmobOptions(espnMatch(10), fotmobPages({ status: 403 }));
  const result = await runBeyondFootballAuto(f.options);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'stats_source_unavailable');
  assert.equal(result.rejected[0].stats, 'FOTMOB_HTTP_403');
  assert.equal(f.publishCalls.length, 0);
});

test('a match already analysed by الأرقام تحكي is not analysed again', async () => {
  const match = espnMatch(11);
  const f = fotmobOptions(match, fotmobPages());
  f.options.listNumbersPostsImpl = async () => ({ posts: [{ content: '<!-- KOROVA_CONTENT_TYPE:numbers_tell;KOROVA_BEYOND_MATCH_ID:11; -->' }] });
  const result = await runBeyondFootballAuto(f.options);
  assert.equal(result.attempted, 0);
  assert.equal(f.publishCalls.length, 0);
});

test('the FotMob check passes on readable pages and reports a block', async () => {
  const options = { fetchImpl: async url => new URL(url).pathname.startsWith('/leagues/')
    ? nextData({ fixtures: { allMatches: [{ id: '5', home: { name: 'A' }, away: { name: 'B' }, status: { utcTime: '2026-11-01T19:00:00Z', finished: true, scoreStr: '2 - 0' } }] } })
    : fotmobPages()('https://www.fotmob.com/match/777'), pauseMs: 0, waitImpl: async () => {} };
  assert.deepEqual(await checkFotmob(options), { matchId: '5', match: 'A 2 - 0 B', statistics: 7 });
  await assert.rejects(checkFotmob({ ...options, fetchImpl: fotmobPages({ status: 403 }) }), /FOTMOB_HTTP_403/);
});
