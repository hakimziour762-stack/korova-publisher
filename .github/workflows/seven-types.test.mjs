import { comparisonPool } from './seven-comparison-pool.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { runBeyondFootballAuto as runNumbers } from './seven-types-numbers-auto.mjs';
import {
  CONTENT_TYPES, AUTOMATED_TYPE_IDS, DAILY_TYPE_IDS, CURATED_TOPICS, postTypeIds, isMatchGoalAccountingWrong,
  parseRss, selectNewsCandidate, classifyTransferReport, articleText, buildTypeArticle,
  contentKeys, runSevenTypes, validateGroundedText, listAllBloggerPosts, extractOgImage, generateAiText,
} from './seven-types.mjs';

const NOW = new Date('2026-11-02T12:00:00Z');
const keyHash = value => createHash('sha256').update(String(value)).digest('hex').slice(0, 20);
const sourceText = 'كرة القدم لعبة جماعية تتطلب تنظيمًا واضحًا وقراءة هادئة للمساحات والتحركات والقرارات المتصلة بين اللاعبين في مختلف أطوار اللعب مع شرح مستفيض للسياق والوقائع والتفاصيل الفنية. '.repeat(30);
function aiText() {
  return `## مدخل واضح
ينطلق هذا التحليل من الوقائع المتاحة ويعيد ترتيبها بأسلوب مستقل يشرح الفكرة للقارئ دون إضافة واقعة أو رقم خارج المادة المصدرية، مع التركيز على المعنى العملي بدل السرد العام.
## قراءة التفاصيل
تظهر الفائدة التكتيكية عندما تترابط التفاصيل الصغيرة بدل قراءتها منفصلة، لذلك تركز الفقرات على العلاقة بين الحركة والقرار والمساحة وما يمكن استنتاجه من السياق الموثق.
لا تكفي التسمية الشائعة لفهم الموضوع، بل نحتاج إلى توضيح كيفية تطبيقه وما الذي يميزه، مع بقاء الحدود واضحة بين ما ورد في المصدر وما يقدمه التحليل.
## الخلاصة
يحافظ هذا الشرح على الفرق بين الواقعة والاستنتاج، ويستخدم الاستنتاج بوصفه قراءة فنية مشروطة بالمعلومات الموجودة لا حقيقة جديدة أو ادعاء لا يمكن التحقق منه.
يبقى الهدف أن يخرج القارئ بفهم عملي واضح ولغة بسيطة ومصادر ظاهرة، من دون مبالغة أو أحكام نهائية أو حشو لمجرد زيادة طول المقال.`;
}
function officialFetcher(calls) {
  return async url => { calls?.push(String(url)); return `<article><p>${sourceText}</p><p>${sourceText}</p></article>`; };
}
function archiveFetcher() {
  const trainingArticle = 'https://www.fifatrainingcentre.com/en/game/game-analysis/new-pressing-principles.php';
  const fifaUrls = [
    'https://inside.fifa.com/news/zidane-the-players-believe-in-my-message',
    'https://inside.fifa.com/news/iniesta-inspired-dimas-out-to-defend-pride',
    'https://inside.fifa.com/news/zidane-human-rights-fan-visit-world-cup',
    'https://inside.fifa.com/news/zidane-legend-career-record',
    'https://inside.fifa.com/news/iniesta-career-record-greatest-moments',
    'https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/countdown-to-the-historic-final',
    'https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/classic-final-comeback-story',
  ];
  const pages = new Map([
    ['https://www.fifatrainingcentre.com/en/', `<a href="${trainingArticle}">Pressing</a>`],
    ['https://inside.fifa.com/sitemaps/sitemapindex', '<sitemapindex><sitemap><loc>https://inside.fifa.com/sitemaps/articles/0</loc></sitemap></sitemapindex>'],
    ['https://inside.fifa.com/sitemaps/articles/0', `<urlset>${fifaUrls.map(url => `<url><loc>${url}</loc></url>`).join('')}</urlset>`],
  ]);
  return async url => {
    const value = String(url);
    if (pages.has(value)) return pages.get(value);
    if (value.startsWith('https://www.cafonline.com/umbraco/api/Article/News')) return JSON.stringify({ items: [{ title: 'Madjer backs Portugal to defend their beach soccer title', description: 'A beach soccer preview', date: '2020-01-02T00:00:00Z', url: '/news/madjer-backs-portugal-beach-soccer-title/' }, { title: 'Algeria historic champions recall their title', description: 'A retrospective on Algerian football history', date: '2020-01-01T00:00:00Z', url: '/caf-africa-cup-of-nations/news/algeria-historic-champions-recall/' }], totalPagesCount: 1 });
    if (/fifatrainingcentre\.com\/en\/(?:game|practice|resources)\/.+\.php$/.test(value) && !value.includes('new-pressing-principles')) return '';
    if (/^(?:https:\/\/inside\.fifa\.com|https:\/\/www\.cafonline\.com|https:\/\/www\.fifatrainingcentre\.com)\//.test(value)) return `<article><h1>Official archive source</h1><p>${sourceText}</p><p>${sourceText}</p></article>`;
    throw new Error(`Unexpected test URL: ${value}`);
  };
}
function builtArticle(typeId = 'tactical_secrets') {
  const labels = Object.fromEntries(CONTENT_TYPES.map(x => [x.id, x.label]));
  return { typeId, key: `${typeId}:fixture`, label: labels[typeId], title: 'عنوان اختبار أصلي', description: 'وصف تحليلي صالح للاختبار.', topic: 'اختبار', text: aiText(), words: 220, status: typeId === 'transfer_analysis' ? 'تقرير إعلامي' : '', sources: [{ title: 'مصدر', url: 'https://example.test/source' }], html: '<article class="kbf">محتوى اختباري</article>' };
}

test('all seven types are explicit, and six builders no longer depend on legacy History', async () => {
  assert.equal(CONTENT_TYPES.length, 7);
  assert.deepEqual(CONTENT_TYPES.map(x => x.number), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(AUTOMATED_TYPE_IDS, ['tactical_secrets', 'historical_comparisons', 'transfer_analysis', 'unforgettable_stories', 'algerian_memory', 'future_talents']);
  assert.equal(DAILY_TYPE_IDS.length, 7);
  assert.equal(CONTENT_TYPES.find(x => x.id === 'numbers_tell').owner, 'seven-types-numbers-auto');
  assert.equal(CONTENT_TYPES.find(x => x.id === 'algerian_memory').owner, 'seven-types');
  assert.deepEqual(postTypeIds({ labels: ['قصص كروية غريبة'] }), []);
  assert.deepEqual(postTypeIds({ labels: ['شبيبة القبائل'] }), []);
  assert.deepEqual(postTypeIds({ labels: ['ما وراء كرة القدم'] }), []);
  const source = await fs.readFile(new URL('./seven-types.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /wikipedia\.org|history-articles\.mjs|history-daily\.mjs/i);
});

test('official tactical sources build a concise complete article without an 800-word floor', async () => {
  const calls = [];
  const article = await buildTypeArticle('tactical_secrets', { fetchText: officialFetcher(calls), generateText: async () => aiText() });
  assert.equal(article.label, 'أسرار التكتيك');
  assert.match(article.title, /الضغط العالي/);
  assert.ok(article.words > 100 && article.words < 400);
  assert.equal(article.sources.length, 2);
  assert.ok(calls.every(url => /fifatrainingcentre\.com/.test(url)));
  assert.ok(article.sources.every(source => source.role.includes('رسمي')));
  assert.match(article.html, /تاريخ المراجعة/);
  assert.match(article.html, /family=Cairo:wght@400;500;600;700;800/);
  assert.match(article.html, /font-family:'Cairo','Segoe UI',Tahoma,Arial,sans-serif/);
  assert.match(article.html, /class="kbf"/);
});

test('historical comparison uses two official FIFA sources', async () => {
  const calls = [];
  const article = await buildTypeArticle('historical_comparisons', { fetchText: officialFetcher(calls), generateText: async () => aiText() });
  assert.equal(article.label, 'المقارنات التاريخية');
  assert.equal(article.sources.length, 2);
  assert.match(article.title, /زيدان وإنييستا/);
  assert.ok(calls.every(url => /inside\.fifa\.com/.test(url)));
});

test('unforgettable stories and Algerian memory use their own official sources', async () => {
  for (const [typeId, label, host] of [['unforgettable_stories', 'قصص لا تُنسى', 'inside.fifa.com'], ['algerian_memory', 'ذاكرة الكرة الجزائرية', 'inside.fifa.com']]) {
    const calls = [];
    const article = await buildTypeArticle(typeId, { fetchText: officialFetcher(calls), generateText: async () => aiText() });
    assert.equal(article.label, label);
    assert.equal(article.sources.length, 2);
    assert.ok(calls.every(url => url.includes(host)));
    assert.equal(article.typeId, typeId);
  }
});

test('all four curated series continue into unique official-archive materials after their short lists are used', async () => {
  const titles = { tactical_secrets: 'قراءة تكتيكية جديدة من الأرشيف الرسمي', historical_comparisons: 'مقارنة تاريخية جديدة من مصدرين رسميين', unforgettable_stories: 'قصة كروية جديدة من الأرشيف الرسمي', algerian_memory: 'ذاكرة جزائرية جديدة من الأرشيف الرسمي' };
  for (const typeId of ['tactical_secrets', 'historical_comparisons', 'unforgettable_stories', 'algerian_memory']) {
    const usedKeys = new Set((CURATED_TOPICS[typeId] || []).map(topic => `${typeId}:${topic.id}`));
    const article = await buildTypeArticle(typeId, { now: NOW, archiveCache: {}, fetchText: archiveFetcher(), generateText: async () => `TITLE: ${titles[typeId]}\n${aiText()}` }, usedKeys, new Set());
    assert.ok(article.key.startsWith(`${typeId}:archive-`));
    assert.equal(article.title, titles[typeId]);
    assert.equal(article.sources.length, typeId === 'historical_comparisons' ? 2 : 1);
    if (typeId === 'historical_comparisons') assert.deepEqual(article.sources.map(source => source.url), ['https://inside.fifa.com/news/zidane-legend-career-record', 'https://inside.fifa.com/news/iniesta-career-record-greatest-moments']);
    if (typeId === 'algerian_memory') assert.match(article.sources[0].url, /algeria-historic-champions-recall/);
    assert.ok(article.sources.every(source => !/wikipedia/i.test(source.url)));
  }
});

test('archive candidate pools are not truncated at eight, fourteen or one hundred twenty', async () => {
  const articleHtml = `<article><p>${sourceText}</p><p>${sourceText}</p></article>`;
  const fetchForUrls = urls => async value => {
    const url = String(value);
    if (url === 'https://inside.fifa.com/sitemaps/sitemapindex') return '<sitemapindex><sitemap><loc>https://inside.fifa.com/sitemaps/articles/0</loc></sitemap></sitemapindex>';
    if (url === 'https://inside.fifa.com/sitemaps/articles/0') return `<urlset>${urls.map(item => `<url><loc>${item}</loc></url>`).join('')}</urlset>`;
    if (url.startsWith('https://www.cafonline.com/umbraco/api/')) return JSON.stringify({ items: [], totalPagesCount: 1 });
    return articleHtml;
  };
  const stories = Array.from({ length: 121 }, (_, index) => `https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/classic-story-${index + 1}`);
  const storyUsed = new Set(CURATED_TOPICS.unforgettable_stories.map(topic => `unforgettable_stories:${topic.id}`));
  for (const url of stories.slice(0, 120)) storyUsed.add(`unforgettable_stories:archive-${keyHash(url)}`);
  const story = await buildTypeArticle('unforgettable_stories', { now: NOW, archiveCache: {}, fetchText: fetchForUrls(stories), generateText: async () => 'TITLE: قصة جديدة بعد كل المواد السابقة\n' + aiText() }, storyUsed, new Set());
  assert.equal(story.sources[0].url, stories[120]);

  const left = Array.from({ length: 15 }, (_, index) => `https://inside.fifa.com/news/zidane-career-record-${index + 1}`);
  const right = 'https://inside.fifa.com/news/iniesta-history-record';
  const comparisonUsed = new Set(CURATED_TOPICS.historical_comparisons.map(topic => `historical_comparisons:${topic.id}`));
  for (const url of left.slice(0, 14)) comparisonUsed.add(`historical_comparisons:archive-${keyHash(`${url}|${right}`)}`);
  const comparison = await buildTypeArticle('historical_comparisons', { now: NOW, archiveCache: {}, fetchText: fetchForUrls([...left, right]), generateText: async () => 'TITLE: مقارنة جديدة بعد كل التركيبات السابقة\n' + aiText() }, comparisonUsed, new Set());
  assert.equal(comparison.sources[0].url, left[14]);
});

test('CAF archive follows pages beyond forty when a valid Algerian source is there', async () => {
  const requested = [];
  const article = await buildTypeArticle('algerian_memory', { now: NOW, archiveCache: {}, fetchText: async value => {
    const url = new URL(String(value));
    if (url.href === 'https://inside.fifa.com/sitemaps/sitemapindex') return '<sitemapindex><sitemap><loc>https://inside.fifa.com/sitemaps/articles/0</loc></sitemap></sitemapindex>';
    if (url.href === 'https://inside.fifa.com/sitemaps/articles/0') return '<urlset></urlset>';
    if (url.pathname === '/umbraco/api/Article/News') {
      const page = Number(url.searchParams.get('pageNumber')); requested.push(page);
      return JSON.stringify({ items: page === 41 ? [{ title: 'Algeria historic champions recall their title', description: 'Algerian football history', date: '2020-01-01T00:00:00Z', url: '/caf-africa-cup-of-nations/news/algeria-historic-champions-recall/' }] : [], totalPagesCount: 41 });
    }
    return `<article><p>${sourceText}</p><p>${sourceText}</p></article>`;
  }, generateText: async () => 'TITLE: ذاكرة جزائرية من صفحة بعيدة في الأرشيف\n' + aiText() }, new Set(CURATED_TOPICS.algerian_memory.map(topic => `algerian_memory:${topic.id}`)), new Set());
  assert.match(article.sources[0].url, /algeria-historic-champions-recall/);
  assert.ok(requested.includes(41));
});

test('fresh news parsing and candidate selection enforce type and age', () => {
  const xml = `<?xml version="1.0"?><rss><channel><item><title><![CDATA[Teenager signs for example club]]></title><link>https://www.theguardian.com/football/example</link><pubDate>Mon, 02 Nov 2026 10:00:00 GMT</pubDate><description>Young academy prospect</description></item><item><title>Old transfer report</title><link>https://www.theguardian.com/football/old</link><pubDate>Mon, 19 Oct 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
  const entries = parseRss(xml);
  assert.equal(entries.length, 2);
  assert.equal(selectNewsCandidate(entries, 'future_talents', NOW).title, 'Teenager signs for example club');
  assert.equal(selectNewsCandidate(entries, 'transfer_analysis', NOW).title, 'Teenager signs for example club');
  assert.equal(selectNewsCandidate([entries[1]], 'transfer_analysis', NOW), null);
  const used = new Set([`future_talents:${createHash('sha256').update(entries[0].url).digest('hex').slice(0, 20)}`]);
  assert.equal(selectNewsCandidate(entries, 'future_talents', NOW, used), null);
});

test('article text keeps factual paragraphs and removes script and subscription noise', () => {
  const text = articleText('<article><script>bad()</script><p>This is a sufficiently long factual paragraph about a football player and his reported move.</p><p>Subscribe now to our newsletter</p></article>');
  assert.match(text, /reported move/);
  assert.doesNotMatch(text, /bad\(\)|Subscribe/i);
});

test('future talents produces an Arabic title from a fresh grounded report', async () => {
  const report = 'https://www.theguardian.com/football/young-player';
  const feed = `<rss><channel><item><title>Teenager prospect impresses after breakthrough</title><link>${report}</link><pubDate>Mon, 02 Nov 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
  const paragraph = 'The young footballer has shown composure and technical quality since 2019 while coaches continue to manage development carefully according to the report. ';
  const article = await buildTypeArticle('future_talents', { now: NOW, fetchText: async url => String(url).includes('/rss') ? feed : `<article><p>${paragraph.repeat(30)}</p></article>`, generateText: async () => 'TITLE: موهبة شابة تلفت الانتباه بتطورها الفني منذ 2019\n' + aiText() });
  assert.equal(article.title, 'موهبة شابة تلفت الانتباه بتطورها الفني منذ 2019');
  assert.equal(article.label, 'مواهب المستقبل');
  assert.equal(article.sources[0].url, report);
  assert.equal(article.sources[0].role, 'تقرير إعلامي');
});

test('transfer status distinguishes official announcements, negotiations and media reports', () => {
  assert.equal(classifyTransferReport({ title: 'Club confirms defender signs new contract' }, { official: true }), 'رسمي');
  assert.equal(classifyTransferReport({ title: 'Club in talks over forward' }), 'مفاوضات');
  assert.equal(classifyTransferReport({ title: 'Club signs forward, according to report' }), 'تقرير إعلامي');
});

test('transfer analysis remains visibly a media report, never an official confirmation', async () => {
  const report = 'https://www.theguardian.com/football/transfer-report';
  const feed = `<rss><channel><item><title>Club linked with transfer bid for forward</title><link>${report}</link><pubDate>Mon, 02 Nov 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
  const paragraph = 'The report says a club is considering an offer while no agreement or official announcement has been published by either team. ';
  const article = await buildTypeArticle('transfer_analysis', { now: NOW, fetchText: async url => String(url).includes('/rss') ? feed : `<article><p>${paragraph.repeat(30)}</p></article>`, generateText: async () => 'TITLE: تقرير انتقال يحتاج إلى قراءة هادئة قبل الحكم\n' + aiText() });
  assert.equal(article.status, 'تقرير إعلامي');
  assert.match(article.html, /تقرير إعلامي/);
  assert.doesNotMatch(article.html, /انتقال رسمي/);
});

test('news builder continues past three unusable reports to the next eligible source', async () => {
  const reports = [1, 2, 3, 4].map(index => `https://www.theguardian.com/football/talent-report-${index}`);
  const feed = `<rss><channel>${reports.map((url, index) => `<item><title>Teenager prospect breakthrough ${String.fromCharCode(65 + index)}</title><link>${url}</link><pubDate>Mon, 02 Nov 2026 0${9 - index}:00:00 GMT</pubDate></item>`).join('')}</channel></rss>`;
  let generations = 0;
  const article = await buildTypeArticle('future_talents', { now: NOW, fetchText: async url => { const value = String(url); if (value.includes('/rss')) return feed; if (value === reports[3]) return `<article><p>${'A sufficiently detailed youth football report with verified development context and careful coaching observations. '.repeat(35)}</p></article>`; return '<article><p>Short unusable source.</p></article>'; }, generateText: async () => { generations++; return 'TITLE: موهبة شابة في قراءة جديدة من تقرير صالح\n' + aiText(); } });
  assert.equal(article.sources[0].url, reports[3]);
  assert.equal(generations, 1);
});

test('number and copied-phrase guards remain active after removing the length floor', () => {
  assert.equal(validateGroundedText(aiText(), sourceText).ok, true);
  assert.equal(validateGroundedText(aiText() + '\nالرقم الجديد 937.', sourceText).ok, false);
  const copied = sourceText.split(/\s+/).slice(0, 18).join(' ');
  assert.equal(validateGroundedText(aiText() + '\n' + copied, sourceText).ok, false);
});

test('Blogger memory follows every page instead of forgetting posts after two pages', async () => {
  const calls = [];
  const pages = new Map([
    ['LIVE:', { items: [{ id: 'one' }], nextPageToken: 'next-a' }],
    ['LIVE:next-a', { items: [{ id: 'two' }], nextPageToken: 'next-b' }],
    ['LIVE:next-b', { items: [{ id: 'three' }] }],
    ['DRAFT:', { items: [{ id: 'draft' }] }],
  ]);
  const posts = await listAllBloggerPosts(async (status, token) => { const key = `${status}:${token}`; calls.push(key); return pages.get(key); });
  assert.deepEqual(posts.map(post => post.id), ['one', 'two', 'three', 'draft']);
  assert.deepEqual(calls, ['LIVE:', 'LIVE:next-a', 'LIVE:next-b', 'DRAFT:']);
});

test('a requested live type publishes one article with explicit label and confirmed URL', async () => {
  const calls = [], dir = await fs.mkdtemp(path.join(os.tmpdir(), 'seven-types-')), summaryPath = path.join(dir, 'summary.md');
  const result = await runSevenTypes({ publish: true, now: NOW, posts: [], summaryPath, typeId: 'tactical_secrets', buildArticleImpl: async () => builtArticle(), blogger: { publish: async article => { calls.push(article); return { id: 'post1', url: 'https://blog.test/post1', title: article.title }; } } });
  assert.equal(result.published, 1);
  assert.equal(result.results[0].reason, 'published');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].label, 'أسرار التكتيك');
  assert.match(await fs.readFile(summaryPath, 'utf8'), /https:\/\/blog.test\/post1/);
});

test('auto mode publishes one article for every one of the seven types', async () => {
  const bloggerCalls = [], beyondCalls = [];
  const result = await runSevenTypes({ publish: true, now: NOW, posts: [], buildArticleImpl: async typeId => builtArticle(typeId), env: { SEVEN_NUMBERS_LIVE: 'true' }, runNumbersImpl: async () => { beyondCalls.push('run'); return { reason: 'published', published: 1, title: 'مقال الأرقام', url: 'https://blog.test/numbers', seoDescription: 'وصف' }; }, blogger: { publish: async article => { bloggerCalls.push(article.typeId); return { id: article.typeId, url: `https://blog.test/${article.typeId}`, title: article.title }; } } });
  assert.equal(result.published, 7);
  assert.equal(bloggerCalls.length, 6);
  assert.equal(beyondCalls.length, 1);
  assert.equal(new Set(result.results.filter(x => x.reason === 'published').map(x => x.typeId)).size, 7);
});

test('daily coverage is per type: a covered type stops, the others may continue', async () => {
  let builds = 0;
  const posts = [{ title: 'قديم', published: NOW.toISOString(), content: '<!-- KOROVA_CONTENT_TYPE:tactical_secrets;KOROVA_CONTENT_KEY:tactical_secrets:fixture; -->' }];
  const coveredOnly = await runSevenTypes({ publish: true, now: NOW, posts, typeId: 'tactical_secrets', blogger: {}, buildArticleImpl: async () => { builds++; return builtArticle(); } });
  assert.equal(coveredOnly.published, 0);
  assert.equal(coveredOnly.results[0].reason, 'already_covered');
  assert.equal(builds, 0);
  assert.ok(contentKeys(posts).has('tactical_secrets:fixture'));
  const rest = await runSevenTypes({ publish: true, now: NOW, posts, buildArticleImpl: async typeId => { builds++; return builtArticle(typeId); }, env: { SEVEN_NUMBERS_LIVE: 'true' }, runNumbersImpl: async () => ({ reason: 'published', published: 1, title: 'أرقام', url: 'https://blog.test/numbers' }), blogger: { publish: async article => ({ id: article.typeId, url: `https://blog.test/${article.typeId}`, title: article.title }) } });
  assert.equal(rest.published, 6);
  assert.equal(rest.results[0].reason, 'already_covered');
});

test('a shared series prefix is not mistaken for a duplicate full title', async () => {
  const result = await runSevenTypes({ publish: false, now: NOW, typeId: 'tactical_secrets', env: {}, posts: [{ title: 'أسرار التكتيك: موضوع قديم', content: '' }], fetchText: officialFetcher(), generateText: async () => aiText(), writeFileImpl: async () => {} });
  assert.equal(result.results[0].reason, 'preview');
  assert.match(result.results[0].title, /الضغط العالي/);
});

test('an AI or source quota error stops the run without burning more attempts', async () => {
  let builds = 0;
  await assert.rejects(runSevenTypes({ publish: false, now: NOW, posts: [], env: {}, typeId: 'tactical_secrets', buildArticleImpl: async () => { builds++; throw new Error('429 quota exceeded'); } }), /429 quota/);
  assert.equal(builds, 1);
});

test('a Blogger failure never falls through to a second topic or second POST', async () => {
  let builds = 0;
  await assert.rejects(runSevenTypes({ publish: true, now: NOW, posts: [], typeId: 'tactical_secrets', buildArticleImpl: async () => { builds++; return builtArticle(); }, blogger: { publish: async () => { throw new Error('AMBIGUOUS_BLOGGER_FAILURE'); } } }), /AMBIGUOUS_BLOGGER_FAILURE/);
  assert.equal(builds, 1);
});

test('preview works without OAuth and writes no Blogger post', async () => {
  let written = '';
  const result = await runSevenTypes({ publish: false, now: NOW, posts: [], env: {}, typeId: 'future_talents', buildArticleImpl: async () => builtArticle('future_talents'), writeFileImpl: async (file, html) => { written = html; } });
  assert.equal(result.results[0].reason, 'preview');
  assert.equal(result.results[0].typeId, 'future_talents');
  assert.match(written, /class="kbf"/);
});

const stat = (type_en, home, away) => ({ type: type_en, type_en, home: String(home), away: String(away) });

function strongNumbersFixture(id, home = 'يوفنتوس', away = 'نابولي') {
  return {
    id: String(id), event_key: String(id), date: '2026-11-01', time: '2026-11-01T20:00', status: 'finished', status_text: 'FT', status_ar: 'انتهت',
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

test('numbers live remains opt-in and prior Beyond Football posts do not count as Numbers coverage', async () => {
  const posts = [{ published: NOW.toISOString(), labels: ['ما وراء كرة القدم'], content: 'KOROVA_BEYOND_MATCH_ID:42;' }];
  const result = await runSevenTypes({ env: {}, publish: true, now: NOW, posts, typeId: 'numbers_tell', blogger: {}, runNumbersImpl: async () => assert.fail('must not invoke live') });
  assert.equal(result.results[0].reason,'numbers_live_disabled');
  assert.deepEqual(postTypeIds({labels:['الأرقام تحكي','تحليل مباريات']}),['numbers_tell']);
});

test('independent Numbers preview retries a temporary Worker read and renders without OAuth or a Blogger write', async () => {
  const match = strongNumbersFixture(71);
  const waits=[];let detailCalls=0;
  const result = await runNumbers({ preview:true, env:{}, now:new Date('2026-11-01T22:00:00Z'), summaryPath:null,
    listPostsImpl:async()=>assert.fail('preview does not authenticate'),publishImpl:async()=>assert.fail('preview does not write'),waitImpl:async ms=>waits.push(ms),
    fetchImpl:async url=>{
      if(new URL(url).searchParams.get('type')==='matches') return Response.json({matches:[match]});
      if(++detailCalls===1) return new Response('{}',{status:503});
      return Response.json({match});
    }
  });
  assert.equal(result.reason,'preview');assert.equal(result.published,0);assert.deepEqual(waits,[500]);
  assert.match(result.html,/الأرقام تحكي/);assert.doesNotMatch(result.html,/ما وراء كرة القدم/);
});

const lineup = side => Array.from({ length: 11 }, (_, i) => ({ name: `${side}player Surname${side}${i + 1}`, shirtNumber: String(i + 1) }));
const nextData = pageProps => new Response(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps } })}</script>`);
function espnNumbersFixture(id) {
  const match = strongNumbersFixture(id);
  match.league_key = '55';
  match.statistics = [stat('Ball possession', 49, 51), stat('Total shots', 18, 8), stat('Shots on target', 4, 1)];
  match.lineups = Object.fromEntries(['home', 'away'].map(side => [`${side}_team`, { starting_lineups: lineup(side).map(p => ({ player: 'لاعب', player_latin: p.name, player_number: p.shirtNumber })) }]));
  return match;
}
function numbersSources(match) {
  return async url => {
    const target = new URL(url);
    if (target.hostname !== 'www.fotmob.com') return Response.json(target.searchParams.get('type') === 'matches' ? { matches: [match] } : { match });
    if (target.pathname === '/leagues/55/fixtures/x') return nextData({ fixtures: { allMatches: [{ id: '777', status: { utcTime: '2026-11-01T19:00:00Z', finished: true, scoreStr: '2 - 0' } }] } });
    const row = (key, home, away) => ({ key, stats: [home, away] });
    return nextData({ content: { lineup: { homeTeam: { starters: lineup('home') }, awayTeam: { starters: lineup('away') } },
      stats: { Periods: { All: { stats: [{ stats: [row('BallPossesion', 49, 51), row('expected_goals', '0.79', '0.52'), row('total_shots', 18, 8), row('ShotsOnTarget', 4, 1), row('touches_opp_box', 36, 11), row('big_chance', 0, 0)] }] } } } } });
  };
}

test('Numbers completes missing statistics from FotMob and cites it', async () => {
  const result = await runNumbers({ preview: true, env: {}, now: new Date('2026-11-01T22:00:00Z'), summaryPath: null,
    publishImpl: async () => assert.fail('preview does not write'), waitImpl: async () => {}, fetchImpl: numbersSources(espnNumbersFixture(72)) });
  assert.equal(result.reason, 'preview');
  assert.match(result.html, /مصدر الإحصائيات:<\/b> <a href="https:\/\/www\.fotmob\.com\/match\/777"/);
});

test('Numbers does not repeat a match already analysed by Beyond Football', async () => {
  const result = await runNumbers({ env: {}, now: new Date('2026-11-01T22:00:00Z'), summaryPath: null,
    listPostsImpl: async () => ({ posts: [] }), listBeyondPostsImpl: async () => ({ posts: [{ content: '<!-- KOROVA_BEYOND_MATCH_ID:73; -->' }] }),
    publishImpl: async () => assert.fail('must not publish'), waitImpl: async () => {}, fetchImpl: numbersSources(espnNumbersFixture(73)) });
  assert.equal(result.reason, 'no_eligible_match');
  assert.equal(result.attempted, 0);
});

test('Seven preview creates the Numbers artifact and never enables live publishing', async () => {
  const files=[];
  const result=await runSevenTypes({env:{SEVEN_NUMBERS_LIVE:'true'},now:NOW,typeId:'numbers_tell',runNumbersImpl:async options=>{
    assert.equal(options.preview,true);return {ok:true,reason:'preview',html:'<html>preview</html>',title:'أرقام'};
  },writeFileImpl:async(file,html)=>files.push([file,html])});
  assert.deepEqual(files,[['seven-types-preview-numbers_tell.html','<html>preview</html>']]);assert.equal(result.published,0);
});

test('technical partial failure is visible while a known no-topic result is a skip', async () => {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'korova-seven-status-'));
  try {
    const summaryPath=path.join(dir,'summary.md');
    const result=await runSevenTypes({env:{SEVEN_NUMBERS_LIVE:'true'},now:NOW,publish:true,posts:[],summaryPath,
      buildArticleImpl:async type=>{
        if(type==='transfer_analysis') throw new Error('NO_ELIGIBLE_CONTENT:no fresh matching report');
        if(type==='tactical_secrets') throw new Error('Worker technical issue');
        return builtArticle(type);
      },runNumbersImpl:async()=>({ok:false,reason:'match_data_unavailable'}),
      blogger:{publish:async a=>({id:a.typeId,url:`https://blog.test/${a.typeId}`,title:a.title})}
    });
    assert.equal(result.ok,false);assert.equal(result.errors.length,2);assert.equal(result.published,4);
    assert.equal(result.results.find(x=>x.typeId==='transfer_analysis').reason,'no_eligible_content');
    assert.match(await fs.readFile(summaryPath,'utf8'),/تعذّر تشغيل الأرقام تحكي/);
  } finally {await fs.rm(dir,{recursive:true,force:true});}
});

