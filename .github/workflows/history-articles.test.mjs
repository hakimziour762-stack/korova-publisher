import test from "node:test";
import assert from "node:assert/strict";
import {
  HISTORY_TOPICS,
  buildArticleHtml,
  buildHistoryArticle,
  cleanImages,
  createBloggerClient,
  entityKey,
  extractFacts,
  historyTitle,
  runHistory,
  validateGeneratedText,
} from "./history-articles.mjs";

const topic = HISTORY_TOPICS.find(x => x.name === "رابح ماجر");
const sourceText = [
  "رابح ماجر هو لاعب كرة القدم جزائري سابق، ويذكر المصدر مسيرته كلاعب ومدرب.",
  "شارك رابح ماجر مع منتخب الجزائر في كأس العالم 1982، وكانت المشاركة محطة موثقة في تاريخه الكروي.",
  "تناولت المسيرة محطات مع أندية كرة القدم، ثم انتقل اللاعب بعد الاعتزال إلى أعمال مرتبطة بالتدريب والتحليل.",
  "تحتاج كتابة تاريخ اللاعب إلى التمييز بين الواقعة الموثقة والقراءة التحريرية التي تشرح سياقها للقارئ.",
  "تظهر السنوات في هذا النص لتثبيت التسلسل الزمني، ولا تعني إضافة أي لقب أو إحصائية غير مذكورة في المصدر.",
  "تساعد المراجعة على منع خلط الأسماء والأحداث، خصوصا عندما تتناول المقالات مسيرات طويلة ومتعددة المحطات.",
].join(" ");

const wiki = {
  text: sourceText,
  pageTitle: "رابح ماجر",
  image: "https://upload.wikimedia.org/wikipedia/commons/a/a1/Rabah_Madjer_1982.jpg",
  sourceUrl: "https://ar.wikipedia.org/wiki/رابح_ماجر",
};

function imageInfo(file) {
  return {
    title: `File:${file}`,
    imageinfo: [{
      thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/${file}/1400px-${file}`,
      url: `https://upload.wikimedia.org/wikipedia/commons/a/a1/${file}`,
      mime: "image/jpeg", width: 1400, size: 200000,
    }],
  };
}

async function fixtureFetch(url) {
  const u = new URL(url);
  if (u.hostname === "ar.wikipedia.org" && (u.searchParams.get("prop") || "").includes("extracts")) {
    return { query: { pages: { "1": { title: "رابح ماجر", extract: sourceText, original: { source: wiki.image } } } } };
  }
  if (u.hostname === "ar.wikipedia.org") {
    return { query: { pages: { "1": {
      title: "رابح ماجر",
      images: [
        { title: "File:Rabah_Madjer_1982.jpg" },
        { title: "File:Rabah_Madjer_1986.jpg" },
        { title: "File:Rabah_Madjer_1990.jpg" },
        { title: "File:Flag_of_Algeria.svg" },
      ],
      langlinks: [{ lang: "en", title: "Rabah Madjer" }],
    } } } };
  }
  if (u.hostname === "commons.wikimedia.org" && u.searchParams.get("titles")) {
    const titles = u.searchParams.get("titles").split("|").filter(Boolean);
    return { query: { pages: Object.fromEntries(titles.map((title, i) => [String(i + 1), imageInfo(title.replace(/^File:/i, ""))])) } };
  }
  if (u.hostname === "commons.wikimedia.org") return { query: { pages: {} } };
  throw new Error(`Unexpected fixture URL: ${u.hostname}`);
}

function validArticleText() {
  const paragraph = "تقدم هذه القراءة شرحا تحريريا مستقلا للسياق، وتربط المحطات ببعضها بطريقة واضحة تساعد القارئ على فهم المسار من دون اختلاق تفاصيل أو إضافة ادعاءات جديدة. ";
  return "## مدخل تاريخي\n" + paragraph.repeat(12) +
    "\n## التسلسل والمحطات\n" + paragraph.repeat(12) +
    "\n### قراءة في السياق\n" + paragraph.repeat(12) +
    "\n## الدلالة الكروية\n" + paragraph.repeat(12) +
    "\n### خلاصة\n" + paragraph.repeat(12) +
    "\n## خاتمة\n" + paragraph.repeat(12) + " وتظهر سنة 1982 هنا لأنها واردة في دفتر الوقائع.";
}

test("entityKey distinguishes a historical article from the ordinary profile", () => {
  assert.notEqual(entityKey(historyTitle(topic)), entityKey(topic.name));
  assert.match(historyTitle(topic), /^ملف تاريخي عن رابح ماجر/);
});

