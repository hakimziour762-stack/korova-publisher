import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  NEWS_SOURCES, parseRss, extractArticleText, extractArticleImages, validateGeneratedArticle,
  writeOriginalArticle, runDirectNews, readBloggerState, normalizeTitle,
} from './direct-news.mjs';

const now = Date.now();
const sourceParagraphs = [
  'أصدر النادي بيانًا رسميًا أوضح فيه أن إدارة النشاط قررت تعليق الموعد المرتقب بعد اجتماع موسع مع مختلف الأطراف المعنية بالتنظيم، مع التأكيد أن القرار جاء لظروف تنظيمية وليس بسبب جديد في برنامج الفريق خلال المرحلة الحالية.',
  'وأضاف البيان أن الجهاز الفني تلقى إشعارًا بالتعديل وسيعيد ترتيب الحصص التدريبية وفق الموعد الجديد الذي سيُعلن لاحقًا، فيما يواصل اللاعبون برنامجهم المعتاد داخل مركز التدريب تحت متابعة الطاقمين الفني والإداري.',
  'وأوضح المصدر أن إدارة النادي ستتواصل مع الجهة المنظمة لتحديد الترتيبات المقبلة، وأن كل التفاصيل المتعلقة بالموعد الجديد ستنشر عبر القنوات الرسمية فور اكتمال الاتفاق بين جميع الأطراف المعنية بالملف.',
];
const goodBody = [
  'شهد ملف النادي تطورًا إداريًا جديدًا بعد اجتماع داخلي جمع المسؤولين بمختلف الجهات المكلفة بالتنظيم. المناقشات انتهت إلى مراجعة الموعد الذي كان مقررًا، مع اتفاق واضح على ضبط تفاصيل المرحلة المقبلة قبل الإعلان عن أي ترتيب نهائي.',
  'وعملت الإدارة خلال الساعات الماضية على توحيد المواقف داخل البيت الرياضي، حيث عرض المكلفون بالملف المعطيات المتاحة ثم جرى تقييم الخيارات الممكنة. الاتجاه الغالب كان يهدف إلى حماية استقرار المجموعة ومنح التحضيرات الوقت الكافي.',
  'من جهته، استقبل الجهاز الفني القرار ببدء مراجعة برنامج العمل اليومي، إذ ستتغير بعض الحصص المقررة سلفًا إلى أن تتضح الصورة النهائية. الطاقم يريد الحفاظ على جاهزية اللاعبين وعدم التأثير على النسق الذي اعتمده خلال الفترة الأخيرة.',
  'وسيواصل أعضاء الفريق تدريباتهم داخل المركز المخصص، مع تعديلات محدودة في التوقيت وفي طريقة توزيع المهام. المدرب والمشرفون على الجانب البدني يفضلون التعامل مع المستجدات بهدوء، خصوصًا أن البرنامج الأساسي ما زال قائمًا.',
  'إداريًا، بدأ التواصل مع الجهة المسؤولة عن التنظيم من أجل ضبط الخطوات التالية. النادي ينتظر اكتمال النقاشات قبل تقديم الإيضاحات الجديدة، ولا ينوي اعتماد أي تفاصيل غير مؤكدة في حساباته الخاصة بالمرحلة المقبلة.',
  'وينتظر أن تصدر الإيضاحات اللاحقة عبر القنوات الرسمية بعد استكمال المشاورات. إلى ذلك الحين، تواصل المجموعة عملها المعتاد بينما تتولى الإدارة متابعة الملف مع جميع الأطراف، حرصًا على وضوح الصورة قبل اتخاذ الخطوة النهائية.',
].join('\n\n');
const goodArticle = { title: 'النادي يراجع موعده المرتقب ويواصل التحضيرات بهدوء', summary: 'النادي يراجع ترتيباته بعد قرار إداري جديد ويواصل التحضيرات.', body: goodBody };