test('published archive and curated comparison identities survive source and headline changes', async () => {
  const posts = [
    { title:'بيليه ومارادونا: قراءتان في العظمة من أزتيكا إلى زيورخ', content:'<!-- KOROVA_CONTENT_TYPE:historical_comparisons;KOROVA_CONTENT_KEY:historical_comparisons:archive-new-url; -->' },
    { title:'ملف قديم بعنوان مختلف', content:'<!-- KOROVA_CONTENT_TYPE:historical_comparisons;KOROVA_CONTENT_KEY:historical_comparisons:zidane-iniesta-fifa; -->' }
  ];
  const result = await runSevenTypes({ typeId:'historical_comparisons', now:NOW, posts, buildArticleImpl:async(_type, options)=>{
    assert.deepEqual([...options.usedEditorialTopics].sort(),['comparison:iniesta+zidane','comparison:maradona+pele']);
    return {typeId:'historical_comparisons',key:'historical_comparisons:changed',title:'نفس الثنائي بعنوان جديد',text:'test only',html:'<p>test</p>',editorialKey:'comparison:maradona+pele'};
  }, writeFileImpl:async()=>assert.fail('duplicate was written') });
  assert.equal(result.results[0].reason,'no_eligible_content');
});

test('the archive history even outside Seven Types blocks repeating Algeria 2019, not the country', async () => {
  const posts = [{title:'ملف تاريخي عن الجزائر بطلة أفريقيا ٢٠١٩: القصة والمحطات الموثقة'}, {title:'الجزائر في كأس العالم 2014: ليلة في بورتو أليغري'}];
  const result = await runSevenTypes({typeId:'algerian_memory',now:NOW,posts,buildArticleImpl:async(_type, options)=>{
    assert.deepEqual([...options.usedEditorialTopics],['algeria-afcon:2019']);
    return {typeId:'algerian_memory',key:'algerian_memory:new',title:'الجزائر وكأس أمم إفريقيا',text:'test only',html:'<p>test</p>',editorialKey:'algeria-afcon:2019'};
  },writeFileImpl:async()=>assert.fail('duplicate was written')});
  assert.equal(result.results[0].reason,'no_eligible_content');
});

