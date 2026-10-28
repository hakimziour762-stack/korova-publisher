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
  historyHtmlNeedsRepair,
  repairHistoryHtml,
  runHistory,
  strictFileMatch,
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
      mime: /\.png$/i.test(file) ? "image/png" : "image/jpeg", width: 1400, size: 200000,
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
        { title: "File:Football_Spain.png" },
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
  const sourcedOutsidePacket = validateGeneratedText(
    text + "\nكانت سنة 1893 محطة إضافية موثقة في المصدر الكامل.",
    facts.packet,
    facts.raw + " وانضم الفريق إلى المنافسة في موسم 1893–94."
  );
  assert.equal(sourcedOutsidePacket.ok, true, sourcedOutsidePacket.reason);
});

test("thousands separators stay one sourced number instead of becoming 40 and 000", () => {
  const facts = extractFacts(topic, wiki);
  const packet = facts.packet + "\n- ورد في المصدر حضور 40000 متفرج في واقعة موثقة.";
  const raw = facts.raw + " ورد أيضا حضور 40000 متفرج في واقعة موثقة.";
  const text = validArticleText() + "\nبلغ الحضور في تلك الواقعة 40,000 متفرج كما ورد في دفتر الوقائع.";
  const valid = validateGeneratedText(text, packet, raw);
  assert.equal(valid.ok, true, valid.reason);
  const invalid = validateGeneratedText(text.replace("40,000", "40,001"), packet, raw);
  assert.equal(invalid.ok, false);
  assert.match(invalid.reason, /40001/);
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

test("club aliases accept team photos but reject a city or an unrelated word", () => {
  const setif = HISTORY_TOPICS.find(x => x.name === "وفاق سطيف");
  const mca = HISTORY_TOPICS.find(x => x.name === "مولودية الجزائر");
  assert.equal(strictFileMatch("Vue aérienne de Sétif (Algérie).jpg", setif, "ES Sétif"), false);
  assert.equal(strictFileMatch("Ess1990.jpg", setif, "ES Sétif"), true);
  assert.equal(strictFileMatch("access denied.jpg", setif, "ES Sétif"), false);
  assert.equal(strictFileMatch("Mca champion 1940.jpg", mca, "MC Alger"), true);
  assert.equal(strictFileMatch("Wydad Casablanca vs Mouloudia d'Alger.jpg", mca, "MC Alger"), true);
});

test("full build uses three related images and produces safe HTML", async () => {
  const article = await buildHistoryArticle(topic, {
    fetchJson: fixtureFetch,
    generateText: async () => validArticleText(),
    env: {},
  });
  assert.equal(article.images.length, 3);
  assert.equal((article.html.match(/<img\b/g) || []).length, 3);
  assert.match(article.html, /KOROVA_HISTORY_V2/);
  assert.equal(article.html.includes("history-source"), false);
  assert.equal(/<a\b[^>]*wikipedia\.org/i.test(article.html), false);
  assert.equal(article.html.includes("Madeira_2018"), false);
  assert.equal(article.html.includes("Football_Spain"), false);
  assert.equal(article.images.some(url => /Rabah_Madjer_1990/.test(url)), true, "generic PNG must be replaced by the next related photo");
});

test("topic template changes its identity and keeps all three photos visible", () => {
  const images = [1, 2, 3].map(i => ({ url: `https://upload.wikimedia.org/photo-${i}.jpg`, file: `photo-${i}.jpg` }));
  const input = {
    title: "معاينة تاريخية", content: "## الإنجازات\nفاز رابح ماجر بلقب موثق في سنة 1982.\n## الأحداث\nشارك رابح ماجر في محطة موثقة في سنة 1982.\n## بداية المسيرة\nبدأ رابح ماجر مسيرته في محطة موثقة.\n## محطات الأندية\nلعب رابح ماجر مع أندية موثقة في مسيرته.\n## أسلوب اللعب\nاشتهر رابح ماجر بدوره الكروي في الملعب.\n## الإرث\nبقي رابح ماجر اسما مرتبطا بتاريخ الكرة الجزائرية.",
    images, sourceUrl: "https://ar.wikipedia.org/wiki/test",
  };
  const real = buildArticleHtml({ ...input, topic: HISTORY_TOPICS.find(x => x.name === "ريال مدريد") });
  const barca = buildArticleHtml({ ...input, topic: HISTORY_TOPICS.find(x => x.name === "برشلونة") });
  const player = buildArticleHtml({ ...input, topic });
  assert.match(real, /class="korova-club-report"/);
  assert.match(real, /--accent:#d4af37/);
  assert.match(real, /<h1 itemprop="name">تاريخ ريال مدريد<\/h1>/);
  assert.match(barca, /--accent:#7aa7ff/);
  assert.match(barca, /<h1 itemprop="name">تاريخ برشلونة<\/h1>/);
  assert.match(player, /<h1 itemprop="name">مسيرة رابح ماجر<\/h1>/);
  for (const html of [real, barca, player]) {
    assert.equal((html.match(/<img\b/g) || []).length, 3);
    assert.match(html, /history-photo-2/);
    assert.match(html, /history-photo-3/);
    assert.match(html, /loading="eager"/);
    assert.equal(html.includes("display:none"), false);
    assert.equal((html.match(/class="club-stat club-fact"/g) || []).length, 6);
    assert.match(html, /<h2>الإنجازات<\/h2>/);
    assert.match(html, /<h2>الأحداث<\/h2>/);
    assert.match(html, /فاز رابح ماجر بلقب موثق/);
    assert.match(html, /شارك رابح ماجر في محطة موثقة/);
    assert.match(html, /<h2>بداية المسيرة<\/h2>/);
    assert.match(html, /<h2>محطات الأندية<\/h2>/);
    assert.match(html, /<h2>أسلوب اللعب<\/h2>/);
    assert.match(html, /<h2>الإرث<\/h2>/);
    for (const forbidden of ["كلمة في الملف", "عدد الكلمات", "محاور تحريرية", "فقرات", "3 صور مرتبطة", "بطاقة الملف", "زاوية القراءة"]) {
      assert.equal(html.includes(forbidden), false, `forbidden visible card text: ${forbidden}`);
    }
  }
  assert.throws(() => buildArticleHtml({ ...input, topic, images: images.slice(0, 2) }), /3 صور/);
});

test("legacy published HTML is rebuilt with topic cards and no stats or source link", () => {
  const images = [1, 2, 3].map(i => ({ url: `https://upload.wikimedia.org/legacy-${i}.jpg` }));
  const content = "## الإنجازات\nفاز رابح ماجر بلقب موثق في سنة 1982.\n## الأحداث\nشارك رابح ماجر في محطة موثقة في سنة 1982.\n## المسيرة\nبدأ رابح ماجر مسيرته الكروية في محطة موثقة.\n## محطات الأندية\nلعب رابح ماجر مع أندية موثقة في مسيرته.\n## الأسلوب\nاشتهر رابح ماجر بدوره الكروي في الملعب.\n## الإرث\nبقي رابح ماجر اسما مرتبطا بتاريخ الكرة الجزائرية.";
  const current = buildArticleHtml({ topic, title: "ملف قديم", content, images });
  const legacy = current.replace("KOROVA_HISTORY_V2", "KOROVA_HISTORY_V1")
    .replace('<main class="club-content">', '<div class="club-info"><p>972 كلمة في الملف</p><h2>بطاقة الملف</h2><h2>زاوية القراءة</h2></div><main class="club-content">')
    .replace("</main>", '<p class="history-source"><a href="https://ar.wikipedia.org/wiki/test">ويكيبيديا</a></p></main>');
  assert.equal(historyHtmlNeedsRepair(legacy), true);
  const repaired = repairHistoryHtml(legacy);
  assert.equal(repaired.changed, true);
  assert.equal(historyHtmlNeedsRepair(repaired.html), false);
  assert.equal((repaired.html.match(/<img\b/g) || []).length, 3);
  assert.equal((repaired.html.match(/class="club-stat club-fact"/g) || []).length, 6);
  for (const forbidden of ["كلمة في الملف", "بطاقة الملف", "زاوية القراءة", "history-source", "wikipedia.org/wiki/"]) {
    assert.equal(repaired.html.includes(forbidden), false, forbidden);
  }
  assert.match(repaired.html, /فاز رابح ماجر بلقب موثق/);
  assert.match(repaired.html, /legacy-1\.jpg/);
  assert.equal(repairHistoryHtml(repaired.html).changed, false, "a repaired post must be idempotent");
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
    if (options.method === "POST") return { id: "draft-1" }; /* Blogger draft may omit public url. */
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
  const draft = await client.publish({ title: "t", html: "<p>x</p>", labels: [], description: "d" }, false);
  assert.equal(draft.url, "https://www.blogger.com/blog/post/edit/blog-id/draft-1");
  const publishCall = calls.find(x => x.options.method === "POST" && x.url.includes("blogger"));
  assert.equal(publishCall.options.retries, 0);
  assert.match(publishCall.url, /isDraft=true/);
});
