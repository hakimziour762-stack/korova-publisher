import test from "node:test";
import assert from "node:assert/strict";
import {
  DAILY_CATEGORIES,
  cleanGeneratedDraft,
  createRobustWriter,
  createTextSanitizer,
  fetchDailyWiki,
  fetchDailyImages,
  runDailyHistory,
} from "./history-daily.mjs";
import { HISTORY_TOPICS, buildArticleHtml, historyTitle, wordCount } from "./history-articles.mjs";

const gapless = { HISTORY_HTTP_GAP_MS: "0" };
function longArticle() {
  const p = "تحافظ هذه القراءة على السياق التاريخي وتشرح دلالة المحطات بأسلوب مستقل من دون إضافة وقائع أو أرقام جديدة. ";
  return "## مدخل\n" + p.repeat(45) + "\n## محطات\n" + p.repeat(45) + "\n### تحليل\n" + p.repeat(45);
}
function fakeArticle(topic) {
  return { title: historyTitle(topic), description: "d", labels: [], words: 1000, images: ["1", "2", "3"], html: `<article>${topic.name}</article>` };
}

test("daily plan has six requested categories and candidates", () => {
  assert.equal(DAILY_CATEGORIES.length, 6);
  for (const category of DAILY_CATEGORIES) assert.equal(HISTORY_TOPICS.some(category.match), true, category.label);
});