test('transfer selection rejects play-off bids and travel around a football video game', () => {
  const news = title => ({title,published:'2026-11-02T10:00:00Z',url:'https://www.theguardian.com/football/'+encodeURIComponent(title)});
  assert.equal(selectNewsCandidate([news('Wales bid to make history in World Cup play-offs')], 'transfer_analysis', NOW),null);
  assert.equal(selectNewsCandidate([news('Football Life 26 signing: a six-stop video game trip')], 'transfer_analysis', NOW),null);
  assert.equal(selectNewsCandidate([news('Club linked with transfer bid for forward')], 'transfer_analysis', NOW)?.title,'Club linked with transfer bid for forward');
});
test('do not count ordinary tags as published Seven Types slots or accept mixed labels over the article marker', () => {
  assert.deepEqual(postTypeIds({labels:['شبيبة القبائل','قصص كروية غريبة']}),[]);
  assert.deepEqual(postTypeIds({labels:['ذاكرة الكرة الجزائرية']}),['algerian_memory']);
  assert.deepEqual(postTypeIds({content:'<!-- KOROVA_CONTENT_TYPE:historical_comparisons; -->',labels:['أسرار التكتيك']}),['historical_comparisons']);
});
test('2022 final separates Messi and Mbappe match goals from shootout kicks', () => {
  const seed={id:'messi-mbappe-2022-fifa'};
  assert.equal(isMatchGoalAccountingWrong(seed,'النهائي بالأرقام: هاتريك مبابي وثلاثية ميسي'),true);
  assert.equal(isMatchGoalAccountingWrong(seed,'سجل مبابي ٤ أهداف'),true);
  assert.equal(isMatchGoalAccountingWrong(seed,'ميسي سجل هدفين ومبابي ثلاثة في اللعب وسجل كل منهما ركلة ترجيح'),false);
});

