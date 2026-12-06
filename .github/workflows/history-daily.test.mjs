import test from "node:test";
import assert from "node:assert/strict";
import {
  DAILY_CATEGORIES,
  OFFICIAL_TOPIC_SOURCES,
  buildDailyArticle,
  cleanGeneratedDraft,
  createTextSanitizer,
  fetchOfficialSources,
  officialArticleImages,
  officialArticleText,
  officialImageKey,
  isHistoryPost,
  runDailyHistory,
  selectOfficialImages,
  validateDailyText,
  verifyOfficialImage,
} from "./history-daily.mjs";
import { HISTORY_TOPICS, buildArticleHtml, historyTitle } from "./history-articles.mjs";
import { discoverOfficialTopics, parseCafSearch, parseDiscoverySitemap, relatedEntries, typeOf } from "./history-discovery.mjs";

const gapless = { HISTORY_HTTP_GAP_MS: "0", HISTORY_DISCOVERY: "0" };
function longArticle() {
  const p = "تحافظ هذه القراءة على السياق التاريخي وتشرح دلالة المحطات بأسلوب مستقل من دون إضافة وقائع أو أرقام جديدة. ";
  return "## مدخل\n" + p.repeat(45) + "\n## محطات\n" + p.repeat(45) + "\n### تحليل\n" + p.repeat(45);
}
function shortArticle() {
  return `## مدخل تاريخي
تقدم هذه القراءة المحطات الأساسية بأسلوب واضح ومختصر.

تربط الأحداث بسياقها من دون إضافة معلومات خارج المصادر.

## قراءة في المحطات
تشرح الفقرة أثر المرحلة الأولى في المسار العام.

### دلالة المسار
تتناول الفقرة المرحلة التالية بزاوية مختلفة عن السابق.

توضح الخاتمة أهمية حفظ الذاكرة الرياضية للأجيال.

تبقى الوقائع الرسمية هي المرجع في فهم هذه المحطات.`;
}
function fakeArticle(topic) {
  return { title: historyTitle(topic), description: "d", labels: [], words: 300, images: ["1", "2", "3"], sources: [{}, {}], html: `<article>${topic.name}</article>` };
}
function officialPage(id, title = "Official history") {
  const p1 = `This official football article documents the history of the club and its most important matches with enough context for an independent editorial reading of the events and their meaning across different seasons and competitions in modern football history for ${title}.`;
  const p2 = `The official record explains how the team developed through important finals and championships while preserving the memory of the players coaches and supporters who shaped those historical moments on the football field for ${title}.`;
  const p3 = `A further official account places the competition and its participants in context and connects the documented achievement with the wider history of international club football without relying on an encyclopedia or an unattributed photograph for ${title}.`;
  return `<html><head><meta property="og:image" content="https://cdn.official.test/${id}.jpg"><title>${title}</title></head><body><article><p>${p1}</p><p>${p2}</p><p>${p3}</p><img src="https://cdn.official.test/${id}.jpg" alt="${title}"></article></body></html>`;
}
function discoveredEntries(urls) {
  return urls.flatMap(url => parseDiscoverySitemap(`<url><loc>${url}</loc></url>`));
}
function discoveryCache(entries) {
  return { entriesPromise: Promise.resolve({ entries, errors: [] }) };
}
function category(id) {
  return DAILY_CATEGORIES.find(item => item.id === id);
}

test("daily plan has six categories and an official-source candidate for each", () => {
  assert.equal(DAILY_CATEGORIES.length, 6);
  for (const category of DAILY_CATEGORIES) {
    assert.equal(HISTORY_TOPICS.some(topic => category.match(topic) && OFFICIAL_TOPIC_SOURCES[topic.name]), true, category.label);
  }
  assert.equal(Object.values(OFFICIAL_TOPIC_SOURCES).flat().some(source => /wikipedia|wikimedia/i.test(source.url)), false);
});

test("discovery creates a new official club candidate and blocks an already known entity", async () => {
  const entries = discoveredEntries([
    "https://inside.fifa.com/news/northbridge-club-history",
    "https://inside.fifa.com/news/northbridge-120th-anniversary",
  ]);
  const options = { category: category("clubs"), metadataFetchText: async () => "", limit: 4 };
  const topics = await discoverOfficialTopics({ ...options, cache: discoveryCache(entries) });
  assert.equal(topics.length, 1);
  assert.equal(topics[0].discovered, true);
  assert.equal(topics[0].officialSources.length, 2);
  assert.match(String(topics[0].imageInclude), /northbridge/i);
  const known = await discoverOfficialTopics({
    ...options, cache: discoveryCache(entries),
    knownTopics: [{ name: "Northbridge", officialSources: [{ url: "https://club.test/northbridge-history" }] }],
  });
  assert.deepEqual(known, []);
  const published = await discoverOfficialTopics({ ...options, cache: discoveryCache(entries), excludeTerms: new Set(["northbridge"]) });
  assert.deepEqual(published, []);
});

