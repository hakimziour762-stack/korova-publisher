import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {
  CONTENT_TYPES,
  AUTOMATED_TYPE_IDS,
  parseRss,
  selectNewsCandidate,
  articleText,
  buildTypeArticle,
  contentKeys,
  runSevenTypes,
} from './seven-types.mjs';

const NOW = new Date('2026-11-02T12:00:00Z');
const sourceText = 'كرة القدم لعبة جماعية تتطلب تنظيمًا واضحًا وقراءة هادئة للمساحات والتحركات والقرارات المتصلة بين اللاعبين في مختلف أطوار اللعب. '.repeat(30);
function aiText() {
  const paragraphs = [
    'ينطلق هذا التحليل من الوقائع المتاحة ويعيد ترتيبها بأسلوب مستقل يشرح الفكرة للقارئ دون إضافة واقعة أو رقم خارج المادة المصدرية.',
    'تظهر الفائدة التكتيكية عندما تترابط التفاصيل الصغيرة بدل قراءتها منفصلة، لذلك تركز الفقرات على العلاقة بين الحركة والقرار والمساحة.',
    'لا تكفي التسمية الشائعة لفهم الموضوع، بل نحتاج إلى توضيح كيفية تطبيقه وما الذي يميزه في السياق الموثق الذي بين أيدينا.',
    'يحافظ هذا الشرح على الفرق بين الواقعة والاستنتاج، ويستخدم الاستنتاج بوصفه قراءة فنية مشروطة بالمعلومات الموجودة لا حقيقة جديدة.',
    'تسمح المقارنة الداخلية للأفكار بإبراز نقاط القوة وحدودها، من دون مبالغة أو أحكام نهائية لا تسندها المادة المتاحة للكاتب.',
    'يبقى الهدف أن يخرج القارئ بفهم عملي واضح ولغة بسيطة، مع مصادر ظاهرة ومنهج يمنع النسخ والحشو والاختلاق.',
  ];
  let output = '## مدخل إلى الفكرة\n';
  for (let i = 0; i < 5; i++) output += paragraphs.map(x => `${x} تتكرر هنا الصياغة لأغراض الاختبار البنيوي فقط مع بقاء المعنى مرتبطًا بالمصدر.`).join('\n') + `\n## قراءة تحليلية إضافية ${i ? 'للموضوع' : 'للفكرة'}\n`;
  return output;
}
function wikiFetcher(url) {
  const u = new URL(String(url));
  const title = u.searchParams.get('titles');
  return Promise.resolve({ query: { pages: { one: { title, extract: sourceText } } } });
}
function builtArticle(typeId = 'tactical_secrets') {
  const labels = Object.fromEntries(CONTENT_TYPES.map(x => [x.id, x.label]));
  return {
    typeId, key: `${typeId}:fixture`, label: labels[typeId], title: 'عنوان اختبار أصلي',
    description: 'وصف تحليلي صالح للاختبار.', topic: 'اختبار', text: aiText(), words: 900,
    sources: [{ title: 'مصدر', url: 'https://example.test/source' }], html: '<article class="kbf">محتوى اختباري</article>',
  };
}