const unusedComparisonSitemap = [
  ...Array.from({length:3},(_,i)=>`https://inside.fifa.com/news/zidane-career-record-${i+1}`),
  'https://inside.fifa.com/news/iniesta-history-record',
];
const priorComparisons = CURATED_TOPICS.historical_comparisons.map(x=>({ title:x.title, content:`<!-- KOROVA_CONTENT_KEY:historical_comparisons:${x.id}; -->` }));
const priorPool = comparisonPool.map(x=>({title:x.title, labels:['المقارنات التاريخية'], content:`<!-- KOROVA_EDITORIAL_TOPIC:${x.editorialKey}; -->`}));
function comparisonMock({partial=false,broken=false,short=false}={}) {
  return async url => {
    if (url.endsWith('/sitemapindex')) return `<sitemapindex><loc>https://inside.fifa.com/sitemaps/articles/0</loc>${partial?'<loc>https://inside.fifa.com/sitemaps/articles/1</loc>':''}</sitemapindex>`;
    if (url.endsWith('/articles/1')) return '<html>upstream error</html>';
    if (url.endsWith('/articles/0')) {
      if(broken) throw new Error('HTTP_503');
      return `<urlset>${unusedComparisonSitemap.map(u=>`<loc>${u}</loc>`).join('')}</urlset>`;
    }
    if(short) return '<article><p>Only a title.</p></article>';
    throw new Error(`Unexpected article read: ${url}`);
  };
}

