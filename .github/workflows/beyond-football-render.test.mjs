import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeMatch, renderMatchArticle } from './beyond-football-render.mjs';
import { beyondFootballConfig, validateBeyondFootballArticle } from './beyond-football-guard.mjs';

const stat = (type_en, home, away) => ({ type: type_en, type_en, home: String(home), away: String(away) });
const NOW = new Date('2026-11-02T00:00:00.000Z');
const RETRIEVED = '2026-11-01T22:00:00.000Z';

function matchFixture() {
  return {
    id: '1001', event_key: '1001', date: '2026-11-01', status: 'finished', status_ar: 'انتهت',
    home: 'الفريق الأيمن', away: 'الفريق الأيسر', home_score: 2, away_score: 0,
    home_logo: 'https://images.fotmob.com/home.png', away_logo: 'https://images.fotmob.com/away.png',
    league_name: 'دوري الاختبار', round: '10', home_formation: '4-4-2', away_formation: '4-3-3',
    statistics: [
      stat('Ball possession', 49, 51), stat('Expected goals (xG)', 0.79, 0.52),
      stat('Total shots', 18, 8), stat('Shots on target', 4, 1),
      stat('Touches in opposition box', 36, 11), stat('Big chances', 0, 0),
      stat('Big chances missed', 0, 0), stat('Shots inside box', 9, 6),
      stat('Shots outside box', 9, 2), stat('Corners', 13, 4),
      stat('Accurate passes', '372 (84%)', '420 (87%)')
    ],
    goalscorers: [], cards: [], substitutes: []
  };
}
function render(match) {
  return renderMatchArticle(match, { retrievedAt: RETRIEVED, now: NOW });
}

test('rejects a match without core statistics instead of writing an event summary', async () => {
  const match = matchFixture();
  match.statistics = [];
  const analysis = analyzeMatch(match);
  assert.equal(analysis.eligible, false);
  assert.equal(analysis.code, 'INSUFFICIENT_MATCH_DATA');
  await assert.rejects(render(match), error => error.code === 'INSUFFICIENT_MATCH_DATA');
});

test('selects bench angle and calculates each substitute contribution', async () => {
  const match = matchFixture();
  match.goalscorers = [
    { time: '70', home_scorer: 'الأساسي', home_assist: 'البديل صانع', away_scorer: '', away_assist: '', score: '1 - 0' },
    { time: '87', home_scorer: 'البديل هداف', home_assist: 'البديل أخير', away_scorer: '', away_assist: '', score: '2 - 0' }
  ];
  match.substitutes = [
    { time: '59', home_scorer: { in: 'البديل صانع', out: 'خارج 1' }, away_scorer: '' },
    { time: '72', home_scorer: { in: 'البديل هداف', out: 'الأساسي' }, away_scorer: '' },
    { time: '83', home_scorer: { in: 'البديل أخير', out: 'خارج 2' }, away_scorer: '' }
  ];
  const analysis = analyzeMatch(match);
  assert.equal(analysis.angle, 'bench');
  assert.equal(analysis.contributions.length, 3);
  assert.deepEqual(analysis.contributions.map(item => item.delta), [11, 15, 4]);
  const output = await render(match);
  assert.match(output.article, /بعد 4 دقائق من دخوله/);
  assert.match(output.article, /id="bench"/);
  assert.equal(output.input.match.substitutions.length, 3);
  assert.equal(validateBeyondFootballArticle(output.input, { now: NOW }).ok, true);
});

test('selects efficiency when the winner has a large xG deficit', async () => {
  const match = matchFixture();
  match.home_score = 3; match.away_score = 1;
  match.statistics = match.statistics.map(item => {
    if (item.type_en === 'Expected goals (xG)') return stat(item.type_en, 0.66, 1.78);
    if (item.type_en === 'Total shots') return stat(item.type_en, 7, 19);
    if (item.type_en === 'Big chances') return stat(item.type_en, 2, 4);
    return item;
  });
  const analysis = analyzeMatch(match);
  assert.equal(analysis.angle, 'efficiency');
  const output = await render(match);
  assert.match(output.input.title, /رغم تفوق/);
  assert.match(output.article, /0\.66/);
  assert.match(output.article, /1\.78/);
});