function rssWithItem(title = 'النادي يعلن تعليق الموعد المرتقب في بيان رسمي') {
  const link = 'https://arabic.cnn.com/sport/article-' + now;
  return { link, xml: '<?xml version="1.0"?><rss><channel><item><title>' + title + '</title><link>' + link + '</link><pubDate>' + new Date(now - 60000).toUTCString() + '</pubDate><description>تفاصيل رياضية جديدة</description></item></channel></rss>' };
}
function bloggerFeed(entries = []) {
  return JSON.stringify({ feed: { entry: entries } });
}
function mockNewsFetch({ entries = [], onPost = null, emptyFeeds = false } = {}) {
  const { link, xml } = rssWithItem();
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    const u = String(url); calls.push({ url: u, options });
    if (u.includes('korovasa.blogspot.com/feeds/posts/default')) return new Response(bloggerFeed(entries), { status: 200 });
    if (u === link) {
      const html = '<html><head><meta property="og:image" content="https://images.example.com/news.jpg"></head><body><article>' + sourceParagraphs.map(x => '<p>' + x + '</p>').join('') + '</article></body></html>';
      return new Response(html, { status: 200, url: link });
    }
    if (u === 'https://images.example.com/news.jpg') return new Response(null, { status: 200, headers: { 'Content-Type': 'image/jpeg' } });
    if (u === 'https://integrate.api.nvidia.com/v1/chat/completions') {
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(goodArticle) } }] }), { status: 200 });
    }
    if (u === 'https://oauth2.googleapis.com/token') return new Response(JSON.stringify({ access_token: 'test-token' }), { status: 200 });
    if (u.includes('/blogger/v3/blogs/') && options.method === 'POST') {
      if (onPost) onPost(JSON.parse(options.body));
      return new Response(JSON.stringify({ id: '12345', url: 'https://korovasa.blogspot.com/2026/10/direct-news-test.html' }), { status: 200 });
    }
    const source = NEWS_SOURCES.find(s => s.url === u);
    if (source) return new Response(!emptyFeeds && source.id === 'cnn-ar' ? xml : '<rss><channel></channel></rss>', { status: 200 });
    throw new Error('Unexpected fetch: ' + u);
  };
  return { fetchImpl, calls, link };
}

test('RSS extracts fresh football news and rejects old or other sports', () => {
  const source = NEWS_SOURCES[0];
  const fresh = new Date(now - 60000).toUTCString(), old = new Date(now - 3 * 86400000).toUTCString();
  const xml = '<rss><channel>'
    + '<item><title>خبر كرة قدم رسمي وطويل بما يكفي</title><link>https://arabic.cnn.com/sport/one</link><pubDate>' + fresh + '</pubDate></item>'
    + '<item><title>خبر قديم في كرة القدم بما يكفي</title><link>https://arabic.cnn.com/sport/two</link><pubDate>' + old + '</pubDate></item>'
    + '<item><title>مباراة في كرة السلة بما يكفي</title><link>https://arabic.cnn.com/sport/three</link><pubDate>' + fresh + '</pubDate></item>'
    + '<item><title>مباراة كرة القدم مباشر الآن</title><link>https://arabic.cnn.com/sport/live/four</link><pubDate>' + fresh + '</pubDate></item>'
    + '</channel></rss>';
  const list = parseRss(source, xml, now, 6);
  assert.equal(list.length, 1);
  assert.equal(list[0].link, 'https://arabic.cnn.com/sport/one');
});

test('roundup pages are rejected and a single women football story keeps its context', () => {
  const guardian = NEWS_SOURCES.find(s => s.id === 'guardian');
  const fresh = new Date(now - 60000).toUTCString();
  const roundup = 'https://www.theguardian.com/football/2026/nov/01/wsl-roundup-arsenal-aston-villa';
  const single = 'https://www.theguardian.com/football/2026/nov/01/arsenal-women-liverpool-wsl';
  const xml = '<rss><channel>'
    + '<item><title>WSL roundup: Arsenal draw and Chelsea win</title><link>' + roundup + '</link><pubDate>' + fresh + '</pubDate></item>'
    + '<item><title>Arsenal Women beat Liverpool in WSL</title><link>' + single + '</link><pubDate>' + fresh + '</pubDate></item>'
    + '</channel></rss>';
  const list = parseRss(guardian, xml, now, 6);
  assert.equal(list.length, 1);
  assert.equal(list[0].link, single);
  assert.equal(list[0].women, true);
});