test('replays the #51 shape: three successful posts and three duplicate archive matches are not a failed run', async () => {
  const publishTypes=['tactical_secrets','unforgettable_stories','algerian_memory'];
  const writes=[];
  const result=await runSevenTypes({ publish:true, env:{}, now:NOW, posts:[...priorComparisons,...priorPool],
    fetchText:comparisonMock(),generateText:async()=>assert.fail('Dedup must stop before the writer'),
    buildArticleImpl:async(type,options,usedKeys,usedTitles)=>{
      if(type==='historical_comparisons')return buildTypeArticle(type,options,usedKeys,usedTitles);
      if(publishTypes.includes(type))return builtArticle(type);
      throw new Error('NO_ELIGIBLE_CONTENT:no fresh matching report');
    },blogger:{publish:async article=>{writes.push(article.typeId);return {url:`https://blog.test/${article.typeId}`};}}
  });
  assert.equal(result.ok,true);assert.equal(result.published,3);assert.deepEqual(result.errors,[]);assert.deepEqual(writes,publishTypes);
  const comparison=result.results.find(x=>x.typeId==='historical_comparisons');
  assert.equal(comparison.reason,'no_eligible_content');assert.deepEqual(comparison.archive,{candidates:3,duplicates:3});
});

test('unreadable FIFA pages and rejected candidate bodies are real failures, not archive exhaustion', async () => {
  for(const [scenario,error] of [[{broken:true},/FIFA_ARTICLE_ARCHIVE_EMPTY_OR_UNREADABLE/],[{partial:true},/FIFA_ARTICLE_SITEMAP_INCOMPLETE/],[{short:true},/OFFICIAL_SOURCE_TOO_SHORT/]]){
    const result=await runSevenTypes({typeId:'historical_comparisons',now:NOW,env:{},posts:[...priorPool,...(scenario.short?priorComparisons.filter(p=>!p.content.includes('zidane-iniesta')):priorComparisons)],
      fetchText:comparisonMock(scenario),generateText:async()=>assert.fail('No usable body'),writeFileImpl:async()=>assert.fail('No preview')});
    assert.equal(result.ok,false);assert.equal(result.published,0);assert.equal(result.results[0].reason,'build_or_source_failed');assert.match(result.errors.join(' '),error);
  }
});