test("fact and number guards accept sourced numbers and reject an invented year", () => {
  const facts = extractFacts(topic, wiki);
  const text = validArticleText();
  const valid = validateGeneratedText(text, facts.packet, facts.raw);
  assert.equal(valid.ok, true, valid.reason);
  const invalid = validateGeneratedText(text.replace("1982", "1999"), facts.packet, facts.raw);
  assert.equal(invalid.ok, false);
  assert.match(invalid.reason, /1999/);
});

test("image guard removes generic URLs and duplicate files", () => {
  const images = cleanImages([
    "https://upload.wikimedia.org/wikipedia/commons/Madeira_2018.jpg",
    "https://upload.wikimedia.org/wikipedia/commons/a/a1/Rabah_Madjer_1982.jpg",
    "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Rabah_Madjer_1982.jpg/1400px-Rabah_Madjer_1982.jpg",
    "https://upload.wikimedia.org/wikipedia/commons/a/a2/Rabah_Madjer_1986.jpg",
    "https://upload.wikimedia.org/wikipedia/commons/a/a3/Rabah_Madjer_1990.jpg",
  ]);
  assert.equal(images.length, 3);
  assert.equal(new Set(images.map(x => x.file)).size, 3);
  assert.equal(images.some(x => /Madeira/i.test(x.url)), false);
});

test("full build uses three related images and produces safe HTML", async () => {
  const article = await buildHistoryArticle(topic, {
    fetchJson: fixtureFetch,
    generateText: async () => validArticleText(),
    env: {},
  });
  assert.equal(article.images.length, 3);
  assert.equal((article.html.match(/<img\b/g) || []).length, 3);
  assert.match(article.html, /KOROVA_HISTORY_V1/);
  assert.match(article.html, /history-source/);
  assert.equal(article.html.includes("Madeira_2018"), false);
});

test("preview writes only an HTML preview and never calls Blogger", async () => {
  let written = "";
  let bloggerCalled = false;
  const result = await runHistory({
    publish: false,
    topic: topic.name,
    fetchJson: fixtureFetch,
    generateText: async () => validArticleText(),
    writeFile: async (name, content) => { written = `${name}:${content.length}`; },
    blogger: {
      listTitles: async () => { bloggerCalled = true; return []; },
      publish: async () => { bloggerCalled = true; },
    },
    env: {},
  });
  assert.equal(result.ok, true);
  assert.equal(result.preview, true);
  assert.match(written, /^history-preview\.html:/);
  assert.equal(bloggerCalled, false);
});

test("duplicate historical title is skipped before generation or publication", async () => {
  let generated = false;
  let published = false;
  const result = await runHistory({
    publish: true,
    topic: topic.name,
    blogger: {
      listTitles: async () => [historyTitle(topic)],
      publish: async () => { published = true; },
    },
    generateText: async () => { generated = true; return validArticleText(); },
    env: {},
  });
  assert.equal(result.skipped, true);
  assert.equal(generated, false);
  assert.equal(published, false);
});

test("publish path calls the injected Blogger client once", async () => {
  let publishCalls = 0;
  const result = await runHistory({
    publish: true,
    topic: topic.name,
    fetchJson: fixtureFetch,
    generateText: async () => validArticleText(),
    blogger: {
      listTitles: async () => [],
      publish: async article => {
        publishCalls++;
        assert.equal(article.images.length, 3);
        return { url: "https://blog.test/history-1" };
      },
    },
    env: { HISTORY_PUBLISH_LIVE: "0" },
  });
  assert.equal(result.ok, true);
  assert.equal(result.draft, true);
  assert.equal(result.url, "https://blog.test/history-1");
  assert.equal(publishCalls, 1);
});

test("Blogger client checks live and draft titles and never retries the publish POST", async () => {
  const calls = [];
  const fakeFetch = async (url, options = {}) => {
    calls.push({ url, options });
    if (url === "https://oauth2.googleapis.com/token") return { access_token: "fixture-token" };
    if (options.method === "POST") return { url: "https://blog.test/draft-1" };
    return { items: [] };
  };
  const client = await createBloggerClient({
    GOOGLE_CLIENT_ID: "id",
    GOOGLE_CLIENT_SECRET: "secret",
    GOOGLE_REFRESH_TOKEN: "refresh",
    HISTORY_BLOG_ID: "blog-id",
  }, fakeFetch);
  await client.listTitles();
  const listUrls = calls.filter(x => x.options.method !== "POST").map(x => x.url);
  assert.equal(listUrls.some(x => x.includes("status=LIVE")), true);
  assert.equal(listUrls.some(x => x.includes("status=DRAFT")), true);
  await client.publish({ title: "t", html: "<p>x</p>", labels: [], description: "d" }, false);
  const publishCall = calls.find(x => x.options.method === "POST" && x.url.includes("blogger"));
  assert.equal(publishCall.options.retries, 0);
  assert.match(publishCall.url, /isDraft=true/);
});