test('article extractor keeps article paragraphs', () => {
  const html = '<html><script>bad()</script><article>' + sourceParagraphs.map(x => '<p>' + x + '</p>').join('') + '</article></html>';
  const text = extractArticleText(html);
  assert(text.length > 500);
  assert(!text.includes('bad()'));
});

test('image extractor finds the real social image and article fallback', () => {
  const html = '<meta content="https://cdn.example.com/main.jpg" property="og:image"><article><img src="/inside.jpg"><img src="/logo.png"></article>';
  assert.deepEqual(extractArticleImages(html, 'https://example.com/news/story'), [
    'https://cdn.example.com/main.jpg', 'https://example.com/inside.jpg',
  ]);
});

test('generated article rejects copied runs and unsupported numbers', () => {
  const source = sourceParagraphs.join('\n');
  assert.throws(() => validateGeneratedArticle({ ...goodArticle, body: goodBody + '\n\n' + sourceParagraphs[0] + ' ' + goodBody }, source), /حرفيًا/);
  assert.throws(() => validateGeneratedArticle({ ...goodArticle, body: goodBody + '\n\nفي 2027 ستكون الصورة واضحة تماما لجميع الأطراف المعنية بالملف.' }, source), /أرقام/);
  const valid = validateGeneratedArticle(goodArticle, source);
  assert(valid.words >= 180);
});

test('women football titles must say السيدات and the writer corrects an ambiguous title', async () => {
  const source = sourceParagraphs.join('\n');
  assert.throws(() => validateGeneratedArticle(goodArticle, source, { women: true }), /السيدات/);
  const womenArticle = { ...goodArticle, title: 'أرسنال للسيدات يراجع موعده المرتقب ويواصل التحضيرات' };
  assert.equal(validateGeneratedArticle(womenArticle, source, { women: true }).title, womenArticle.title);
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(calls === 1 ? goodArticle : womenArticle) } }] }), { status: 200 });
  };
  const out = await writeOriginalArticle({ NEWS_AI_ORDER: 'nvidia', NVIDIA_API_KEY: 'test' }, { sourceName: 'The Guardian', title: 'Arsenal Women latest', women: true }, source, fetchImpl);
  assert.equal(calls, 2);
  assert(/السيدات|للسيدات|النساء|نسائية/.test(out.title));
});

test('a complete original 150-word news article is accepted without weakening number checks', () => {
  const conciseBody = goodBody.split('\n\n').slice(0, 5).map(p => p.split(/\s+/).slice(0, 30).join(' ')).join('\n\n');
  const valid = validateGeneratedArticle({ ...goodArticle, body: conciseBody }, sourceParagraphs.join('\n'));
  assert.equal(valid.words, 150);
  assert.throws(() => validateGeneratedArticle({ ...goodArticle, body: conciseBody + '\n\nفي 2027 يقع التقييم.' }, sourceParagraphs.join('\n')), /أرقام/);
});

test('writer retries one invalid AI article with the audit reason but never retries an abort', async () => {
  let calls = 0;
  const fetchImpl = async url => {
    if (!String(url).includes('integrate.api.nvidia.com')) throw new Error('Unexpected fetch');
    calls++;
    const article = calls === 1 ? { ...goodArticle, body: goodBody + '\n\nفي 2027 يقع التقييم.' } : goodArticle;
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(article) } }] }), { status: 200 });
  };
  const out = await writeOriginalArticle({ NEWS_AI_ORDER: 'nvidia', NVIDIA_API_KEY: 'test' }, { sourceName: 'CNN', title: 'النادي يراجع موعده المرتقب' }, sourceParagraphs.join('\n'), fetchImpl);
  assert.equal(calls, 2);
  assert.equal(out.provider, 'nvidia');

  let abortedCalls = 0;
  const abortFetch = async () => { abortedCalls++; throw new Error('This operation was aborted'); };
  await assert.rejects(() => writeOriginalArticle({ NEWS_AI_ORDER: 'nvidia', NVIDIA_API_KEY: 'test' }, { sourceName: 'CNN', title: 'النادي يراجع موعده المرتقب' }, sourceParagraphs.join('\n'), abortFetch), /aborted/);
  assert.equal(abortedCalls, 1);
});