test('historical comparisons replenish the #51 archive, rotate subjects, and skip previously used pairs before fetching', async () => {
  assert.equal(comparisonPool.length,9);
  assert.equal(new Set(comparisonPool.map(s=>s.editorialKey)).size,9);
  const calls=[], writes=[];
  const posts=[...priorComparisons, {title:'كاسياس وبوفون: مقارنة قديمة بعنوان آخر',labels:['المقارنات التاريخية']}];
  const run=()=>runSevenTypes({typeId:'historical_comparisons',now:NOW,env:{},posts,publish:true,
    fetchText:async url=>{
      calls.push(url);
      const ref=comparisonPool.flatMap(s=>s.sources).find(s=>s.url===url);
      assert.ok(ref, 'new profiles should be tried before sitemap');
      return `<article><p>${(`${ref.subject==='muller'?'gerd muller':ref.subject} played in the World Cup as a goalkeeper or striker and the archive records tournament goals and career landmarks. `).repeat(12)}</p></article>`;
    },generateText:async ({user})=>{
      const seed=comparisonPool.find(seed=>user.includes(seed.title));
      assert.ok(seed);
      return `${aiText()}\n${seed.subjects.join(' و')} هما طرفا المقارنة، ويظل تفسير الفوارق مقيداً بما نعرفه من الملفين الرسميين.`;
    },blogger:{publish:async article=>{writes.push(article);return {url:'https://blog.test/post'};}}
  });
  assert.equal((await run()).published,1);
  assert.equal(writes[0].editorialKey,'comparison:klose+muller');
  assert.equal(calls.length,2);
  posts.push({title:'عنوان مختلف بعد نشر المقارنة',content:`<!-- KOROVA_EDITORIAL_TOPIC:${writes[0].editorialKey}; -->`});
  assert.equal((await run()).published,1);
  assert.equal(writes[1].editorialKey,'comparison:buffon+neuer');
  assert.equal(calls.length,4);
});

