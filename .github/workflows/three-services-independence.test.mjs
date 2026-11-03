import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const flat = existsSync(path.join(here, 'history-daily.mjs'));
const dirs = {
  history: flat ? here : path.join(here, 'github-history', 'worker'),
  seven: flat ? here : path.join(here, 'seven-content-types'),
  news: flat ? here : path.join(here, 'github-direct-news'),
};
const files = {
  history: ['history-daily.mjs', 'history-articles.mjs', 'history-discovery.mjs'],
  seven: ['seven-types.mjs', 'seven-types-numbers-auto.mjs', 'seven-types-numbers-render.mjs', 'seven-types-numbers-publish.mjs', 'seven-types-numbers-guard.mjs', 'seven-types-numbers.config.json', 'seven-types-numbers-theme.css'],
  news: ['direct-news.mjs'],
};
const workflows = {
  history: 'korova-history.yml',
  seven: 'seven-types.yml',
  news: 'direct-news-workflow.yml',
};
async function source(service, file) {
  return readFile(path.join(dirs[service], file), 'utf8');
}
async function workflow(service) {
  const local = path.join(dirs[service], workflows[service]);
  if (existsSync(local)) return readFile(local, 'utf8');
  return readFile(path.join(dirs[service], '..', '.github', 'workflows', workflows[service]), 'utf8');
}
async function assertStandalone(service, entries) {
  const directory = await mkdtemp(path.join(tmpdir(), `korova-${service}-alone-`));
  try {
    for (const file of files[service]) await copyFile(path.join(dirs[service], file), path.join(directory, file));
    for (const other of Object.keys(files)) {
      if (other === service) continue;
      for (const file of files[other]) assert.equal(existsSync(path.join(directory, file)), false, `${service} must not contain ${file}`);
    }
    const program = entries.map(entry => `await import('./${entry}');`).join('\n');
    const run = spawnSync(process.execPath, ['--input-type=module', '--eval', program], { cwd: directory, encoding: 'utf8', timeout: 30000 });
    assert.equal(run.status, 0, `${service} standalone import failed:\n${run.stderr}\n${run.stdout}`);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('the three runtimes have no cross-service imports, controls or configuration fallbacks', async () => {
  const [history, seven, news, numbersPublisher] = await Promise.all([
    source('history', 'history-daily.mjs'), source('seven', 'seven-types.mjs'), source('news', 'direct-news.mjs'), source('seven', 'seven-types-numbers-publish.mjs'),
  ]);
  assert.doesNotMatch(history, /seven-types\.mjs|direct-news\.mjs|seven-types-numbers|tactics-runner|server\.mjs|KH_NEWS_BLOG_ID|CONTENT_BLOG_ID/);
  assert.doesNotMatch(seven, /history-daily\.mjs|history-articles\.mjs|direct-news\.mjs|tactics-runner|server\.mjs|HISTORY_AI_|HISTORY_BLOG_ID|KH_NEWS_BLOG_ID|NEWS_REQUIRE_LEGACY_PAUSE/);
  assert.doesNotMatch(news, /history-daily|history-articles|seven-types|seven-types-numbers|tactics-|server\.mjs|type=pause|KH_NEWS_OP_KEY|NEWS_REQUIRE_LEGACY_PAUSE|NEWS_LEGACY_WORKER/);
  assert.doesNotMatch(numbersPublisher, /HISTORY_|KH_NEWS|BEYOND_FOOTBALL_BLOG_ID|env\.BLOG_ID/);
  assert.doesNotMatch(seven, /labels\.has\('ما وراء كرة القدم'\)/);
  assert.match(numbersPublisher, /SERIES_LABEL = 'الأرقام تحكي'/);
  assert.match(numbersPublisher, /KOROVA_CONTENT_TYPE:numbers_tell;KOROVA_CONTENT_KEY:numbers_tell:/);
});

test('schedules and concurrency groups are distinct and no job needs another service', async () => {
  const [history, seven, news] = await Promise.all([workflow('history'), workflow('seven'), workflow('news')]);
  const groups = [history, seven, news].map(text => text.match(/^\s*group:\s*([^\s#]+)/m)?.[1]);
  assert.deepEqual(groups, ['korova-history-articles', 'korova-seven-content-types', 'korova-direct-arabic-news']);
  assert.equal(new Set(groups).size, 3);
  for (const text of [history, seven, news]) assert.doesNotMatch(text, /^\s*needs:/m);
  assert.doesNotMatch(history, /seven-types|direct-news|CONTENT_BLOG_ID|NEWS_REQUIRE/);
  assert.doesNotMatch(seven, /history-daily|direct-news|HISTORY_AI_|HISTORY_BLOG_ID|KH_NEWS/);
  assert.doesNotMatch(news, /history-daily|seven-types|KH_NEWS|LEGACY_PAUSE/);
});

test('History loads alone without Seven or News files', async () => {
  await assertStandalone('history', ['history-daily.mjs']);
});

test('Seven and its numbers runtime load alone without History or News files', async () => {
  await assertStandalone('seven', ['seven-types.mjs', 'seven-types-numbers-auto.mjs']);
});

test('News loads alone without History, Seven or a legacy Worker', async () => {
  await assertStandalone('news', ['direct-news.mjs']);
});