test('publishes one original Blogger article with dedup marker and no Worker state', async () => {
  let posted = null;
  const mock = mockNewsFetch({ onPost: x => { posted = x; } });
  const result = await runDirectNews({
    NEWS_PUBLISH_LIVE: '1', NEWS_AI_ORDER: 'nvidia', NVIDIA_API_KEY: 'test',
    GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_REFRESH_TOKEN: 'refresh',
  }, { fetchImpl: mock.fetchImpl });
  assert.equal(result.ok, true);
  assert.equal(result.published, true);
  assert.equal(result.provider, 'nvidia');
  assert(posted);
  assert.equal(posted.title, goodArticle.title);
  assert(posted.content.includes('KOROVA_DIRECT_NEWS_V1;SOURCE:'));
  assert(posted.content.includes('مرجع الوقائع'));
  assert(posted.content.includes('<img src="https://images.example.com/news.jpg"'));
  assert(posted.content.includes('صورة الخبر:'));
  assert.equal(mock.calls.filter(x => x.url.includes('/blogger/v3/blogs/')).length, 1);
});

test('recent publication and no fresh feed do not call the writer', async () => {
  const recent = mockNewsFetch({ entries: [{ title: { $t: 'سابق' }, published: { $t: new Date().toISOString() }, content: { $t: '<article class="korova-direct-news"><p>منشور سابق</p><a href="https://example.com/source">مرجع الوقائع</a></article>' } }] });
  const skipped = await runDirectNews({ NEWS_PUBLISH_LIVE: '0', NEWS_AI_ORDER: 'nvidia', NVIDIA_API_KEY: 'test' }, { fetchImpl: recent.fetchImpl });
  assert.equal(skipped.skipped, 'recent-direct-news');
  assert(!recent.calls.some(x => x.url.includes('integrate.api.nvidia.com')));

  const empty = mockNewsFetch({ emptyFeeds: true });
  const noFresh = await runDirectNews({ NEWS_PUBLISH_LIVE: '0', NEWS_AI_ORDER: 'nvidia', NVIDIA_API_KEY: 'test' }, { fetchImpl: empty.fetchImpl });
  assert.equal(noFresh.ok, true);
  assert.equal(noFresh.skipped, 'no-fresh-news');
  assert(!empty.calls.some(x => x.url.includes('integrate.api.nvidia.com')));
});

test('direct news ignores stale legacy switches and never calls another runtime', async () => {
  let posted = null, pauseCalls = 0;
  const mock = mockNewsFetch({ onPost: x => { posted = x; } });
  const fetchImpl = async (url, options = {}) => {
    if (String(url).includes('?type=pause')) { pauseCalls++; throw new Error('legacy runtime must not be called'); }
    return mock.fetchImpl(url, options);
  };
  const result = await runDirectNews({
    NEWS_PUBLISH_LIVE: '1', NEWS_REQUIRE_LEGACY_PAUSE: '1', KH_NEWS_OP_KEY: 'stale-key',
    NEWS_AI_ORDER: 'nvidia', NVIDIA_API_KEY: 'test', GOOGLE_CLIENT_ID: 'id',
    GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_REFRESH_TOKEN: 'refresh',
  }, { fetchImpl });
  assert.equal(result.published, true);
  assert.equal(result.legacyPause, undefined);
  assert.equal(pauseCalls, 0);
  assert(posted);
});

test('History and Seven titles stay outside News duplicate memory', async () => {
  const foreignTitle = 'عنوان مشترك لا يجب أن يحجب الخبر';
  const entries = [
    { title: { $t: foreignTitle }, content: { $t: '<!-- KOROVA_HISTORY_V2 --><article>تاريخ</article>' } },
    { title: { $t: foreignTitle }, content: { $t: '<!-- KOROVA_CONTENT_TYPE:tactical_secrets; --><article>تكتيك</article>' } },
    { title: { $t: 'خبر مباشر سابق' }, content: { $t: '<article class="korova-direct-news"><!-- KOROVA_DIRECT_NEWS_V1;SOURCE:https%3A%2F%2Fexample.com%2Fold --></article>' } },
    { title: { $t: 'خبر الناشر الإخباري السابق' }, content: { $t: '<!-- KOROVA_NEWS_ORIGINAL_V1 --><article>خبر</article>' } },
  ];
  const mock = mockNewsFetch({ entries });
  const state = await readBloggerState({}, mock.fetchImpl);
  assert.equal(state.titles.has(normalizeTitle(foreignTitle)), false);
  assert.equal(state.titles.has(normalizeTitle('خبر مباشر سابق')), true);
  assert.equal(state.titles.has(normalizeTitle('خبر الناشر الإخباري السابق')), true);
});