test("meta preamble and writing instructions are removed", () => {
  const cleaned = cleanGeneratedDraft("إليك ملفًا بين 1000 و1200 كلمة.\n" + longArticle() + "\nعدد الكلمات المطلوبة 950");
  assert.equal(cleaned.includes("1000"), false);
  assert.match(cleaned, /^## مدخل/);
});

test("robust writer expands a short draft", async () => {
  let calls = 0;
  const writer = createRobustWriter({}, async () => ++calls === 1 ? "## مدخل\nنص قصير." : longArticle());
  const result = await writer({ system: "writer", user: "دفتر الوقائع" });
  assert.equal(calls, 2);
  assert.equal(wordCount(result) >= 800, true);
});

test("sanitizer removes copied and unsupported numeric sentences only", () => {
  const source = "هذه جملة تاريخية موثقة تحتوي على اثنتي عشرة كلمة متتالية لاختبار النسخ الحرفي بوضوح.";
  const sanitize = createTextSanitizer(source);
  const output = sanitize(`${source}\nهذه واقعة في عام 1999 غير موجودة في المصدر.\nهذه جملة مستقلة آمنة.`);
  assert.equal(output.includes("هذه جملة تاريخية"), false);
  assert.equal(output.includes("1999"), false);
  assert.equal(output.includes("آمنة"), true);
});

test("wiki reader accepts كرة قدم and an explicit spelling alias", async () => {
  const zidane = HISTORY_TOPICS.find(x => x.name === "زين الدين زيدان");
  const wiki = await fetchDailyWiki(zidane, async () => ({ query: { pages: { 1: { title: zidane.name, extract: "زين الدين زيدان لاعب كرة قدم فرنسي سابق ومدرب." } } } }));
  assert.equal(wiki.pageTitle, zidane.name);
  const ferguson = HISTORY_TOPICS.find(x => x.name === "أليكس فيرغسون");
  const alias = await fetchDailyWiki(ferguson, async url => {
    if (url.includes(encodeURIComponent("ألكس فيرغسون"))) return { query: { pages: { 1: { title: "ألكس فيرغسون", extract: "ألكس فيرغسون مدرب كرة قدم اسكتلندي سابق." } } } };
    return { query: { pages: { "-1": { missing: true } } } };
  });
  assert.equal(alias.pageTitle, "ألكس فيرغسون");
});

test("curated images return exactly three valid Wikimedia photos", async () => {
  const images = await fetchDailyImages({ name: "زين الدين زيدان", type: "لاعب" }, {}, async url => {
    const titles = new URL(url).searchParams.get("titles").split("|");
    return { query: { pages: Object.fromEntries(titles.map((title, i) => [i, {
      title,
      imageinfo: [{ mime: "image/jpeg", width: 1400, size: 200000, url: "https://upload.wikimedia.org/" + encodeURIComponent(title) }],
    }])) } };
  });
  assert.equal(images.length, 3);
  assert.equal(new Set(images.map(x => x.file)).size, 3);
});

test("daily preview creates six distinct files", async () => {
  const files = [];
  const result = await runDailyHistory({
    publish: false, env: gapless,
    buildArticle: async topic => fakeArticle(topic),
    writeFile: async name => { files.push(name); },
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 6);
  assert.equal(new Set(files).size, 6);
});

test("publisher adds one category label per article", async () => {
  const labels = [];
  const result = await runDailyHistory({
    publish: true, env: gapless,
    blogger: { listPosts: async () => [], publish: async (article, live, category) => { labels.push(category); return { url: "https://blog.test/p" }; } },
    buildArticle: async topic => fakeArticle(topic),
  });
  assert.equal(result.ok, true);
  assert.equal(result.published, 6);
  assert.equal(new Set(labels).size, 6);
});

test("rerun completes only categories missing today", async () => {
  const done = ["أندية", "بطولات", "مدربون"];
  const posts = done.map(label => ({ title: `existing ${label}`, status: "LIVE", published: new Date().toISOString(), labels: [label] }));
  posts[0] = { title: historyTitle(HISTORY_TOPICS.find(x => x.name === "ليفربول")), status: "LIVE", published: new Date().toISOString(), labels: [] };
  const result = await runDailyHistory({
    publish: true, env: gapless,
    blogger: { listPosts: async () => posts, publish: async () => ({ url: "https://blog.test/p" }) },
    buildArticle: async topic => fakeArticle(topic),
  });
  assert.equal(result.ok, true);
  assert.equal(result.alreadyPublished, 3);
  assert.equal(result.count, 3);
  assert.equal(result.dailyCompleted, 6);
  assert.equal(result.articles.some(x => done.includes(x.category)), false);
});

test("unclear Blogger publish failure stops instead of trying another topic", async () => {
  let builds = 0;
  await assert.rejects(runDailyHistory({
    publish: true, env: gapless,
    blogger: { listPosts: async () => [], publish: async () => { throw new Error("timeout after POST"); } },
    buildArticle: async topic => { builds++; return fakeArticle(topic); },
  }), error => error.name === "BloggerPublishError");
  assert.equal(builds, 1);
});

test("repair-only updates legacy posts without publishing a new article", async () => {
  const topic = HISTORY_TOPICS.find(x => x.name === "رابح ماجر");
  const images = [1, 2, 3].map(i => ({ url: `https://upload.wikimedia.org/repair-${i}.jpg` }));
  const fresh = buildArticleHtml({ topic, title: historyTitle(topic), content: longArticle(), images });
  const legacy = fresh.replace("KOROVA_HISTORY_V2", "KOROVA_HISTORY_V1")
    .replace('<main class="club-content">', '<div class="club-info"><p>972 كلمة في الملف</p><h2>بطاقة الملف</h2><h2>زاوية القراءة</h2></div><main class="club-content">')
    .replace("</main>", '<p class="history-source"><a href="https://ar.wikipedia.org/wiki/test">ويكيبيديا</a></p></main>');
  const updates = [];
  let builds = 0;
  const result = await runDailyHistory({
    publish: true, repairOnly: true, env: gapless,
    blogger: {
      listPosts: async withBodies => withBodies
        ? [{ id: "old-1", title: historyTitle(topic), status: "LIVE", content: legacy }]
        : [],
      update: async (id, html) => { updates.push({ id, html }); return { id }; },
      publish: async () => { throw new Error("repair-only must not publish"); },
    },
    buildArticle: async topic => { builds++; return fakeArticle(topic); },
  });
  assert.equal(result.ok, true);
  assert.equal(result.repaired, 1);
  assert.equal(result.published, 0);
  assert.equal(builds, 0);
  assert.equal(updates.length, 1);
  assert.match(updates[0].html, /KOROVA_HISTORY_V2/);
  assert.equal((updates[0].html.match(/<img\b/g) || []).length, 3);
  for (const forbidden of ["كلمة في الملف", "بطاقة الملف", "زاوية القراءة", "history-source", "wikipedia.org/wiki/"]) {
    assert.equal(updates[0].html.includes(forbidden), false, forbidden);
  }
});
