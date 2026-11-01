import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBeyondFootballArticle } from './beyond-football-guard.mjs';

const NOW = new Date('2026-11-01T12:00:00Z');
const BODY = 'هذا شرح تكتيكي عربي أصلي يربط كل فكرة بدليل واضح ويشرح حدود القراءة دون اختراع معلومات. '.repeat(12);
const fifaSource = () => ({
  type: 'fifa',
  url: 'https://www.fifatrainingcentre.com/en/fifa-world-cup-2026/tournament-page--fifa-world-cup-2026.php',
  publishedAt: '2026-10-02T09:00:00Z',
  retrievedAt: '2026-11-01T10:00:00Z'
});
const uefaSource = () => ({
  type: 'uefa',
  url: 'https://www.uefa.com/uefachampionsleague/news/02a6-20d7f1dee946-a9e92820d7fc-1000--read-the-official-2025-26-technical-reports/',
  publishedAt: '2026-06-12T09:00:00Z',
  retrievedAt: '2026-11-01T10:00:00Z'
});
const workerSource = (id = '123') => ({
  type: 'worker',
  url: `https://korovasa.hakimziour762.workers.dev/?type=details&matchId=${id}`,
  retrievedAt: '2026-11-01T10:00:00Z'
});
function baseArticle() {
  return {
    category: 'tactics',
    title: 'كيف تخلق الجزائر زيادة عددية في التقدم؟',
    question: 'كيف تتحرك الأظهرة لتوفير خط تمرير إضافي؟',
    bodyHtml: BODY,
    scope: { mode: 'current', season: '2026-2027', dataAsOf: '2026-10-30T12:00:00Z' },
    sources: [fifaSource()],
    claims: [{ kind: 'analysis', text: 'تقدم الظهير يغير زاوية التمرير.', evidence: { sourceIndex: 0, locator: 'Algeria full-back movements' } }],
    statistics: []
  };
}
function historicalArticle() {
  const article = baseArticle();
  article.category = 'algerian_memory';
  article.scope = { mode: 'historical', period: 'كأس العالم 2014', dataAsOf: '2014-07-01T12:00:00Z' };
  return article;
}
function matchArticle() {
  return {
    ...baseArticle(),
    category: 'match_file',
    phase: 'post',
    title: 'ملف المواجهة: ليفربول وأرسنال',
    match: {
      matchId: '123', home: 'ليفربول', away: 'أرسنال', homeScore: 0, awayScore: 1,
      provider: 'worker', statsProvider: 'worker', fetchedAt: '2026-11-01T10:30:00Z',
      url: 'https://korovasa.hakimziour762.workers.dev/?type=details&matchId=123',
      substitutions: [{ minute: '63', playerIn: 'لاعب داخل', playerOut: 'لاعب خارج', team: 'أرسنال' }]
    },
    sources: [workerSource()],
    claims: [{ kind: 'analysis', text: 'تغير شكل الضغط بعد التبديل.', evidence: { sourceIndex: 0, locator: 'substitutions and match events' } }],
    statistics: [{ name: 'possession', value: 55, provider: 'worker', sourceIndex: 0 }]
  };
}
function validate(article) {
  return validateBeyondFootballArticle(article, { now: NOW });
}
function expectCode(article, code) {
  const result = validate(article);
  assert.equal(result.ok, false, `Expected ${code}: ${JSON.stringify(result)}`);
  assert(result.errors.some(error => error.code === code), `Expected ${code}, got ${JSON.stringify(result.errors)}`);
}

test('valid current tactical article passes', () => {
  const result = validate(baseArticle());
  assert.deepEqual(result, { ok: true, errors: [] });
});

test('old season is rejected for current topics', () => {
  const article = baseArticle();
  article.scope.season = '2025-2026';
  expectCode(article, 'STALE_SEASON');
});

test('old data is rejected for current topics', () => {
  const article = baseArticle();
  article.scope.dataAsOf = '2026-08-01T12:00:00Z';
  expectCode(article, 'STALE_DATA');
});

test('future data date is rejected', () => {
  const article = baseArticle();
  article.scope.dataAsOf = '2026-11-02T12:00:00Z';
  expectCode(article, 'DATA_DATE_FUTURE');
});

test('historical article may use old data with a named period', () => {
  assert.equal(validate(historicalArticle()).ok, true);
});

test('historical article must name its period', () => {
  const article = historicalArticle();
  article.scope.period = '';
  expectCode(article, 'HISTORICAL_PERIOD_REQUIRED');
});