test('repairs the current direct article with a real image before another publication', async () => {
  const sourceUrl = 'https://www.theguardian.com/football/story';
  const oldHtml = '<article class="korova-direct-news"><!-- KOROVA_DIRECT_NEWS_V1;SOURCE:' + encodeURIComponent(sourceUrl) + ' --><p>نص سابق</p><a href="' + sourceUrl + '">المصدر</a></article>';
  const entry = {
    id: { $t: 'tag:blogger.com,1999:blog-5853455550669758392.post-999' },
    title: { $t: 'مقال حالي بلا صورة' }, published: { $t: new Date().toISOString() },
    content: { $t: oldHtml }, link: [{ rel: 'alternate', href: 'https://korovasa.blogspot.com/current.html' }],
  };
  let patched = null, newPosts = 0;
  const fetchImpl = async (url, options = {}) => {
    const u = String(url);
    if (u.includes('korovasa.blogspot.com/feeds/posts/default')) return new Response(bloggerFeed([entry]), { status: 200 });
    if (u === sourceUrl) return new Response('<meta property="og:image" content="https://images.example.com/current.jpg"><article><p>المصدر</p></article>', { status: 200 });
    if (u === 'https://images.example.com/current.jpg') return new Response(null, { status: 200, headers: { 'Content-Type': 'image/jpeg' } });
    if (u === 'https://oauth2.googleapis.com/token') return new Response(JSON.stringify({ access_token: 'token' }), { status: 200 });
    if (u.includes('/posts/999') && options.method === 'PATCH') {
      patched = JSON.parse(options.body);
      return new Response(JSON.stringify({ id: '999', url: 'https://korovasa.blogspot.com/current.html' }), { status: 200 });
    }
    if (u.includes('/posts?isDraft=false')) { newPosts++; throw new Error('Must not publish during repair'); }
    throw new Error('Unexpected fetch: ' + u);
  };
  const result = await runDirectNews({
    NEWS_PUBLISH_LIVE: '1', GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_REFRESH_TOKEN: 'refresh',
  }, { fetchImpl });
  assert.equal(result.repairedImage, true);
  assert.equal(result.published, false);
  assert(patched.content.includes('<img src="https://images.example.com/current.jpg"'));
  assert(patched.content.includes('KOROVA_DIRECT_NEWS_V1'));
  assert.equal(newPosts, 0);
});

test('an uncertain Blogger POST stops the cycle instead of publishing a second article', async () => {
  const links = ['https://arabic.cnn.com/sport/first-' + now, 'https://arabic.cnn.com/sport/second-' + now];
  const xml = '<rss><channel>' + links.map((link, i) => '<item><title>خبر كرة قدم رسمي جديد رقم ' + (i + 1) + '</title><link>' + link + '</link><pubDate>' + new Date(now - (i + 1) * 60000).toUTCString() + '</pubDate></item>').join('') + '</channel></rss>';
  let posts = 0, writes = 0;
  const fetchImpl = async (url, options = {}) => {
    const u = String(url);
    if (u.includes('korovasa.blogspot.com/feeds/posts/default')) return new Response(bloggerFeed(), { status: 200 });
    if (u === NEWS_SOURCES[0].url) return new Response(xml, { status: 200 });
    if (NEWS_SOURCES.some(s => s.url === u)) return new Response('<rss><channel></channel></rss>', { status: 200 });
    if (links.includes(u)) return new Response('<head><meta property="og:image" content="https://images.example.com/news.jpg"></head><article>' + sourceParagraphs.map(x => '<p>' + x + '</p>').join('') + '</article>', { status: 200, url: u });
    if (u === 'https://images.example.com/news.jpg') return new Response(null, { status: 200, headers: { 'Content-Type': 'image/jpeg' } });
    if (u.includes('integrate.api.nvidia.com')) { writes++; return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(goodArticle) } }] }), { status: 200 }); }
    if (u === 'https://oauth2.googleapis.com/token') return new Response(JSON.stringify({ access_token: 'token' }), { status: 200 });
    if (u.includes('/blogger/v3/blogs/') && options.method === 'POST') { posts++; return new Response('lost response', { status: 500 }); }
    throw new Error('Unexpected fetch: ' + u);
  };
  const result = await runDirectNews({
    NEWS_PUBLISH_LIVE: '1', NEWS_AI_ORDER: 'nvidia', NVIDIA_API_KEY: 'test',
    GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_REFRESH_TOKEN: 'refresh',
  }, { fetchImpl });
  assert.equal(result.ok, false);
  assert.equal(result.publishAttempted, true);
  assert.equal(posts, 1);
  assert.equal(writes, 1);
});