test('selects wasted-chances angle when volume does not produce a win', async () => {
  const match = matchFixture();
  match.home_score = 0; match.away_score = 1;
  match.statistics = match.statistics.map(item => {
    if (item.type_en === 'Expected goals (xG)') return stat(item.type_en, 1.64, 1.0);
    if (item.type_en === 'Total shots') return stat(item.type_en, 21, 7);
    if (item.type_en === 'Big chances missed') return stat(item.type_en, 5, 3);
    return item;
  });
  const analysis = analyzeMatch(match);
  assert.equal(analysis.angle, 'wasted');
  const output = await render(match);
  assert.match(output.article, /أضاع <strong>5 فرص محققة/);
});

test('omits optional modules and prose when their evidence is absent', async () => {
  const match = matchFixture();
  match.statistics = match.statistics.filter(item => item.type_en !== 'Accurate passes');
  const output = await render(match);
  assert.doesNotMatch(output.article, /id="bench"/);
  assert.doesNotMatch(output.article, /id="discipline"/);
  assert.doesNotMatch(output.article, /تمريرة دقيقة/);
  assert.equal(output.input.match.substitutions.length, 0);
});

test('keeps home and away scores attached to the correct teams', async () => {
  const match = matchFixture();
  match.home_score = 0; match.away_score = 1;
  const output = await render(match);
  const homeBlock = output.article.match(/<div class="team"><img[\s\S]*?<\/div><div class="score-mid">/)[0];
  const awayBlock = output.article.match(/<div class="team away"><img[\s\S]*?<\/div><\/section>/)[0];
  assert.match(homeBlock, new RegExp(`${match.home}[\\s\\S]*>0<\/strong>`));
  assert.match(awayBlock, new RegExp(`${match.away}[\\s\\S]*>1<\/strong>`));
});

test('uses the configured season and manual-review publication mode', async () => {
  const output = await render(matchFixture());
  assert.equal(output.input.scope.season, beyondFootballConfig.currentSeason);
  assert.equal(output.input.editorial.publication, 'manual-review-only');
  assert.match(output.fragment, /Blogger HTML view/);
  assert.doesNotMatch(output.fragment, /Blogger POST|cron|schedule:/i);
});

test('red-card context uses correct Arabic goal count and does not claim causation', async () => {
  const match = matchFixture();
  match.goalscorers = [
    { time: '70', home_scorer: 'هداف 1', home_assist: '', away_scorer: '', away_assist: '', score: '1 - 0' },
    { time: '87', home_scorer: 'هداف 2', home_assist: '', away_scorer: '', away_assist: '', score: '2 - 0' }
  ];
  match.cards = [{ time: '75', home_fault: '', away_fault: 'مطرود الضيوف', card: 'red card' }];
  const output = await render(match);
  assert.match(output.article, /جاء بعد هذه البطاقة هدف واحد/);
  assert.match(output.article, /لا يثبت أنها سببه الوحيد/);
  assert.match(output.article, /النتيجة قبل الطرد: الفريق الأيمن 1 — 0 الفريق الأيسر/);
});

test('counts unique substitute players in bench title when one player records two contributions', async () => {
  const match = matchFixture();
  match.goalscorers = [
    { time: '76', home_scorer: 'البديل الهداف', home_assist: 'البديل الصانع', away_scorer: '', away_assist: '', score: '1 - 0' },
    { time: '80', home_scorer: 'البديل الهداف', home_assist: 'البديل الثالث', away_scorer: '', away_assist: '', score: '2 - 0' }
  ];
  match.substitutes = [
    { time: '58', home_scorer: { in: 'البديل الهداف', out: 'خارج 1' }, away_scorer: '' },
    { time: '58', home_scorer: { in: 'البديل الصانع', out: 'خارج 2' }, away_scorer: '' },
    { time: '58', home_scorer: { in: 'البديل الثالث', out: 'خارج 3' }, away_scorer: '' }
  ];
  const output = await render(match);
  assert.equal(output.input.analysis?.contributions?.length ?? analyzeMatch(match).contributions.length, 4);
  assert.match(output.input.title, /ثلاثة بدلاء/);
  assert.doesNotMatch(output.input.title, /أربعة بدلاء/);
});