test('irrelevant profile text cannot become evidence; another verified pair can still publish', async () => {
 const calls=[];
 const result=await runSevenTypes({typeId:'historical_comparisons',now:NOW,env:{},posts:priorComparisons,
  fetchText:async url=>{
    calls.push(url);
    const ref=comparisonPool.flatMap(s=>s.sources).find(s=>s.url===url);
    assert.ok(ref);
    const subject=ref.subject==='buffon'?'unrelated':ref.subject==='muller'?'gerd muller':ref.subject;
    return `<article><p>${(`${subject} was a World Cup striker and the official archive records international goals. `).repeat(14)}</p></article>`;
  },generateText:async ({user})=>{assert.match(user,/كلوزه وغيرد مولر/);return `${aiText()}\nكلوزه وغيرد مولر طرفا المقارنة في هذا الاختبار.`;},writeFileImpl:async()=>{}});
 assert.equal(result.results[0].reason,'preview');assert.equal(calls.length,3);
});

test('dated academy article reaches Talents through the club index, with original body only', async () => {
  const url='https://www.liverpoolfc.com/news/loan-watch-a-young-forward';
  const stamp='2026-11-01T21:30:00Z', title='Loan watch: young forward on his first-team progress';
  const card=`<article data-testid="article-card"><a aria-label="${title}" data-testid="article-card__link" href="/news/loan-watch-a-young-forward"></a><time datetime="2026-11-01"></time></article>`;
  const schema=`<script type="application/ld+json">${JSON.stringify({'@type':'NewsArticle',headline:title,datePublished:stamp,url:url.replace('/news/','/en/news/'),publisher:{name:'Liverpool FC'}})}</script>`;
  const paragraphs=Array.from({length:6},()=>`<p class="rte-content_rteContent__paragraph__x">${'The 19-year-old forward speaks about his development on loan and describes training with the first team and learning to take up new positions as a forward. '.repeat(2)}</p>`).join('');
  const opts={now:NOW, fetchText:async a=>a===url?schema+paragraphs:a.includes('/listing/')?card:'<rss></rss>',generateText:async()=>`TITLE: قراءة في تطوّر مهاجم شاب خلال فترة الإعارة\n${aiText()}`};
  const out=await buildTypeArticle('future_talents',opts);
  assert.equal(out.sources[0].role,'مصدر رسمي للنادي');assert.equal(out.sources[0].url,url);
  await assert.rejects(buildTypeArticle('future_talents',{...opts,fetchText:async a=>a===url?schema.replace(stamp,'2026-10-01T21:30:00Z')+paragraphs:opts.fetchText(a)}),/no fresh matching report/);
});

test('transfer discovery rejects roundups and keeps attributed new-deal reporting distinct from an official deal',()=>{
 const base={published:NOW.toISOString(),description:'The transfer report concerns a player and his contract extension.'};
 for (const [url,title] of [['https://www.skysports.com/football/live-blog/123','Transfer Centre LIVE!'],['https://www.skysports.com/football/news/123/some-paper-talk','Papers: club joins race to sign forward']])assert.equal(selectNewsCandidate([{...base,title,url}],'transfer_analysis',NOW),null);
 const report={...base,title:'Chelsea hand Pedro Neto new deal',url:'https://www.theguardian.com/football/2026/nov/02/player-deal'};
 assert.equal(selectNewsCandidate([report],'transfer_analysis',NOW),report);
 assert.equal(classifyTransferReport(report),'تقرير إعلامي');
});

test('Stories rejects marketing archive entries even when they share the World Cup tag',async()=>{
 const promo='https://inside.fifa.com/news/world-cup-sustainability-benchmarks-record-global-engagement';
 const sport='https://inside.fifa.com/news/world-cup-classic-story-comeback';
 const used=new Set(CURATED_TOPICS.unforgettable_stories.map(t=>`unforgettable_stories:${t.id}`));
 const article=await buildTypeArticle('unforgettable_stories',{now:NOW,fetchText:async u=>{
  if(u.endsWith('sitemapindex'))return '<sitemapindex><loc>https://inside.fifa.com/sitemaps/articles/0</loc></sitemapindex>';
  if(u.endsWith('/articles/0'))return `<urlset><loc>${promo}</loc><loc>${sport}</loc></urlset>`;
  if(u.includes('cafonline.com/umbraco'))return JSON.stringify({items:[],totalPagesCount:1});
  assert.equal(u,sport);return `<article><p>${sourceText}</p></article>`;
 },generateText:async()=>`TITLE: قصة العودة في كأس العالم من نص الملعب\n${aiText()}`},used);
 assert.equal(article.sources[0].url,sport);
});

test('Numbers can survive one missing slate but cannot publish a mismatched result',async()=>{
 const match=strongNumbersFixture(73);
 const run=(wrong=false)=>runNumbers({env:{},now:new Date('2026-11-01T22:00:00Z'),preview:true,summaryPath:null,
  waitImpl:async()=>{},publishImpl:async()=>assert.fail('no writes'),fetchImpl:async input=>{
   const u=new URL(input);assert.equal(u.hostname,'api.korova.dpdns.org');
   if(u.searchParams.get('type')==='matches')return u.searchParams.get('date')==='2026-11-01'?Response.json({matches:[match]}):new Response('',{status:503});
   return Response.json({match:wrong?{...match,away_score:1}:match});
  }});
 const verified=await run(); assert.equal(verified.reason,'preview');assert.match(verified.html,/api\.korova\.dpdns\.org/);
 const rejected=await run(true); assert.equal(rejected.reason,'match_data_unavailable');assert.ok(rejected.rejected.some(x=>x.reason==='FIXTURE_FACTS_MISMATCH'));
});

test('a promoted story cannot repeat a source already published from the archive',async()=>{
 const seed=CURATED_TOPICS.unforgettable_stories.find(x=>x.id==='senegal-france-2002-diouf');
 const used=new Set(CURATED_TOPICS.unforgettable_stories.filter(x=>x!==seed).map(x=>`unforgettable_stories:${x.id}`));
 const url=seed.sources[0].url;used.add(`unforgettable_stories:archive-${keyHash(url)}`);
 await assert.rejects(buildTypeArticle('unforgettable_stories',{now:NOW,fetchText:async u=>{
   if(u.endsWith('sitemapindex'))return '<sitemapindex><loc>https://inside.fifa.com/sitemaps/articles/0</loc></sitemapindex>';
   if(u.endsWith('/articles/0'))return `<urlset><loc>${url}</loc></urlset>`;
   if(u.includes('cafonline.com/umbraco'))return JSON.stringify({items:[],totalPagesCount:1});
   assert.fail('known topic should not be read again');
 },generateText:async()=>assert.fail('known topic should not be regenerated')},used),e=>e.code==='ARCHIVE_EXHAUSTED');
});

