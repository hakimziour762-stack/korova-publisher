import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {
  CONTENT_TYPES, AUTOMATED_TYPE_IDS, DAILY_TYPE_IDS, CURATED_TOPICS, TACTICAL_COMPETITIONS, postTypeIds,
  parseRss, selectNewsCandidate, classifyTransferReport, articleText, articleImages, officialSource, buildTypeArticle,
  contentKeys, tacticalUsage, tacticalArchiveTopics, discoverTacticalEntries, runSevenTypes, validateGroundedText, listAllBloggerPosts,
} from './seven-types.mjs';

const NOW = new Date('2026-11-02T12:00:00Z');
const keyHash = value => createHash('sha256').update(String(value)).digest('hex').slice(0, 20);
const sourceText = 'كرة القدم لعبة جماعية تتطلب تنظيمًا واضحًا وقراءة هادئة للمساحات والتحركات والقرارات المتصلة بين اللاعبين في مختلف أطوار اللعب مع شرح مستفيض للسياق والوقائع والتفاصيل الفنية. '.repeat(30);
const articleHtmlFor = url => `<meta property="og:image" content="https://images.official.test/${keyHash(url)}.jpg"><article><h1>Official archive source</h1><p>${sourceText}</p><p>${sourceText}</p></article>`;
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
  return async url => { calls?.push(String(url)); return articleHtmlFor(url); };
}
function archiveFetcher() {
  const trainingArticle = 'https://www.fifatrainingcentre.com/en/game/game-analysis/new-pressing-principles.php';
  const fifaUrls = [
    'https://inside.fifa.com/news/zidane-the-players-believe-in-my-message',
    'https://inside.fifa.com/news/iniesta-inspired-dimas-out-to-defend-pride',
    'https://inside.fifa.com/news/zidane-legend-career-record',
    'https://inside.fifa.com/news/iniesta-history-greatest-moments',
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
    if (/^(?:https:\/\/inside\.fifa\.com|https:\/\/www\.cafonline\.com|https:\/\/www\.fifatrainingcentre\.com)\//.test(value)) return articleHtmlFor(value);
    throw new Error(`Unexpected test URL: ${value}`);
  };
}
function builtArticle(typeId = 'tactical_secrets') {
  const labels = Object.fromEntries(CONTENT_TYPES.map(x => [x.id, x.label]));
  return { typeId, key: `${typeId}:fixture`, label: labels[typeId], title: 'عنوان اختبار أصلي', description: 'وصف تحليلي صالح للاختبار.', topic: 'اختبار', text: aiText(), words: 220, status: typeId === 'transfer_analysis' ? 'تقرير إعلامي' : '', sources: [{ title: 'مصدر', url: 'https://example.test/source' }], html: '<article class="kbf">محتوى اختباري</article>' };
}

test('all seven types are explicit and their runtime does not depend on legacy History', async () => {
  assert.equal(CONTENT_TYPES.length, 7);
  assert.deepEqual(CONTENT_TYPES.map(x => x.number), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(AUTOMATED_TYPE_IDS, ['tactical_secrets', 'historical_comparisons', 'transfer_analysis', 'unforgettable_stories', 'algerian_memory', 'future_talents']);
  assert.equal(DAILY_TYPE_IDS.length, 7);
  assert.equal(CONTENT_TYPES.find(x => x.id === 'numbers_tell').owner, 'seven-types');
  assert.equal(CONTENT_TYPES.find(x => x.id === 'algerian_memory').owner, 'seven-types');
  assert.deepEqual(postTypeIds({ labels: ['قصص كروية غريبة'] }), []);
  assert.deepEqual(postTypeIds({ labels: ['شبيبة القبائل'] }), []);
  assert.deepEqual(postTypeIds({ labels: ['قصص لا تُنسى'] }), ['unforgettable_stories']);
  assert.deepEqual(postTypeIds({ labels: ['ما وراء كرة القدم'] }), []);
  assert.deepEqual(postTypeIds({ labels: ['الأرقام تحكي'] }), ['numbers_tell']);
  const source = await fs.readFile(new URL('./seven-types.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /wikipedia\.org|history-articles\.mjs|history-daily\.mjs|HISTORY_AI_|HISTORY_BLOG_ID|KH_NEWS_BLOG_ID/i);
});

test('official tactical sources build a concise complete article without an 800-word floor', async () => {
  const calls = [];
  const article = await buildTypeArticle('tactical_secrets', { fetchText: officialFetcher(calls), generateText: async () => aiText() });
  assert.equal(article.label, 'أسرار التكتيك');
  assert.match(article.title, /الضغط العالي/);
  assert.ok(article.words > 100 && article.words < 400);
  assert.equal(article.sources.length, 2);
  assert.equal(article.images.length, 2);
  assert.match(article.html, /kbf-gallery/);
  assert.ok(article.sources.every(source => /fifatrainingcentre\.com/.test(source.url)));
  assert.ok(calls.some(url => /fifa-world-cup-2026/.test(url)));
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
  assert.equal(article.images.length, 2);
  assert.match(article.html, /kbf-compare/);
  assert.equal((article.html.match(/<figure>/g) || []).length, 2);
  assert.match(article.title, /زيدان وإنييستا/);
  assert.ok(calls.every(url => /inside\.fifa\.com/.test(url)));
});

test('unforgettable stories and Algerian memory use their own official sources', async () => {
  for (const [typeId, label, host] of [['unforgettable_stories', 'قصص لا تُنسى', 'inside.fifa.com'], ['algerian_memory', 'ذاكرة الكرة الجزائرية', 'inside.fifa.com']]) {
    const calls = [];
    const article = await buildTypeArticle(typeId, { fetchText: officialFetcher(calls), generateText: async () => aiText() });
    assert.equal(article.label, label);
    assert.equal(article.sources.length, 2);
    assert.equal(article.images.length, 2);
    assert.match(article.html, /kbf-gallery/);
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
    if (typeId === 'historical_comparisons') assert.deepEqual(article.sources.map(source => source.url), ['https://inside.fifa.com/news/zidane-legend-career-record', 'https://inside.fifa.com/news/iniesta-history-greatest-moments']);
    if (typeId === 'algerian_memory') assert.match(article.sources[0].url, /algeria-historic-champions-recall/);
    assert.ok(article.sources.every(source => !/wikipedia/i.test(source.url)));
  }
});

test('archive candidate pools are not truncated at eight, fourteen or one hundred twenty', async () => {
  const fetchForUrls = urls => async value => {
    const url = String(value);
    if (url === 'https://inside.fifa.com/sitemaps/sitemapindex') return '<sitemapindex><sitemap><loc>https://inside.fifa.com/sitemaps/articles/0</loc></sitemap></sitemapindex>';
    if (url === 'https://inside.fifa.com/sitemaps/articles/0') return `<urlset>${urls.map(item => `<url><loc>${item}</loc></url>`).join('')}</urlset>`;
    if (url.startsWith('https://www.cafonline.com/umbraco/api/')) return JSON.stringify({ items: [], totalPagesCount: 1 });
    return articleHtmlFor(url);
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
    return articleHtmlFor(url.href);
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

test('article text and image extraction keep factual content and remove noise and logos', () => {
  const text = articleText('<article><script>bad()</script><p>This is a sufficiently long factual paragraph about a football player and his reported move.</p><p>Subscribe now to our newsletter</p></article>');
  assert.match(text, /reported move/);
  assert.doesNotMatch(text, /bad\(\)|Subscribe/i);
  const images = articleImages('<meta property="og:image" content="/media/photo.jpg?width=1200"><article><img src="/media/photo.jpg?width=300" alt="Historic final photograph"><img src="/media/photo.variant64x64.jpg" alt="Small author thumbnail"><img src="/media/logo.svg" alt="Logo"></article>', 'https://inside.fifa.com/news/example');
  assert.equal(images.length, 1);
  assert.equal(images[0].url, 'https://inside.fifa.com/media/photo.jpg?width=1200');
  assert.equal(images[0].alt, 'Historic final photograph');
  const matchCenter = articleText(`<main><h1>Uruguay v Brazil</h1><div>Formation used</div><div>${'Possession passes shots and transitions '.repeat(30)}</div></main>`);
  assert.ok(matchCenter.split(/\s+/).filter(Boolean).length >= 120);
  assert.match(matchCenter, /Formation used/);
  const cleanTraining = articleText('<article><p>Training Centre Community Area Profile Email address and other account form noise that must not reach the writer.</p><p>Spain&rsquo;s official tactical analysis explains compact defending and patient possession with enough factual detail for the article.</p></article>');
  assert.match(cleanTraining, /Spain’s official tactical analysis/);
  assert.doesNotMatch(cleanTraining, /Community Area/);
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

test('ungrounded stadiums, cities and clubs are rejected while sourced names remain allowed', () => {
  const badVenue = validateGroundedText(aiText() + '\nانتقل الفريق إلى ملعب أولد ترافورد الجديد في هذه الرواية.', sourceText);
  assert.equal(badVenue.ok, false);
  assert.match(badVenue.reason, /أسماء خارج المصدر/);
  assert.equal(validateGroundedText(aiText() + '\nذكر التقرير ملعب أولد ترافورد بوصفه مكان المباراة.', sourceText + ' Old Trafford').ok, true);
  assert.equal(validateGroundedText(aiText() + '\nتحدث الكاتب عن قطبي غلاسكو دون دليل.', sourceText).ok, false);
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
  const bloggerCalls = [], numbersCalls = [];
  const result = await runSevenTypes({ publish: true, now: NOW, posts: [], buildArticleImpl: async typeId => builtArticle(typeId), runNumbersImpl: async () => { numbersCalls.push('run'); return { reason: 'published', published: 1, title: 'مقال الأرقام', url: 'https://blog.test/numbers', seoDescription: 'وصف' }; }, blogger: { publish: async article => { bloggerCalls.push(article.typeId); return { id: article.typeId, url: `https://blog.test/${article.typeId}`, title: article.title }; } } });
  assert.equal(result.published, 7);
  assert.equal(bloggerCalls.length, 6);
  assert.equal(numbersCalls.length, 1);
  assert.equal(new Set(result.results.filter(x => x.reason === 'published').map(x => x.typeId)).size, 7);
});

test('History posts neither cover a Seven type nor reserve its titles', async () => {
  let foreignTitleCount = -1;
  const historyPost = { title: 'عنوان اختبار أصلي', published: NOW.toISOString(), labels: ['شبيبة القبائل'], content: '<!-- KOROVA_HISTORY_V2 -->' };
  const result = await runSevenTypes({
    publish: true, now: NOW, posts: [historyPost], typeId: 'algerian_memory',
    buildArticleImpl: async (typeId, options, keys, titles) => { foreignTitleCount = titles.size; return builtArticle(typeId); },
    blogger: { publish: async article => ({ id: 'independent-seven', url: 'https://blog.test/independent-seven', title: article.title }) },
  });
  assert.equal(result.published, 1);
  assert.equal(result.results[0].reason, 'published');
  assert.equal(foreignTitleCount, 0);
});

test('an external Beyond post does not cover or stop the internal numbers type', async () => {
  let calls = 0;
  const external = { title: 'منشور خارجي', published: NOW.toISOString(), labels: ['ما وراء كرة القدم'], content: '<!-- KOROVA_BEYOND_MATCH_ID:123456; -->' };
  const result = await runSevenTypes({
    publish: true, now: NOW, posts: [external], typeId: 'numbers_tell', blogger: {},
    runNumbersImpl: async () => { calls++; return { reason: 'no_eligible_match', published: 0 }; },
  });
  assert.equal(calls, 1);
  assert.equal(result.results[0].reason, 'no_eligible_match');
});

test('the numbers runtime is shipped inside the Seven service with local imports only', async () => {
  const local = await import('./seven-types-numbers-auto.mjs');
  assert.equal(typeof local.runBeyondFootballAuto, 'function');
  for (const file of ['seven-types-numbers-auto.mjs', 'seven-types-numbers-render.mjs', 'seven-types-numbers-publish.mjs', 'seven-types-numbers-guard.mjs']) {
    const source = await fs.readFile(new URL('./' + file, import.meta.url), 'utf8');
    for (const match of source.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
      if (!match[1].startsWith('node:')) assert.match(match[1], /^\.\/seven-types-numbers-/);
    }
  }
  const publisher = await fs.readFile(new URL('./seven-types-numbers-publish.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(publisher, /HISTORY_|KH_NEWS|BEYOND_FOOTBALL_BLOG_ID|env\.BLOG_ID/);
  assert.match(publisher, /SERIES_LABEL = 'الأرقام تحكي'/);
  assert.match(publisher, /KOROVA_CONTENT_TYPE:numbers_tell;KOROVA_CONTENT_KEY:numbers_tell:/);
});

test('daily coverage is per type: a covered type stops, the others may continue', async () => {
  let builds = 0;
  const posts = [{ title: 'قديم', published: NOW.toISOString(), content: '<!-- KOROVA_CONTENT_TYPE:tactical_secrets;KOROVA_CONTENT_KEY:tactical_secrets:fixture; -->' }];
  const coveredOnly = await runSevenTypes({ publish: true, now: NOW, posts, typeId: 'tactical_secrets', blogger: {}, buildArticleImpl: async () => { builds++; return builtArticle(); } });
  assert.equal(coveredOnly.published, 0);
  assert.equal(coveredOnly.results[0].reason, 'already_covered');
  assert.equal(builds, 0);
  assert.ok(contentKeys(posts).has('tactical_secrets:fixture'));
  const rest = await runSevenTypes({ publish: true, now: NOW, posts, buildArticleImpl: async typeId => { builds++; return builtArticle(typeId); }, runNumbersImpl: async () => ({ reason: 'published', published: 1, title: 'أرقام', url: 'https://blog.test/numbers' }), blogger: { publish: async article => ({ id: article.typeId, url: `https://blog.test/${article.typeId}`, title: article.title }) } });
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
  await assert.rejects(runSevenTypes({ publish: false, now: NOW, posts: [], buildArticleImpl: async () => { builds++; throw new Error('429 quota exceeded'); } }), /429 quota/);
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

test('tactical registry covers every requested competition and useful reserves', () => {
  const required = ['world-cup', 'euro', 'copa-america', 'afcon', 'ucl', 'premier-league', 'la-liga', 'serie-a', 'bundesliga', 'ligue-1', 'uel', 'nations-league', 'saudi-pro-league'];
  for (const id of required) assert.ok(TACTICAL_COMPETITIONS[id], id);
  for (const id of ['uecl', 'caf-champions-league', 'chan', 'libertadores', 'club-world-cup']) assert.ok(TACTICAL_COMPETITIONS[id], id);
  assert.ok(TACTICAL_COMPETITIONS['world-cup'].priority + TACTICAL_COMPETITIONS['world-cup'].currentBonus > TACTICAL_COMPETITIONS.ucl.priority);
  assert.ok(TACTICAL_COMPETITIONS.ucl.priority > TACTICAL_COMPETITIONS['premier-league'].priority);
  assert.ok(TACTICAL_COMPETITIONS['premier-league'].priority > TACTICAL_COMPETITIONS.uel.priority);
  assert.ok(TACTICAL_COMPETITIONS.uel.priority > TACTICAL_COMPETITIONS['saudi-pro-league'].priority);
  for (const id of ['premier-league', 'la-liga', 'serie-a', 'bundesliga', 'ligue-1']) assert.equal(TACTICAL_COMPETITIONS[id].priority, 115);
});

test('competition priority comes first, then big matches and big teams inside it', () => {
  const entries = [
    { url: 'https://www.fifatrainingcentre.com/en/fifa-world-cup-2026/japan-mid-block-analysis.php', title: 'Mid-block tactical analysis' },
    { url: 'https://www.uefa.com/uefachampionsleague/news/analysis-real-madrid-man-city', title: 'Tactical analysis Real Madrid v Manchester City' },
    { url: 'https://www.uefa.com/uefachampionsleague/news/analysis-real-madrid-pressing', title: 'Real Madrid pressing analysis' },
    { url: 'https://www.uefa.com/uefachampionsleague/news/analysis-compact-defending', title: 'Analysis of compact defending' },
  ];
  const topics = tacticalArchiveTopics(entries, { now: NOW });
  assert.equal(topics[0].competition, 'world-cup');
  const europe = topics.filter(x => x.competition === 'ucl');
  assert.deepEqual(europe.map(x => x.entities), [['real-madrid', 'man-city'], ['real-madrid'], []]);
  assert.ok(europe[0].score > europe[1].score && europe[1].score > europe[2].score);
});

test('an older continental tournament does not bury a current Champions League source', () => {
  const topics = tacticalArchiveTopics([
    { url: 'https://copaamerica.com/en/copa-america-2024/matches/match-27-uruguay-brazil', title: 'Uruguay v Brazil match statistics' },
    { url: 'https://www.uefa.com/uefachampionsleague/news/02a6-current-technical-analysis', title: 'Current Champions League technical analysis', date: '2026-10-30T00:00:00Z' },
  ], { now: NOW });
  assert.equal(topics[0].competition, 'ucl');
  assert.equal(topics[1].competition, 'copa-america');
});

test('explicit competition cues override publisher defaults and highlight pages are rejected', () => {
  const topics = tacticalArchiveTopics([
    { url: 'https://ligue1.com/en/articles/l1_article_931-champions-league-preview-arsenal-vs-psg', title: 'Champions League tactical preview Arsenal v PSG', competition: 'ligue-1' },
    { url: 'https://ligue1.com/en/articles/l1_article_1-coupe-de-france-psg-derby', title: 'Coupe de France derby review', competition: 'ligue-1' },
    { url: 'https://www.bundesliga.com/en/bundesliga/news/bundesliga-video-highlights-bayern-dortmund-937', title: 'Watch Matchday highlights', competition: 'bundesliga' },
    { url: 'https://www.fifatrainingcentre.com/en/fifa-world-cup-2026/match-report-hub-knockout-stage.php', title: 'Match report hub knockout stage' },
  ], { now: NOW });
  assert.equal(topics.length, 1);
  assert.equal(topics[0].competition, 'ucl');
});

test('a Klassiker report remains eligible as a Bundesliga match source', () => {
  const topics = tacticalArchiveTopics([{ url: 'https://www.bundesliga.com/en/bundesliga/news/borussia-dortmund-klassiker-bayern-munich-draw-kovac-guirassy-39818', title: 'Borussia Dortmund and Bayern Munich share Klassiker draw' }], { now: NOW });
  assert.equal(topics.length, 1);
  assert.equal(topics[0].competition, 'bundesliga');
  assert.deepEqual(topics[0].entities.sort(), ['bayern', 'dortmund']);
});

test('CAF competition paths beat stray World Cup mentions and administrative news is rejected', () => {
  const topics = tacticalArchiveTopics([
    { url: 'https://www.cafonline.com/afcon2025/news/caf-re-opens-bids-for-totalenergies-afcon-2025/', title: 'CAF re-opens bids for AFCON', description: 'World Cup and technical meeting' },
    { url: 'https://www.cafonline.com/afcon2025/news/tactical-analysis-algeria-pressing-and-world-cup-lessons/', title: 'Tactical analysis: Algeria pressing and World Cup lessons' },
  ], { now: NOW });
  assert.equal(topics.length, 1);
  assert.equal(topics[0].competition, 'afcon');
  assert.deepEqual(topics[0].entities, ['algeria']);
});

test('recent tactical usage rotates comparable leagues and repeated big teams', () => {
  const entries = [
    { url: 'https://www.premierleague.com/en/news/1/analysis-arsenal-pressing', title: 'Arsenal pressing analysis' },
    { url: 'https://www.laliga.com/en-GB/news/analysis-real-madrid-pressing', title: 'Real Madrid pressing analysis' },
  ];
  const topics = tacticalArchiveTopics(entries, { now: NOW, tacticalUsage: { competitions: { 'premier-league': 1 }, entities: { arsenal: 1 } } });
  assert.equal(topics[0].competition, 'la-liga');
  assert.deepEqual(topics[0].entities, ['real-madrid']);
});

test('Blogger tactical markers produce a twenty-one-day competition and entity memory', () => {
  const marker = 'KOROVA_TACTICAL_COMPETITION:ucl;KOROVA_TACTICAL_ENTITIES:real-madrid,man-city;';
  const usage = tacticalUsage([
    { published: NOW.toISOString(), content: marker },
    { published: new Date(NOW.getTime() - 22 * 86400000).toISOString(), content: marker },
    { published: NOW.toISOString(), content: 'KOROVA_TACTICAL_COMPETITION:unknown;KOROVA_TACTICAL_ENTITIES:unknown;' },
  ], NOW);
  assert.deepEqual(usage, { competitions: { ucl: 1 }, entities: { 'real-madrid': 1, 'man-city': 1 } });
});

test('official tactical discovery reads sitemaps, match indexes and unquoted CONMEBOL links', async () => {
  const pl = 'https://www.premierleague.com/en/news/1/analysis-arsenal-pressing';
  const l1 = 'https://ligue1.com/en/articles/l1_article_1-psg-tactical-analysis';
  const serieA = 'https://en.legaseriea.it/serie-a/match/abc/juventus-vs-napoli';
  const conmebol = 'https://www.conmebol.com/noticias/grupo-de-estudio-tactico-copa-america-2024/';
  const copaMatch = 'https://copaamerica.com/en/copa-america-2024/matches/match-32-argentina-colombia';
  const { entries, errors } = await discoverTacticalEntries({ now: NOW, archiveCache: {}, fetchText: async value => {
    const url = String(value);
    if (url === 'https://www.premierleague.com/en/sitemap/news.xml') return `<urlset><url><loc>${pl}</loc><lastmod>2026-11-01T10:00:00Z</lastmod></url></urlset>`;
    if (url === 'https://ligue1.com/api/sitemap/sitemap-articles-l1-en') return `<urlset><url><loc>${l1}</loc></url></urlset>`;
    if (url === 'https://en.legaseriea.it/serie-a') return `<a href="${serieA}">Juventus&#x27; tactical match report v Napoli</a>`;
    if (url === 'https://www.conmebol.com/noticias/') return `<a href=${conmebol}>Grupo de estudio táctico de Copa América</a>`;
    if (url === 'https://copaamerica.com/en/copa-america-2024/matches') return `<a href="${copaMatch}">View details</a>`;
    if (url.startsWith('https://www.cafonline.com/umbraco/api/Article/News')) return JSON.stringify({ items: [], totalPagesCount: 1 });
    return '';
  } });
  const topics = tacticalArchiveTopics(entries, { now: NOW });
  const competitions = new Set(topics.map(x => x.competition));
  for (const id of ['premier-league', 'ligue-1', 'serie-a', 'copa-america']) assert.ok(competitions.has(id), id);
  assert.ok(topics.some(x => x.sources[0].url === conmebol));
  assert.ok(topics.some(x => x.sources[0].url === copaMatch && /argentina colombia/.test(x.title) && !/View details/.test(x.title)));
  assert.ok(topics.some(x => x.sources[0].url === serieA && x.title.includes('Juventus') && !x.title.includes('&#x27;')));
  assert.equal(errors.length, 0);
});

test('clear tactical source cues produce an original KOROVA diagram with source and date', async () => {
  const url = 'https://www.fifatrainingcentre.com/en/fifa-world-cup-2026/spain-width-and-counter-press.php';
  const entry = { url, title: 'Spain width and counter-press tactical analysis', competition: 'world-cup' };
  const archiveCache = { 'tactical-references': Promise.resolve([]), training: Promise.resolve([entry]), 'tactical-indexes': Promise.resolve([]), 'tactical-sitemaps': Promise.resolve([]), caf: Promise.resolve([]) };
  const facts = 'The final is on Sunday, July 19. Spain maintain width and attack through the inside channel. They counter-press after losing possession and protect the central channel with compact lines. '.repeat(20);
  const article = await buildTypeArticle('tactical_secrets', { now: NOW, archiveCache, fetchText: async () => `<article><h1>Official tactical analysis</h1><p>${facts}</p></article>`, generateText: async () => 'TITLE: قراءة تكتيكية في العرض والضغط المرتد\n' + aiText() });
  assert.match(article.html, /<figure class="kbf-diagram">/);
  assert.match(article.html, /الممر الداخلي/);
  assert.match(article.html, /الضغط المرتد/);
  assert.match(article.html, /2026-07-19/);
  assert.match(article.html, /ليست تشكيلة أو تسلسلًا زمنيًا/);
});

test('Copa match-center dates use the weekday to avoid swapping day and month', async () => {
  const url = 'https://copaamerica.com/en/copa-america-2024/matches/match-27-uruguay-brazil';
  const stats = 'Match info Formation used Possession passes shots and transitions with both teams and their official lineups. '.repeat(12);
  const source = await officialSource({ title: 'Uruguay v Brazil', url }, { fetchText: async () => `<main><h1>Uruguay v Brazil</h1><div>Match info Date and time Saturday, 07/06/2024 Formation used ${stats}</div></main>` });
  assert.equal(source.date, '2024-07-06');
});

test('a priority UEFA archive match beats the old curated tactical library and keeps metadata', async () => {
  const uclArticle = 'https://www.uefa.com/uefachampionsleague/news/02a6-analysis-real-madrid-man-city';
  const article = await buildTypeArticle('tactical_secrets', { now: NOW, archiveCache: {}, fetchText: async value => {
    const url = String(value);
    if (url === 'https://www.uefa.com/uefachampionsleague/news/') return `<a href="${uclArticle}">Tactical analysis: Real Madrid v Manchester City</a>`;
    if (url === uclArticle) return articleHtmlFor(url);
    if (url.startsWith('https://www.cafonline.com/umbraco/api/Article/News')) return JSON.stringify({ items: [], totalPagesCount: 1 });
    return '';
  }, generateText: async () => 'TITLE: قراءة تكتيكية في قمة أوروبية بين فريقين كبيرين\n' + aiText() });
  assert.ok(article.key.startsWith('tactical_secrets:archive-'));
  assert.equal(article.sources[0].url, uclArticle);
  assert.equal(article.competition, 'ucl');
  assert.deepEqual(article.entities, ['real-madrid', 'man-city']);
  assert.ok(article.description.includes('قراءة تكتيكية في قمة أوروبية'));
  assert.doesNotMatch(article.description, /analysis-real-madrid|man-city/);
});