test("a single cross-publisher entity mention is not independent corroboration", async () => {
  const entries = discoveredEntries([
    "https://inside.fifa.com/news/ajax-celebrate-120th-anniversary",
    "https://www.cafonline.com/news/ajax-anniversary-tribute",
  ]);
  const topics = await discoverOfficialTopics({ category: category("clubs"), cache: discoveryCache(entries), metadataFetchText: async () => "" });
  assert.deepEqual(topics, []);
});

test("exceptional discovery joins the same disaster but not a different one", async () => {
  const entries = discoveredEntries([
    "https://www.cafonline.com/news/statement-25th-anniversary-zambia-air-disaster-libreville-1993",
    "https://inside.fifa.com/news/gianni-infantino-pays-tribute-victims-1993-air-disaster-zambia-visit",
    "https://inside.fifa.com/news/munich-air-disaster-1958-anniversary",
  ]);
  const topics = await discoverOfficialTopics({ category: category("exceptional"), cache: discoveryCache(entries), metadataFetchText: async () => "" });
  assert.equal(topics.length, 1);
  assert.equal(topics[0].officialSources.some(source => /munich/i.test(source.url)), false);
  assert.equal(topics[0].officialSources.length, 2);
});

test("FIFA CMS programme tags cannot remove an otherwise valid disaster source", async () => {
  const entries = discoveredEntries([
    "https://www.cafonline.com/news/zambia-remembers-gabon-1993-plane-crash-heroes",
    "https://www.cafonline.com/news/statement-by-caf-president-on-25th-anniversary-zambia-air-disaster",
    "https://inside.fifa.com/news/gianni-infantino-pays-tribute-victims-1993-air-disaster-zambia-visit",
  ]);
  const topics = await discoverOfficialTopics({
    category: category("exceptional"), cache: discoveryCache(entries),
    metadataFetchText: async () => `<meta property="og:title" content="Gianni Infantino pays tribute to victims of the 1993 air disaster"><meta name="description" content="FIFA President pays tribute to the victims of the 1993 air crash involving the Zambia national team."><script>{"semanticTags":["FIFA Forward","Organisation"]}</script>`,
  });
  assert.equal(topics.length, 1);
  assert.equal(topics[0].officialSources.some(source => /inside\.fifa\.com/.test(source.url)), true);
});

test("discovered labels keep the entity instead of a truncated headline", async () => {
  const entries = discoveredEntries([
    "https://www.cafonline.com/news/mamelodi-sundowns-history-in-caf-champions-league-finals",
    "https://www.cafonline.com/news/mamelodi-sundowns-as-far-the-classic",
  ]);
  entries[0].title = "Mamelodi Sundowns' history in TotalEnergies CAF Champions League finals";
  entries[0].englishTitle = entries[0].title;
  const topics = await discoverOfficialTopics({ category: category("clubs"), cache: discoveryCache(entries), metadataFetchText: async () => "" });
  assert.equal(topics[0]?.name, "Mamelodi Sundowns");
});

test("CAF discovery rejects a current high-profile friendly even when it names a historic club", () => {
  const entries = parseCafSearch(JSON.stringify({ items: [{ item: {
    title: "Kenya to inaugurate stadium with high-profile friendly",
    description: "Dutch club Ajax are set to play a friendly in January 2027.",
    url: "/news/kenya-inaugurate-stadium-high-profile-friendly", tags: ["News"],
  } }] }));
  assert.equal(entries[0].score, 0);
});