test('all seven requested types are explicit, with four new dedicated generators', () => {
  assert.equal(CONTENT_TYPES.length, 7);
  assert.deepEqual(CONTENT_TYPES.map(x => x.number), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(AUTOMATED_TYPE_IDS, ['tactical_secrets', 'historical_comparisons', 'transfer_analysis', 'future_talents']);
  assert.equal(CONTENT_TYPES.find(x => x.id === 'numbers_tell').owner, 'beyond-football-auto');
  assert.equal(CONTENT_TYPES.find(x => x.id === 'algerian_memory').owner, 'history-daily');
});

test('tactical secrets builds a standalone grounded article, not a match report', async () => {
  const article = await buildTypeArticle('tactical_secrets', { fetchJson: wikiFetcher, generateText: async () => aiText() });
  assert.equal(article.label, 'أسرار التكتيك');
  assert.match(article.title, /الضغط العالي/);
  assert.ok(article.words >= 800);
  assert.equal(article.sources.length, 1);
  assert.match(article.html, /class="kbf"/);
});

test('historical comparison requires two matched source pages', async () => {
  const article = await buildTypeArticle('historical_comparisons', { fetchJson: wikiFetcher, generateText: async () => aiText() });
  assert.equal(article.label, 'المقارنات التاريخية');
  assert.equal(article.sources.length, 2);
  assert.match(article.title, /زيدان ضد إنييستا/);
});

test('fresh news parsing and candidate selection enforce type and age', () => {
  const xml = `<?xml version="1.0"?><rss><channel><item><title><![CDATA[Teenager signs for example club]]></title><link>https://www.theguardian.com/football/example</link><pubDate>Mon, 02 Nov 2026 10:00:00 GMT</pubDate><description>Young academy prospect</description></item><item><title>Old transfer report</title><link>https://www.theguardian.com/football/old</link><pubDate>Mon, 19 Oct 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
  const entries = parseRss(xml);
  assert.equal(entries.length, 2);
  const talent = selectNewsCandidate(entries, 'future_talents', NOW);
  assert.equal(talent.title, 'Teenager signs for example club');
  assert.equal(selectNewsCandidate(entries, 'transfer_analysis', NOW).title, 'Teenager signs for example club');
  assert.equal(selectNewsCandidate([entries[1]], 'transfer_analysis', NOW), null);
  const used = new Set([`future_talents:${createHash('sha256').update(entries[0].url).digest('hex').slice(0, 20)}`]);
  assert.equal(selectNewsCandidate(entries, 'future_talents', NOW, used), null);
});

test('article text keeps paragraphs and removes script noise', () => {
  const text = articleText('<article><script>bad()</script><p>This is a sufficiently long factual paragraph about a football player and his reported move.</p><p>Subscribe now</p></article>');
  assert.match(text, /reported move/);
  assert.doesNotMatch(text, /bad\(\)|Subscribe/i);
});

test('future talents produces an Arabic title from a fresh grounded report', async () => {
  const report = 'https://www.theguardian.com/football/young-player';
  const feed = `<rss><channel><item><title>Teenager prospect impresses after breakthrough</title><link>${report}</link><pubDate>Mon, 02 Nov 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
  const paragraph = 'The young footballer has shown composure and technical quality while coaches continue to manage development carefully according to the report. ';
  const article = await buildTypeArticle('future_talents', {
    now: NOW,
    fetchText: async url => String(url).includes('/rss') ? feed : `<article><p>${paragraph.repeat(30)}</p></article>`,
    generateText: async () => 'TITLE: موهبة شابة تلفت الانتباه بتطورها الفني\n' + aiText(),
  });
  assert.equal(article.title, 'موهبة شابة تلفت الانتباه بتطورها الفني');
  assert.equal(article.label, 'مواهب المستقبل');
  assert.equal(article.sources[0].url, report);
});

test('live run publishes only one article with marker, explicit label and confirmed URL', async () => {
  const calls = [];
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'seven-types-'));
  const summaryPath = path.join(dir, 'summary.md');
  const result = await runSevenTypes({
    publish: true, now: NOW, posts: [], summaryPath,
    buildArticleImpl: async () => builtArticle(),
    blogger: { publish: async article => { calls.push(article); return { id: 'post1', url: 'https://blog.test/post1', title: article.title }; } },
  });
  assert.equal(result.reason, 'published');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].label, 'أسرار التكتيك');
  const summary = await fs.readFile(summaryPath, 'utf8');
  assert.match(summary, /https:\/\/blog.test\/post1/);
});

test('daily limit and duplicate keys stop another build or publication', async () => {
  let builds = 0;
  const posts = [{ title: 'قديم', published: NOW.toISOString(), content: '<!-- KOROVA_CONTENT_TYPE:tactical_secrets;KOROVA_CONTENT_KEY:tactical_secrets:fixture; -->' }];
  const result = await runSevenTypes({ publish: true, now: NOW, posts, blogger: {}, buildArticleImpl: async () => { builds++; return builtArticle(); } });
  assert.equal(result.reason, 'daily_limit');
  assert.equal(builds, 0);
  assert.ok(contentKeys(posts).has('tactical_secrets:fixture'));
});

test('a shared series prefix is not mistaken for a duplicate full title', async () => {
  const result = await runSevenTypes({
    publish: false, now: NOW, typeId: 'tactical_secrets', env: {},
    posts: [{ title: 'أسرار التكتيك: موضوع قديم', content: '' }],
    fetchJson: wikiFetcher, generateText: async () => aiText(),
    writeFileImpl: async () => {},
  });
  assert.equal(result.reason, 'preview');
  assert.match(result.title, /الضغط العالي/);
});

test('an AI or source quota error stops the run without burning more attempts', async () => {
  let builds = 0;
  await assert.rejects(runSevenTypes({
    publish: false, now: NOW, posts: [],
    buildArticleImpl: async () => { builds++; throw new Error('429 quota exceeded'); },
  }), /429 quota/);
  assert.equal(builds, 1);
});

test('a Blogger failure never falls through to a second topic or second POST', async () => {
  let builds = 0;
  await assert.rejects(runSevenTypes({
    publish: true, now: NOW, posts: [],
    buildArticleImpl: async () => { builds++; return builtArticle(); },
    blogger: { publish: async () => { throw new Error('AMBIGUOUS_BLOGGER_FAILURE'); } },
  }), /AMBIGUOUS_BLOGGER_FAILURE/);
  assert.equal(builds, 1);
});

test('preview works without OAuth and writes no Blogger post', async () => {
  let written = '';
  const result = await runSevenTypes({
    publish: false, now: NOW, posts: [], env: {},
    buildArticleImpl: async () => builtArticle('future_talents'),
    writeFileImpl: async (file, html) => { written = html; },
  });
  assert.equal(result.reason, 'preview');
  assert.equal(result.typeId, 'future_talents');
  assert.match(written, /class="kbf"/);
});