test('historical category cannot masquerade as current', () => {
  const article = historicalArticle();
  article.scope.mode = 'current';
  expectCode(article, 'HISTORICAL_MODE_REQUIRED');
});

test('sources must be freshly retrieved', () => {
  const article = baseArticle();
  article.sources[0].retrievedAt = '2026-10-01T10:00:00Z';
  expectCode(article, 'STALE_RETRIEVAL');
});

test('unapproved provider is rejected', () => {
  const article = baseArticle();
  article.sources = [{ type: 'sportmonks_test', url: 'https://docs.sportmonks.com/v3/welcome', retrievedAt: '2026-11-01T10:00:00Z' }];
  expectCode(article, 'SOURCE_NOT_APPROVED');
});

test('wrong source host is rejected', () => {
  const article = baseArticle();
  article.sources[0].url = 'https://example.net/fifa-analysis';
  expectCode(article, 'SOURCE_HOST_REJECTED');
});

test('StatsBomb source must be the official open-data repository', () => {
  const article = baseArticle();
  article.sources = [{ type: 'statsbomb_open', url: 'https://github.com/random-user/random-data', retrievedAt: '2026-11-01T10:00:00Z' }];
  expectCode(article, 'SOURCE_PATH_REJECTED');
});

test('fact and analysis claims need evidence', () => {
  const article = baseArticle();
  article.claims = [{ kind: 'analysis', text: 'استنتاج بلا دليل.' }];
  expectCode(article, 'CLAIM_EVIDENCE_REQUIRED');
});

test('predictions must include a scenario', () => {
  const article = baseArticle();
  article.claims = [{ kind: 'prediction', text: 'الفريق سيفوز.' }];
  expectCode(article, 'PREDICTION_SCENARIO_REQUIRED');
});

test('mixing statistics providers is rejected', () => {
  const article = baseArticle();
  article.sources = [fifaSource(), uefaSource()];
  article.statistics = [
    { name: 'metric-a', value: 1, provider: 'fifa', sourceIndex: 0 },
    { name: 'metric-b', value: 2, provider: 'uefa', sourceIndex: 1 }
  ];
  expectCode(article, 'MIXED_STAT_PROVIDERS');
});

test('valid post-match Worker file with substitution passes', () => {
  const result = validate(matchArticle());
  assert.deepEqual(result, { ok: true, errors: [] });
});

test('match source must match matchId', () => {
  const article = matchArticle();
  article.sources = [workerSource('999')];
  expectCode(article, 'WORKER_SOURCE_MISSING');
});

test('match files reject non-Worker statistics', () => {
  const article = matchArticle();
  article.sources.push(fifaSource());
  article.statistics = [{ name: 'possession', value: 55, provider: 'fifa', sourceIndex: 1 }];
  expectCode(article, 'WORKER_STATS_ONLY');
});

test('post-match file requires Worker score', () => {
  const article = matchArticle();
  delete article.match.homeScore;
  expectCode(article, 'MATCH_SCORE_REQUIRED');
});

test('substitution needs minute, in, out and team', () => {
  const article = matchArticle();
  article.match.substitutions = [{ minute: '63', playerIn: 'داخل', playerOut: '', team: 'أرسنال' }];
  expectCode(article, 'SUBSTITUTION_FIELDS_REQUIRED');
});

test('substitution team must be one of the match teams', () => {
  const article = matchArticle();
  article.match.substitutions[0].team = 'فريق آخر';
  expectCode(article, 'SUBSTITUTION_TEAM_MISMATCH');
});

test('unfinished placeholder content is rejected', () => {
  const article = baseArticle();
  article.bodyHtml = BODY + ' ++[source needed]++';
  expectCode(article, 'PLACEHOLDER_CONTENT');
});

test('metric definitions cannot be used as match data', () => {
  const article = baseArticle();
  article.sources = [{ type: 'opta_definitions', url: 'https://theanalyst.com/articles/opta-football-stats-definitions', retrievedAt: '2026-11-01T10:00:00Z' }];
  article.statistics = [{ name: 'xG', value: 1.2, provider: 'opta_definitions', sourceIndex: 0 }];
  expectCode(article, 'DEFINITIONS_NOT_DATA');
});

test('match URL must use the Worker details endpoint', () => {
  const article = matchArticle();
  article.match.url = 'https://korovasa.hakimziour762.workers.dev/?type=matches&matchId=123';
  expectCode(article, 'MATCH_URL_MISMATCH');
});
