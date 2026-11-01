import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { publishBeyondFootball } from './beyond-football-publish.mjs';
import { beyondFootballConfig } from './beyond-football-guard.mjs';

const ENV = { GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret', GOOGLE_REFRESH_TOKEN: 'test-refresh' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

function validInput() {
  const now = new Date().toISOString();
  const url = 'https://korovasa.hakimziour762.workers.dev/?type=details&matchId=5749735';
  return {
    category: 'match_file', phase: 'post', title: 'يوفنتوس × نابولي: تحليل المباراة بالأرقام',
    question: 'كيف صنع البدلاء الفارق في مباراة قليلة الفرص الواضحة؟',
    bodyHtml: `<article class="kbf">${'تحليل أصلي مبني على بيانات المباراة والأحداث الموثقة. '.repeat(35)}</article>`,
    scope: { mode: 'current', season: beyondFootballConfig.currentSeason, dataAsOf: now },
    sources: [{ type: 'worker', url, retrievedAt: now }],
    claims: [{ kind: 'fact', text: 'فاز يوفنتوس 2-0.', evidence: { sourceIndex: 0, locator: 'match.home_score; match.away_score' } }],
    statistics: [{ name: 'التسديدات — يوفنتوس', value: 18, provider: 'worker', sourceIndex: 0 }],
    match: { matchId: '5749735', home: 'يوفنتوس', away: 'نابولي', homeScore: 2, awayScore: 0, provider: 'worker', statsProvider: 'worker', fetchedAt: now, url, substitutions: [] },
    seo: { description: 'تحليل مباراة يوفنتوس ونابولي بالأرقام ومساهمات البدلاء.', labels: ['ما وراء كرة القدم', 'تحليل مباريات', 'يوفنتوس', 'نابولي'] },
    editorial: { publication: 'manual-review-only' }
  };
}
async function fixture(input = validInput()) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'korova-publish-test-'));
  const prefix = path.join(dir, 'draft');
  await fs.writeFile(`${prefix}-input.json`, JSON.stringify(input));
  await fs.writeFile(`${prefix}-blogger.html`, `<style>.kbf{color:#fff}</style><article class="kbf">${input.bodyHtml}</article>`);
  return { dir, prefix, summaryPath: path.join(dir, 'summary.md') };
}

test('missing Google OAuth environment stops before any network request', async () => {
  const f = await fixture();
  let calls = 0;
  await assert.rejects(publishBeyondFootball({ prefix: f.prefix, env: {}, fetchImpl: async () => { calls += 1; throw new Error('network'); } }), error => error.code === 'GOOGLE_OAUTH_ENV_MISSING');
  assert.equal(calls, 0);
});

test('publishes live with marker, labels, description, and a confirmed URL', async () => {
  const f = await fixture();
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).includes('oauth2.googleapis.com/token')) return json({ access_token: 'token' });
    if (String(url).includes('labels=')) return json({ items: [] });
    if (String(url).includes('isDraft=false')) return json({ id: 'post-1', url: 'https://korova.blogspot.com/2026/11/post-1.html', title: 'منشور' });
    throw new Error('Unexpected URL ' + url);
  };
  const result = await publishBeyondFootball({ prefix: f.prefix, env: ENV, fetchImpl, summaryPath: f.summaryPath });
  assert.equal(result.published, true);
  assert.equal(result.url, 'https://korova.blogspot.com/2026/11/post-1.html');
  const publishCall = calls.find(call => call.url.includes('isDraft=false'));
  const body = JSON.parse(publishCall.options.body);
  assert.match(body.content, /KOROVA_BEYOND_MATCH_ID:5749735;/);
  assert.equal(body.kind, 'blogger#post');
  assert.ok(body.labels.includes('ما وراء كرة القدم'));
  assert.equal(body.searchDescription, undefined);
  assert.ok(result.seoDescription.length >= 20);
  const summary = await fs.readFile(f.summaryPath, 'utf8');
  assert.match(summary, /فتح التدوينة/);
  assert.match(summary, /وصف SEO للنسخ اليدوي/);
  assert.equal(JSON.parse(await fs.readFile(`${f.prefix}-published.json`, 'utf8')).id, 'post-1');
});

test('returns an existing URL without creating a duplicate post', async () => {
  const f = await fixture();
  let publishCalls = 0;
  const fetchImpl = async url => {
    if (String(url).includes('oauth2.googleapis.com/token')) return json({ access_token: 'token' });
    if (String(url).includes('labels=')) return json({ items: [{ id: 'old-post', title: 'موجود', url: 'https://korova.blogspot.com/existing', content: '<!-- KOROVA_BEYOND_MATCH_ID:5749735; -->' }] });
    if (String(url).includes('isDraft=false')) { publishCalls += 1; return json({ id: 'duplicate', url: 'duplicate' }); }
    throw new Error('Unexpected URL ' + url);
  };
  const result = await publishBeyondFootball({ prefix: f.prefix, env: ENV, fetchImpl, summaryPath: f.summaryPath });
  assert.equal(result.alreadyPublished, true);
  assert.equal(result.published, false);
  assert.equal(result.url, 'https://korova.blogspot.com/existing');
  assert.equal(publishCalls, 0);
});

test('editorial guard blocks publishing before OAuth', async () => {
  const input = validInput();
  input.scope.dataAsOf = '2020-01-01T00:00:00.000Z';
  const f = await fixture(input);
  let calls = 0;
  await assert.rejects(publishBeyondFootball({ prefix: f.prefix, env: ENV, fetchImpl: async () => { calls += 1; return json({}); } }), error => error.code === 'EDITORIAL_GUARD_FAILED');
  assert.equal(calls, 0);
});

test('Blogger API failure is reported and never treated as a publication', async () => {
  const f = await fixture();
  const fetchImpl = async url => {
    if (String(url).includes('oauth2.googleapis.com/token')) return json({ access_token: 'token' });
    if (String(url).includes('labels=')) return json({ items: [] });
    return json({ error: { message: 'Publishing rejected for test' } }, 400);
  };
  await assert.rejects(publishBeyondFootball({ prefix: f.prefix, env: ENV, fetchImpl }), error => error.code === 'BLOGGER_PUBLISH_FAILED');
  await assert.rejects(fs.access(`${f.prefix}-published.json`));
});

test('missing Blogger confirmation URL fails explicitly', async () => {
  const f = await fixture();
  const fetchImpl = async url => {
    if (String(url).includes('oauth2.googleapis.com/token')) return json({ access_token: 'token' });
    if (String(url).includes('labels=')) return json({ items: [] });
    return json({ id: 'post-without-url' });
  };
  await assert.rejects(publishBeyondFootball({ prefix: f.prefix, env: ENV, fetchImpl }), error => error.code === 'BLOGGER_CONFIRMATION_MISSING');
});