test('scheduler fires news at minute 12 of every even hour and keeps dedup safeguards', async () => {
  const workflow = await readFile(new URL('./direct-news-workflow.yml', import.meta.url), 'utf8');
  assert.match(workflow, /workflow_dispatch/);
  assert.doesNotMatch(workflow, /^\s+schedule:/m);
  const scheduler = JSON.parse(await readFile(new URL('../scheduler-jobs.json', import.meta.url), 'utf8'));
  const job = scheduler.find((entry) => entry.wf === 'direct-news-workflow.yml');
  assert.ok(job, 'direct-news-workflow.yml must be listed in scheduler-jobs.json');
  assert.deepEqual(job.minutes, [12]);
  assert.equal(job.hours, '*/2');
  assert.match(workflow, /NEWS_MIN_INTERVAL_MIN: '25'/);
  assert.match(workflow, /NEWS_DAILY_CAP: '36'/);
  assert.match(workflow, /NEWS_MAX_CANDIDATES: '10'/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.doesNotMatch(workflow, /NEWS_REQUIRE_LEGACY_PAUSE|KH_NEWS_OP_KEY|type=pause/);
});


test('expired refresh token stops before Blogger post and reports only safe OAuth details', async () => {
  const mocked = mockNewsFetch();
  let oauthCalls = 0;
  const fetchImpl = (url, init) => {
    if (String(url) === 'https://oauth2.googleapis.com/token') {
      oauthCalls++;
      return Promise.resolve(new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'sensitive-test-sentinel' }), { status: 400 }));
    }
    return mocked.fetchImpl(url, init);
  };
  const result = await runDirectNews({ NEWS_PUBLISH_LIVE: '1', NEWS_AI_ORDER: 'nvidia', NVIDIA_API_KEY: 'test', GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_REFRESH_TOKEN: 'refresh' }, { fetchImpl });
  assert.equal(oauthCalls, 1);
  assert.equal(result.ok, false);
  assert.equal(result.published, false);
  assert.equal(result.publishAttempted, false);
  assert.deepEqual(result.oauth, { code: 'invalid_grant', http: 400 });
  assert(!JSON.stringify(result).includes('sensitive-test-sentinel'));
  assert(!mocked.calls.some(call => call.url.includes('/blogger/v3/blogs/') && call.options.method === 'POST'));
});

test('unrecognized OAuth body is not logged and a transient upstream status remains diagnosable', async () => {
  const mocked = mockNewsFetch();
  const fetchImpl = (url, init) => String(url) === 'https://oauth2.googleapis.com/token'
    ? Promise.resolve(new Response('masked upstream body', { status: 503 })) : mocked.fetchImpl(url, init);
  const result = await runDirectNews({ NEWS_PUBLISH_LIVE: '1', NEWS_AI_ORDER: 'nvidia', NVIDIA_API_KEY: 'test', GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_REFRESH_TOKEN: 'refresh' }, { fetchImpl });
  assert.equal(result.publishAttempted, false);
  assert.deepEqual(result.oauth, { code: 'token_request_rejected', http: 503 });
  assert(!JSON.stringify(result).includes('masked upstream body'));
});