test('extractOgImage resolves spaces to %20, ignores icons/http, and buildTypeArticle renders clean Arabic lead with cover', async () => {
  const fifaHtml = '<html><head><meta property="og:image" content="https://www.fifatrainingcentre.com/media/images/2244 2.variant1200x630.jpg"/></head><body></body></html>';
  assert.equal(extractOgImage(fifaHtml, 'https://www.fifatrainingcentre.com/en/game/x.php'), 'https://www.fifatrainingcentre.com/media/images/2244%202.variant1200x630.jpg');
  assert.equal(extractOgImage('<meta content="https://example.com/favicon.ico" property="og:image">', 'https://example.com/a'), '');
  assert.equal(extractOgImage('<meta property="og:image" content="http://insecure.example/a.jpg">', 'https://example.com/a'), '');
  const used = new Set((CURATED_TOPICS.tactical_secrets || []).map(t => `tactical_secrets:${t.id}`));
  const srcUrl = 'https://www.fifatrainingcentre.com/en/game/game-analysis/attacking-corners.php';
  const body = 'The attacking corner sequence pulls defenders toward the far post and frees the edge of the penalty area for an unmarked midfielder. '.repeat(14);
  const article = await buildTypeArticle('tactical_secrets', {
    now: NOW,
    fetchText: async u => {
      if (u !== srcUrl) return `<html><body><a href="${srcUrl}">attacking corners</a></body></html>`;
      return `<html><head><meta property="og:image" content="https://www.fifatrainingcentre.com/media/images/corner cover.jpg"/></head><body><div class="article-content"><h1>attacking corners</h1><p>${body}</p></div></body></html>`;
    },
    generateText: async () => `TITLE: كيف تحرر حافة المنطقة في الركنيات\n\n${aiText()}`
  }, used);
  assert.doesNotMatch(article.description, /attacking corners|أسرار التكتيك:\s*أسرار التكتيك/);
  assert.match(article.html, /class="kbf-cover"[^>]*><img src="https:\/\/www\.fifatrainingcentre\.com\/media\/images\/corner%20cover\.jpg"/);
  const noImg = await buildTypeArticle('tactical_secrets', {
    now: NOW,
    fetchText: async u => {
      if (u !== srcUrl) return `<html><body><a href="${srcUrl}">attacking corners</a></body></html>`;
      return `<html><body><div class="article-content"><h1>attacking corners</h1><p>${body}</p></div></body></html>`;
    },
    generateText: async () => `TITLE: كيف تحرر حافة المنطقة في الركنيات\n\n${aiText()}`
  }, used);
  assert.match(noImg.html, /kbf-cover-svg[\s\S]*<svg/);
});

test('comparison lead strips prompt instructions and news builder caps AI attempts per type', async () => {
  const used = new Set((CURATED_TOPICS.historical_comparisons || []).map(t => `historical_comparisons:${t.id}`));
  const bio = name => `${name} is a legendary goalkeeper with clean sheet and golden glove honors at the World Cup between the posts with decisive saves in knockout matches. `.repeat(16);
  const comp = await buildTypeArticle('historical_comparisons', {
    now: NOW,
    fetchText: async u => `<html><body><h1>${u.includes('buffon') ? 'Gianluigi Buffon' : 'Iker Casillas'}</h1><article><p>${bio(u.includes('buffon') ? 'Gianluigi Buffon' : 'Iker Casillas')}</p></article></body></html>`,
    generateText: async () => `${aiText()}\n\nمقارنة بين بوفون وكاسياس في كأس العالم.`
  }, used);
  assert.doesNotMatch(comp.description, /قارن الدور|لا تنسب|لا تدّ?ع/);
  assert.match(comp.description, /حراسة المرمى في المونديال/);

  const urls = [1, 2, 3, 4, 5].map(i => `https://www.skysports.com/football/news/11095/9990${i}/club-talks-to-sign-player-${i}`);
  const rss = `<rss><channel>${urls.map((u, i) => `<item><title>Club in talks to sign striker target ${i}</title><link>${u}</link><pubDate>Mon, 02 Nov 2026 0${9 - i}:00:00 GMT</pubDate></item>`).join('')}</channel></rss>`;
  const body = 'The club has opened talks to sign the forward ahead of the transfer window according to verified reports and club insiders. '.repeat(35);
  let calls = 0;
  await assert.rejects(buildTypeArticle('transfer_analysis', {
    now: NOW,
    fetchText: async u => String(u).includes('/rss') || String(u).includes('liverpoolfc') ? (String(u).includes('skysports.com/rss') ? rss : '<rss><channel></channel></rss>') : `<article><p>${body}</p></article>`,
    generateText: async () => { calls++; return 'SHORT INVALID'; }
  }), /NEWS_DISCOVERY_OR_BUILD_FAILED/);
  // Default cap: 3 candidates * 3 attempts in buildGrounded = 9 AI calls (not 5 * 3 = 15)
  assert.equal(calls, 9);
});

test('validateGroundedText accepts spelled-out English numbers and generateAiText disables thinking with timeout fallback', async () => {
  assert.equal(validateGroundedText(aiText() + '\nسجل الفريق 9 أهداف عبر مهاجم صريح.', sourceText + ' The club scored nine goals.').ok, true);
  assert.equal(validateGroundedText(aiText() + '\nسجل ثلاثية 3 أهداف في النهائي.', sourceText + ' He scored a famous hat-trick in the final.').ok, true);
  assert.equal(validateGroundedText(aiText() + '\nسجل الفريق 9 أهداف.', sourceText).ok, false);

  const seen = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    seen.push({ url: String(url), model: body.model, thinking: body.chat_template_kwargs?.enable_thinking, maxTokens: body.max_tokens });
    if (seen.length === 1) throw new Error('The operation was aborted due to timeout');
    if (seen.length === 2) return new Response(JSON.stringify({ choices: [{ message: { content: 'رد من الموديل البديل' } }] }), { status: 200 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'رد من جيميني' }] } }] }), { status: 200 });
  };
  try {
    const out = await generateAiText({ system: 's', user: 'u', env: { NVIDIA_API_KEY: 'k', CONTENT_AI_MODEL: 'nvidia/nemotron-3-ultra-550b-a55b' } });
    assert.equal(out, 'رد من الموديل البديل');
    assert.equal(seen[0].thinking, false);
    assert.equal(seen[0].maxTokens, 3600);
    assert.equal(seen[1].model, 'nvidia/nemotron-3-super-120b-a12b');
    assert.equal(seen[1].thinking, false);
  } finally {
    globalThis.fetch = origFetch;
  }
});