test("meta preamble and writing instructions are removed without a length target", () => {
  const cleaned = cleanGeneratedDraft("إليك ملفًا بين 1000 و1200 كلمة.\n" + longArticle() + "\nعدد الكلمات المطلوبة 950");
  assert.equal(cleaned.includes("1000"), false);
  assert.match(cleaned, /^## مدخل/);
});

test("sanitizer removes copied and unsupported numeric sentences only", () => {
  const source = "هذه جملة تاريخية موثقة تحتوي على اثنتي عشرة كلمة متتالية لاختبار النسخ الحرفي بوضوح.";
  const sanitize = createTextSanitizer(source);
  const output = sanitize(`${source}\nهذه واقعة في عام 1999 غير موجودة في المصدر.\nهذه جملة مستقلة آمنة.`);
  assert.equal(output.includes("هذه جملة تاريخية"), false);
  assert.equal(output.includes("1999"), false);
  assert.equal(output.includes("آمنة"), true);
});

test("official extractor removes scripts and keeps article paragraphs", () => {
  const text = officialArticleText(`<script>ignore this football text</script><article><p>${"An official football history paragraph with enough detail to remain in the extracted source text. ".repeat(3)}</p></article>`);
  assert.match(text, /official football history/);
  assert.equal(text.includes("ignore this"), false);
});

test("official images dedupe responsive variants and reject site artwork", () => {
  const uefaOriginal = "https://editorial.uefa.com/resources/abc/final.jpeg";
  const uefaVariant = "https://editorial.uefa.com/resources/abc/format/wide1/final.jpeg?imwidth=158";
  const fifaA = "https://digitalhub.fifa.com/m/asset123/original/photo.jpg";
  const fifaB = "https://digitalhub.fifa.com/m/asset123/webimage-photo.png";
  assert.equal(officialImageKey(uefaOriginal), officialImageKey(uefaVariant));
  assert.equal(officialImageKey(fifaA), officialImageKey(fifaB));
  assert.equal(officialImageKey("https://www.fcbarcelona.com/fcbarcelona/photo/2024/x/photo.jpg"), officialImageKey("https://www.fcbarcelona.com/photo-resources/2024/x/photo.jpg?width=1200"));
  assert.equal(officialImageKey("https://copaamerica-imagens-prod.s3.sa-east-1.amazonaws.com/trophy.jpg"), officialImageKey("https://images.copaamerica.com/trophy.jpg"));
  const images = officialArticleImages(`<meta property="og:image" content="${uefaOriginal}"><article><img src="${uefaVariant}" alt="Final"><img src="https://www.uefa.com/share/logo.png" alt="logo"></article>`, "https://www.uefa.com/article");
  assert.equal(images.length, 1);
  assert.equal(images[0].url, uefaOriginal);
});

test("official extractor keeps captioned FIFA gallery images and extensionless transform assets", () => {
  const html = `<meta property="og:image" content="https://digitalhub.fifa.com/transform/abc/Brazilian-legend-Pele"><article><div style="background-image:url(&#x27;https://digitalhub.fifa.com/m/gallery1/webimage-pele-jpg.png?tx=c_fill&amp;format=avif&#x27;),url(&#x27;https://digitalhub.fifa.com/m/gallery1/webimage-pele-jpg.png?tx=c_fill&amp;format=webp&#x27;)"></div><h4>Pele lifts the Jules Rimet trophy</h4><img src="https://digitalhub.fifa.com/transform/tiny/Pele?io=transform%3Afill%2Cwidth%3A50&format=webp" alt="Pele"><img src="https://digitalhub.fifa.com/m/605981858ebaad97/webimage-129802200HC016_FIFA_Executi.png" alt=""><img src="https://media.asroma.com/prod/images/original/calendar-sidebar-banner-en-base.png" alt="Never miss a thing"><img src="https://www.inter.it/images/og.png" alt=""><img src="https://www.cafonline.com/media/e5joy0ul/cafonline.jpg?width=1200" alt=""></article>`;
  const images = officialArticleImages(html, "https://inside.fifa.com/news/pele");
  assert.equal(images.length, 2);
  assert.equal(images.some(image => image.url.includes("/transform/abc/")), true);
  const gallery = images.find(image => image.url.includes("/m/gallery1/"));
  assert.match(gallery.url, /format=webp/);
  assert.equal(gallery.alt, "Pele lifts the Jules Rimet trophy");
});

test("image verification rejects an empty body and accepts real WebP bytes", async () => {
  const emptyFetch = async (_url, options) => new Response(options.method === "GET" ? new Uint8Array() : null, { status: 200, headers: { "content-type": "image/webp", "content-length": "0" } });
  assert.equal(await verifyOfficialImage({ url: "https://cdn.test/empty.webp" }, { fetchImpl: emptyFetch }), false);
  const bytes = new Uint8Array(600);
  bytes.set([...new TextEncoder().encode("RIFF")], 0);
  bytes.set([...new TextEncoder().encode("WEBP")], 8);
  const validFetch = async () => new Response(bytes, { status: 200, headers: { "content-type": "image/webp" } });
  assert.equal(await verifyOfficialImage({ url: "https://cdn.test/valid.webp" }, { fetchImpl: validFetch }), true);
});

test("Contentful proxy images are canonicalized to the working asset host", () => {
  const images = officialArticleImages(`<article><img src="https://contentfulproxy.stadion.io/account/asset/file.jpg?fm=webp" alt="History"></article>`, "https://www.liverpoolfc.com/news/history");
  assert.equal(images[0].url, "https://images.ctfassets.net/account/asset/file.jpg?fm=webp");
});

test("responsive source tags keep the large WebP asset instead of a tiny img", () => {
  const html = `<article><picture><source srcset="https://digitalhub.fifa.com/transform/ghana/Boateng?io=transform%3Afill%2Cwidth%3A720&format=avif" type="image/avif"><source srcset="https://digitalhub.fifa.com/transform/ghana/Boateng?io=transform%3Afill%2Cwidth%3A720&format=webp" type="image/webp"><img src="https://digitalhub.fifa.com/transform/ghana/Boateng?io=transform%3Afill%2Cwidth%3A50&format=webp" alt="Boateng brothers at South Africa 2010"></picture></article>`;
  const images = officialArticleImages(html, "https://inside.fifa.com/news/africa");
  assert.equal(images.length, 1);
  assert.match(images[0].url, /width%3A720/);
  assert.match(images[0].url, /format=webp/);
  assert.equal(images[0].alt, "Boateng brothers at South Africa 2010");
});

test("source imageOnly admits only the vetted historical asset", async () => {
  const topic = { name: "قضية كالتشيوبولي", type: "قصة" };
  const official = { fetched: [
    { url: "https://inter.it/history", title: "Inter history", publisher: "Inter", imageOnly: /2006/i, images: [
      { url: "https://inter.it/2005-team.jpg", alt: "" }, { url: "https://inter.it/2006-team.jpg", alt: "" }, { url: "https://inter.it/2026-team.jpg", alt: "" },
    ] },
    ...["a", "b"].map(id => ({ url: `https://figc.it/${id}`, title: id, publisher: "FIGC", images: [{ url: `https://figc.it/${id}.jpg`, alt: "Calciopoli" }] })),
  ] };
  const images = await selectOfficialImages(topic, official, { verifyImage: async () => true });
  assert.equal(images.length, 3);
  assert.equal(images.some(image => image.url.includes("2026-team")), false);
  assert.equal(images.some(image => image.url.includes("2005-team")), false);
});

test("known wrong official sentences never enter the editorial fact packet", async () => {
  const topic = { name: "فضيحة خيخون", type: "قصة" };
  const wrong = `<p>Cameroon stunned defending champions Argentina 1-0 in USA 1994’s curtain-raiser en route to reaching the Round of 16 in a football match.</p><p>In a volcanic, 16-1 upset, however, they were stunned in Korea/Japan 2002’s opening match by Senegal in a football game.</p><p>This was the first time an African team emerged victorious at a World Cup according to this incorrect football sentence.</p>`;
  const official = await fetchOfficialSources(topic, { fetchText: async url => officialPage(url, "Algeria 1982").replace("<article>", `<article>${wrong}`) });
  assert.match(official.facts.packet, /Algeria 1982/);
  assert.equal(/USA 1994|16-1 upset|first time an African team emerged victorious/.test(official.facts.packet), false);
});

test("topic fact filter keeps the central Gijon account and excludes image-only pages", async () => {
  const topic = { name: "فضيحة خيخون", type: "قصة" };
  const irrelevant = Array.from({ length: 18 }, (_, index) => `<p>Die deutsche Mannschaft wird in diesem allgemeinen Abschnitt Nummer ${index} mit ausfuehrlichem aber fuer den historischen Kern unwichtigem Text beschrieben.</p>`).join("");
  const dfbPage = `<article>
    ${irrelevant}
    <p>Die FIFA Weltmeisterschaft 2026 findet in den USA Kanada und Mexiko statt und dieser aktuelle Kalenderhinweis gehoert nicht zum historischen Kernsachverhalt des vorliegenden Artikels.</p>
    <p>Das Ballgeschiebe beim 1:0 gegen Österreich ging als Schmach von Gijon in die Annalen ein. Beide Teams hatten sich nach dem fruehen Tor von Horst Hrubesch stillschweigend auf das Resultat geeinigt und es reichte beiden zum Weiterkommen.</p>
    <p>Wegen des Ballgeschiebes gegen Österreich finden fortan alle letzten Gruppenspiele gleichzeitig statt. Diese Regel galt erstmals bei der WM 1986 und beantwortete die internationale Kritik an der vorherigen Turnierordnung.</p>
  </article>`;
  const official = await fetchOfficialSources(topic, {
    fetchText: async url => url.includes("dfb.de") ? dfbPage : officialPage("general", "Algeria 1982"),
  });
  const dfb = official.factSources.find(source => source.publisher === "DFB");
  assert.ok(dfb);
  assert.match(dfb.facts.join("\n"), /Hrubesch/);
  assert.match(dfb.facts.join("\n"), /Gruppenspiele gleichzeitig/);
  assert.equal(dfb.facts.some(fact => /2026/.test(fact)), false);
  assert.equal(official.factSources.some(source => source.publisher === "CAF"), false);
});

test("official disaster facts retain dated aircraft sentences", async () => {
  const topic = { name: "كارثة سوبرغا الجوية", type: "قصة" };
  const crashPage = `<article>
    <p>On 4 May 1949, the aeroplane that was carrying the Granata side back to Italy after playing a friendly against Benfica in Lisbon crashed into the Superga hill.</p>
    <p>Thirty one people lost their lives and Italian football suddenly found itself mourning the loss of one of the strongest teams in its history.</p>
    <p>The official museum preserves the shirts and personal objects of the players so that later generations can understand the scale of the loss and the importance of remembrance.</p>
  </article>`;
  const official = await fetchOfficialSources(topic, {
    fetchText: async url => url.includes("figc.it") ? crashPage : officialPage("torino", "Superga 1949"),
  });
  assert.match(official.facts.packet, /On 4 May 1949/);
  assert.match(official.facts.packet, /Thirty one people/);
});

test("one failed official page does not erase the other official pages", async () => {
  const topic = HISTORY_TOPICS.find(item => item.name === "رابح ماجر");
  const urls = OFFICIAL_TOPIC_SOURCES[topic.name].map(source => source.url);
  const official = await fetchOfficialSources(topic, {
    fetchText: async url => {
      if (url === urls[0]) { const error = new Error("HTTP 429 من inside.fifa.com"); error.status = 429; throw error; }
      return officialPage(url === urls[1] ? "second" : "third", url);
    },
  });
  assert.equal(official.factSources.length, 2);
  assert.equal(official.sourceErrors.length, 1);
  assert.match(official.facts.packet, /UEFA|FC Porto/);
});

test("image selection verifies three distinct official photos and skips a broken one", async () => {
  const topic = { name: "رابح ماجر", type: "لاعب" };
  const official = { fetched: ["a", "b", "c", "d"].map(id => ({
    url: `https://official.test/${id}`, title: id, publisher: "Official",
    images: [{ url: `https://cdn.official.test/${id}.jpg`, alt: `Rabah Madjer ${id}` }],
  })) };
  const images = await selectOfficialImages(topic, official, { verifyImage: async image => !image.url.includes("/a.jpg") });
  assert.equal(images.length, 3);
  assert.deepEqual(images.map(image => image.publisher), ["Official", "Official", "Official"]);
  assert.equal(images.some(image => image.url.includes("/a.jpg")), false);
  assert.equal(new Set(images.map(image => image.sourceUrl)).size, 3);
});

test("topic image rules reject a working but unrelated official photo", async () => {
  const topic = { name: "دييغو مارادونا", type: "لاعب" };
  const official = { fetched: ["unrelated", "a", "b", "c"].map(id => ({
    url: `https://official.test/${id}`, title: id, publisher: "Official",
    images: [{ url: `https://cdn.official.test/${id}.jpg`, alt: id === "unrelated" ? "Another team celebrates" : `Diego Maradona ${id}` }],
  })) };
  const images = await selectOfficialImages(topic, official, { verifyImage: async () => true });
  assert.equal(images.length, 3);
  assert.equal(images.some(image => image.sourceUrl.includes("unrelated")), false);
  assert.equal(images.every(image => /Maradona/i.test(image.alt)), true);
});

test("a dedicated official page can supply an unlabelled photo but not an unrelated labelled one", async () => {
  const topic = { name: "ريال مدريد", type: "نادي" };
  const official = { fetched: [
    { url: "https://uefa.com/madrid-s-european-cup-finals", title: "Madrid finals", publisher: "UEFA", images: [
      { url: "https://cdn.test/final-1960.jpg", alt: "" },
      { url: "https://cdn.test/other-team.jpg", alt: "Another club celebrates" },
    ] },
    { url: "https://uefa.com/madrid-greatest-games", title: "Madrid games", publisher: "UEFA", images: [{ url: "https://cdn.test/final-2014.jpg", alt: "" }] },
    { url: "https://uefa.com/real-madrid-history", title: "Madrid history", publisher: "UEFA", images: [{ url: "https://cdn.test/final-2016.jpg", alt: "" }] },
  ] };
  const images = await selectOfficialImages(topic, official, { verifyImage: async () => true });
  assert.equal(images.length, 3);
  assert.equal(images.some(image => image.url.includes("other-team")), false);
});

test("daily validator has no 800-word floor", () => {
  const text = shortArticle();
  const check = validateDailyText(text, { packet: "وقائع رسمية", raw: "Official football source text" });
  assert.equal(check.ok, true, check.reason);
  assert.equal(check.words < 800, true);
});

test("daily validator rejects repeated headings and paragraphs", () => {
  const facts = { packet: "وقائع رسمية", raw: "Official football source text" };
  const repeatedHeading = shortArticle().replace("### دلالة المسار", "### قراءة في المحطات");
  assert.equal(validateDailyText(repeatedHeading, facts).ok, false);
  const repeatedParagraph = shortArticle().replace("تبقى الوقائع الرسمية هي المرجع في فهم هذه المحطات.", "تقدم هذه القراءة المحطات الأساسية بأسلوب واضح ومختصر.");
  const check = validateDailyText(repeatedParagraph, facts);
  assert.equal(check.ok, false);
  assert.match(check.reason, /مكرر|الفكرة/);
});

test("builder uses official text and images, shows sources, and never expands by word count", async () => {
  const topic = HISTORY_TOPICS.find(item => item.name === "رابح ماجر");
  let writerCalls = 0;
  const article = await buildDailyArticle(topic, {
    fetchText: async url => officialPage(new URL(url).hostname.replace(/\W/g, "-"), url),
    verifyImage: async () => true,
    generateText: async prompt => {
      writerCalls++;
      const instructions = prompt.user.split("دفتر الوقائع")[0];
      assert.equal(/800|1000|1200|ثمانمئة|ألف كلمة/.test(instructions), false);
      return shortArticle();
    },
  });
  assert.equal(writerCalls, 1);
  assert.equal(article.images.length, 3);
  assert.equal(article.sources.length, 3);
  assert.equal(article.words < 800, true);
  assert.match(article.html, /المصادر الرسمية/);
  assert.match(article.html, /https:\/\/inside\.fifa\.com/);
  assert.equal(/wikipedia|wikimedia/i.test(article.html), false);
  assert.equal((article.html.match(/<img\b/g) || []).length, 3);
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

test("daily run tries a discovered subject before the registered safety net", async () => {
  const fresh = { name: "Northbridge", type: "نادي", discovered: true, discoveryKey: "https://inside.fifa.com/news/northbridge-club-history", discoveryAnchors: ["northbridge"] };
  const attempts = [];
  const result = await runDailyHistory({
    publish: false, count: 1, env: { ...gapless, HISTORY_DISCOVERY: "1" },
    discoverTopics: async () => [fresh],
    buildArticle: async topic => { attempts.push(topic.name); return fakeArticle(topic); },
    writeFile: async () => {},
  });
  assert.equal(result.ok, true);
  assert.deepEqual(attempts, ["Northbridge"]);
  assert.equal(result.articles[0].discovered, true);
});

test("a rejected discovered subject falls back without blocking its category", async () => {
  const fresh = { name: "Northbridge", type: "نادي", discovered: true, discoveryKey: "https://inside.fifa.com/news/northbridge-club-history", discoveryAnchors: ["northbridge"] };
  const attempts = [];
  const result = await runDailyHistory({
    publish: false, count: 1, env: { ...gapless, HISTORY_DISCOVERY: "1" },
    discoverTopics: async () => [fresh],
    buildArticle: async topic => {
      attempts.push(topic.name);
      if (topic.discovered) throw new Error("OFFICIAL_FACTS_INSUFFICIENT");
      return fakeArticle(topic);
    },
    writeFile: async () => {},
  });
  assert.equal(result.ok, true);
  assert.deepEqual(attempts, ["Northbridge", "ريال مدريد"]);
});

test("published discovery anchors stop the same entity returning with a new headline", async () => {
  const oldTopic = { name: "Old headline", type: "نادي", discoveryKey: "https://inside.fifa.com/news/old-headline", discoveryAnchors: ["northbridge"] };
  const content = buildArticleHtml({ topic: oldTopic, title: historyTitle(oldTopic), content: longArticle(), images: [1, 2, 3].map(i => ({ url: `https://cdn.test/old-${i}.jpg` })) });
  const fresh = { name: "New headline", type: "نادي", discovered: true, discoveryKey: "https://inside.fifa.com/news/new-headline", discoveryAnchors: ["northbridge"] };
  const attempts = [];
  const result = await runDailyHistory({
    publish: true, count: 1, env: { ...gapless, HISTORY_DISCOVERY: "1" },
    blogger: {
      listPosts: async () => [{ id: "old", title: historyTitle(oldTopic), status: "DRAFT", published: "2020-01-01T00:00:00Z", content }],
      publish: async () => ({ url: "https://blog.test/new" }),
    },
    discoverTopics: async options => {
      assert.equal(options.excludeTerms.has("northbridge"), true);
      return [fresh];
    },
    buildArticle: async topic => { attempts.push(topic.name); return fakeArticle(topic); },
  });
  assert.equal(result.ok, true);
  assert.equal(attempts.includes("New headline"), false);
  assert.deepEqual(attempts, ["ريال مدريد"]);
});

test("a failed candidate moves to the next official candidate", async () => {
  const attempts = [];
  const result = await runDailyHistory({
    publish: false, count: 1, env: gapless,
    buildArticle: async topic => {
      attempts.push(topic.name);
      if (topic.name === "ريال مدريد") throw new Error("NO_RELEVANT_OFFICIAL_IMAGES");
      return fakeArticle(topic);
    },
    writeFile: async () => {},
  });
  assert.equal(result.ok, true);
  assert.deepEqual(attempts, ["ريال مدريد", "برشلونة"]);
  assert.equal(result.errors.length, 1);
});

test("an official HTTP 429 does not stop the remaining categories", async () => {
  const categories = [];
  const result = await runDailyHistory({
    publish: false, count: 2, env: gapless,
    buildArticle: async topic => {
      categories.push(topic.type);
      if (topic.type === "نادي") throw new Error("HTTP 429 من cafonline.com");
      return fakeArticle(topic);
    },
    writeFile: async () => {},
  });
  assert.equal(result.retry, undefined);
  assert.equal(result.count, 1);
  assert.equal(result.articles[0].category, "بطولات");
  assert.equal(categories.includes("بطولة"), true);
});

test("Seven and News posts never consume a History topic or category", async () => {
  const realMadrid = HISTORY_TOPICS.find(topic => topic.name === "ريال مدريد");
  const foreignPosts = [
    { title: historyTitle(realMadrid), status: "LIVE", published: new Date().toISOString(), labels: ["أسرار التكتيك"], content: "<!-- KOROVA_CONTENT_TYPE:tactical_secrets; -->" },
    { title: "خبر مستقل", status: "LIVE", published: new Date().toISOString(), labels: ["أخبار"], content: "<!-- KOROVA_DIRECT_NEWS_V1; -->" },
  ];
  const attempts = [];
  const result = await runDailyHistory({
    publish: true, count: 1, env: gapless,
    blogger: {
      listPosts: async () => foreignPosts,
      publish: async () => ({ url: "https://blog.test/history-independent" }),
    },
    buildArticle: async topic => { attempts.push(topic.name); return fakeArticle(topic); },
  });
  assert.equal(result.published, 1);
  assert.equal(result.alreadyPublished, 0);
  assert.deepEqual(attempts, ["ريال مدريد"]);
  assert.equal(isHistoryPost(foreignPosts[0]), false);
  assert.equal(isHistoryPost(foreignPosts[1]), false);
  assert.equal(isHistoryPost({ title: historyTitle(realMadrid) }), true);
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
  const images = [1, 2, 3].map(i => ({ url: `https://editorial.uefa.com/repair-${i}.jpg` }));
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
  for (const forbidden of ["كلمة في الملف", "بطاقة الملف", "زاوية القراءة", 'class="history-source"', "wikipedia.org/wiki/"]) {
    assert.equal(updates[0].html.includes(forbidden), false, forbidden);
  }
});

test("unverified history remains unpublished and identifies the missing category", async () => {
  let writes = 0;
  const outcome=await runDailyHistory({count:1,publish:true,env:{...gapless,HISTORY_DAILY_PER_CATEGORY:'2'},
    blogger:{listPosts:async()=>[],publish:async()=>{writes++;}},
    buildArticle:async()=>{throw new Error('NO_RELEVANT_OFFICIAL_IMAGES');},
  });
  assert.equal(writes,0);
  assert.equal(outcome.ok,false);
  assert.deepEqual(outcome.missingCategories,['أندية']);
  assert.equal(outcome.errors.at(-1).code,'NO_VERIFIED_TOPIC');
  assert.equal(outcome.errors.at(-1).attempted,2);
});

test('recent Algeria AFCON story rotates History to another subject without banning Algeria', async () => {
  const seen = [];
  const event = {name:'تتويج الجزائر بكأس أمم أفريقيا 1990',type:'قصة'};
  const distinct = {name:'الجزائر في كأس العالم 2014',type:'قصة'};
  const options = {
    count:5, publish:true, now:new Date('2026-12-05T17:00:00Z'), env:{HISTORY_HTTP_GAP_MS:'0'},
    blogger:{listPosts:async()=>[{title:'ملف تاريخي عن الجزائر بطلة أفريقيا 2019: القصة والمحطات الموثقة',status:'LIVE',published:'2026-12-04T17:00:00Z',labels:['قصص كروية غريبة']}],publish:async article=>({url:'https://example.invalid/'+encodeURIComponent(article.title)})},
    discoverTopics:async({category})=>category.id==='strange'?[event,distinct]:[],
    buildArticle:async topic=>{seen.push(topic.name);return {title:historyTitle(topic),html:'<p>test</p>',images:[]};}
  };
  const result=await runDailyHistory(options);
  assert.ok(!seen.includes(event.name));
  assert.ok(seen.includes(distinct.name));
  assert.equal(result.articles.find(a=>a.category==='قصص كروية غريبة')?.topic,distinct.name);
});


test("a one-off word in the first headline does not hide official corroboration", () => {
  const entries = discoveredEntries([
    "https://inside.fifa.com/news/northbridge-club-history-memorabilia",
    "https://inside.fifa.com/news/northbridge-120th-anniversary",
  ]);
  const frequency = new Map();
  for (const entry of entries) for (const token of entry.tokens) frequency.set(token,(frequency.get(token)||0)+1);
  frequency.total=entries.length;
  const result = relatedEntries(entries[0],entries,frequency);
  assert.equal(result.anchors[0],"northbridge");
  assert.equal(result.related.length,2);
});

test("collective FIFA legends coverage is not a player profile", () => {
  for(const url of ["https://inside.fifa.com/news/fifa-legends-bring-smiles-during-rabat-visits", "https://inside.fifa.com/news/legends-in-moscow-discuss-the-best"]) {
    assert.notEqual(typeOf({url,title:"",description:"Former midfielders and captains gathered for the event."}),"لاعب");
  }
});

test('History does not infer a common subject from Video Vault, Beckons, or generic verbs', () => {
  const inputs = [
    ['history-savoured-as-a-new-chapter-beckons','england-immortality-beckons-for-kane-in-qatar'],
    ['video-vault-ldu-de-quito-s-historic-legacy','video-vault-england-s-hat-trick-hero-makes-history-2910239'],
    ['pioneering-wharton-finally-takes-his-place-1413035','noe-takes-fast-track-to-futsal-history'],
    ['new-chapter-in-history-of-african-womens-football-written','history-written-in-the-san-siro'],
    ['tanzania-eye-history-as-car-seek-farewell-pride-at-chan-2024','cabo-verde-seek-to-write-wafcon-history-against-ghana'],
    ['pickford-we-can-create-our-own-history','fiorentina-create-history-with-maiden-title-2883226']
  ];
  for (const slugs of inputs) {
    const entries=discoveredEntries(slugs.map(slug=>'https://inside.fifa.com/news/'+slug));
    const counts=new Map();
    for (const entry of entries) for (const token of entry.tokens) counts.set(token,(counts.get(token)||0)+1);
    counts.total=entries.length;
    assert.ok(relatedEntries(entries[0],entries,counts).related.length<2, slugs.join(' vs '));
  }
});

test('generic previews and video collections cannot seed a historical piece', async () => {
  const entries=discoveredEntries([
    'https://inside.fifa.com/news/olunga-looks-to-make-history-with-kenya',
    'https://inside.fifa.com/news/video-vault-ldu-de-quito-s-historic-legacy',
    'https://inside.fifa.com/news/history-savoured-as-a-new-chapter-beckons',
  ]);
  assert.equal(entries.length,3);
  assert.ok(entries.every(entry=>entry.score===0));
});

test('confirmed Zambia disaster source produces an Arabic subject, not a press release headline', async () => {
  const entries=discoveredEntries([
    'https://www.cafonline.com/news/statement-by-caf-president-on-25th-anniversary-zambia-air-disaster',
    'https://inside.fifa.com/news/gianni-infantino-pays-tribute-victims-1993-air-disaster-zambia-visit',
  ]);
  const topics=await discoverOfficialTopics({category:category('exceptional'),cache:discoveryCache(entries),metadataFetchText:async()=>''});
  assert.equal(topics[0]?.name,'كارثة طائرة منتخب زامبيا');
});
