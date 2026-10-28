#!/usr/bin/env node
/** KOROVA HISTORY DAILY: six categories, resume safely, no npm dependencies. */
import { writeFile as fsWriteFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import {
  HISTORY_TOPICS,
  buildArticleHtml,
  cleanText,
  entityKey,
  extractFacts,
  fetchImages,
  fetchJson,
  generateAiText,
  historyTitle,
  historyHtmlNeedsRepair,
  repairHistoryHtml,
  normalizeDigits,
  validateGeneratedText,
  wordCount,
} from "./history-articles.mjs";

const EXCEPTIONAL = new Set(["حرب كرة القدم", "كارثة ميونخ الجوية", "كارثة هيلزبرة", "كارثة ملعب هيسل", "كارثة سوبرغا الجوية"]);
const DAILY_SKIP = new Set(["يد مارادونا", "مباراة الجزائر وألمانيا 1982", "حرب كرة القدم"]);
const EXTRA_TOPICS = [
  { name: "كارثة هيلزبرة", type: "قصة" },
  { name: "كارثة ملعب هيسل", type: "قصة" },
  { name: "كارثة سوبرغا الجوية", type: "قصة" },
  { name: "البرازيل ضد ألمانيا (كأس العالم 2014)", type: "قصة" },
];
const ALL_TOPICS = [...HISTORY_TOPICS, ...EXTRA_TOPICS];
export const DAILY_CATEGORIES = Object.freeze([
  { id: "clubs", label: "أندية", match: t => t.type === "نادي" },
  { id: "tournaments", label: "بطولات", match: t => t.type === "بطولة" },
  { id: "players", label: "لاعبون", match: t => t.type === "لاعب" },
  { id: "coaches", label: "مدربون", match: t => t.type === "مدرب" },
  { id: "strange", label: "قصص كروية غريبة", match: t => t.type === "قصة" && !EXCEPTIONAL.has(t.name) && !DAILY_SKIP.has(t.name) },
  { id: "exceptional", label: "حروب وأحداث استثنائية", match: t => EXCEPTIONAL.has(t.name) && !DAILY_SKIP.has(t.name) },
]);
const CLUB_PRIORITY = ["ريال مدريد", "برشلونة", "ليفربول", "أياكس أمستردام", "النادي الأهلي", "نادي بورتو", "نادي بنفيكا", "مولودية الجزائر", "شبيبة القبائل", "وفاق سطيف"];
const WIKI_ALIASES = {
  "أليكس فيرغسون": ["ألكس فيرغسون"],
  "يد مارادونا": ["هدف اليد (دييغو مارادونا)", "هدف اليد"],
};
const CURATED_IMAGES = {
  "زين الدين زيدان": [
    "Zinedine Zidane (41758545214).jpg",
    "Zinedine zidane wcf 2006-edit.jpg",
    "Zidane Zizu.jpg",
  ],
  "البرازيل ضد ألمانيا (كأس العالم 2014)": [
    "Stadion Belo Horizonte Halbfinale WM 2014 (22117986076).jpg",
    "Brazil vs Germany, in Belo Horizonte 04.jpg",
    "Brazil vs Germany, in Belo Horizonte 10.jpg",
  ],
  "كارثة ميونخ الجوية": [
    "Manchester United FC 1957.jpg",
    "Munich air crash site.JPG",
    "Munich Memorial Plaque.jpg",
  ],
};
const META_LINE = /دفتر الوقائع|تعليمات الكتابة|عدد الكلمات|الكلمات المطلوبة|رفضت المسودة|إليك\s+(?:مقال|ملف)|فيما يلي\s+(?:مقال|ملف)|(?:800|950|1000|1100|1200)\s*كلمة|كلمة\s*(?:800|950|1000|1100|1200)/i;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function norm(value) {
  return cleanText(value).normalize("NFKD").replace(/\p{M}+/gu, "")
    .replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase();
}

function wikiKind(text, type) {
  const lead = String(text || "").toLowerCase().slice(0, 3500);
  if (type === "نادي") return /ناد|فريق|football club|association football/.test(lead);
  if (type === "لاعب") return /لاعب|footballer|football player/.test(lead);
  if (type === "مدرب") return /مدرب|coach|manager/.test(lead);
  if (type === "بطولة") return /دوري|كأس|بطولة|league|cup|tournament/.test(lead);
  return /كرة|مباراة|نادي|منتخب|football/.test(lead);
}

/** يقبل كرة قدم/كرة القدم، والتحويلات، والأسماء البديلة الصريحة فقط. */
export async function fetchDailyWiki(topic, fetcher = fetchJson) {
  const names = [topic.name, ...(topic.aliases || []), ...(WIKI_ALIASES[topic.name] || [])];
  const candidates = [];
  for (const name of names) {
    candidates.push(name);
    if (topic.type === "نادي" && !/^نادي\s/.test(name)) candidates.push(`نادي ${name}`);
  }
  let lastError;
  for (const title of [...new Set(candidates)]) {
    const url = "https://ar.wikipedia.org/w/api.php?action=query&format=json&utf8=1&redirects=1" +
      "&prop=extracts%7Cpageimages&explaintext=1&piprop=original&titles=" + encodeURIComponent(title);
    let data;
    try { data = await fetcher(url); }
    catch (error) { lastError = error; if (Number(error.status) === 429 || Number(error.status) >= 500) throw error; continue; }
    const page = Object.values(data?.query?.pages || {})[0] || {};
    const text = cleanText(page.extract).slice(0, 30_000);
    if (!text || !wikiKind(text, topic.type)) continue;
    const exact = norm(page.title) === norm(title);
    const redirected = (data?.query?.redirects || []).some(r => norm(r.from) === norm(title) && norm(r.to) === norm(page.title));
    if (!exact && !redirected) continue;
    return {
      text,
      pageTitle: String(page.title || title),
      image: String(page.original?.source || ""),
      sourceUrl: "https://ar.wikipedia.org/wiki/" + encodeURIComponent(String(page.title || title).replace(/ /g, "_")),
    };
  }
  throw lastError || new Error(`لا توجد صفحة ويكيبيديا مطابقة لـ ${topic.name}.`);
}

export function cleanGeneratedDraft(raw) {
  let text = String(raw || "").replace(/^\s*```(?:markdown|text)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
  const firstHeading = text.search(/^#{2,3}\s/m);
  if (firstHeading > 0) text = text.slice(firstHeading);
  return text.split(/\r?\n/).filter(line => !META_LINE.test(line)).join("\n").trim();
}

function numberSet(value) {
  let text = normalizeDigits(value);
  for (let guard = 0; guard < 4; guard++) {
    const compact = text.replace(/(\d)[,\u066C\u202F\u00A0](?=\d{3}(?:\D|$))/g, "$1");
    if (compact === text) break;
    text = compact;
  }
  return new Set((text.match(/\d+(?:[.,]\d+)?/g) || []).map(n => n.replace(",", ".")));
}

function comparisonWords(value) {
  return norm(value).replace(/[^\p{L}\p{N}]+/gu, " ").split(/\s+/).filter(Boolean);
}

/** يحذف الجملة المخالفة فقط ثم يعيد فحص المقال كاملًا؛ لا يقبل النقصان
 *  ولا رقمًا غير موثق ولا مقطعًا منسوخًا لمجرد إكمال النشر. */
export function createTextSanitizer(sourceRaw) {
  const sourceWords = comparisonWords(sourceRaw), phrases = new Set();
  for (let i = 0; i <= sourceWords.length - 12; i++) phrases.add(sourceWords.slice(i, i + 12).join(" "));
  const allowedNumbers = numberSet(sourceRaw);
  const copied = sentence => {
    const words = comparisonWords(sentence);
    for (let i = 0; i <= words.length - 12; i++) if (phrases.has(words.slice(i, i + 12).join(" "))) return true;
    return false;
  };
  return text => String(text || "").split(/\r?\n/).map(line => {
    return line.split(/(?<=[.!؟])\s+/).filter(sentence => {
      const unknown = [...numberSet(sentence)].filter(n => !allowedNumbers.has(n));
      return unknown.length === 0 && !copied(sentence);
    }).join(" ");
  }).filter(line => line.trim()).join("\n").trim();
}

function dailyPrompt(topic, facts, feedback = "") {
  return {
    system: "أنت كاتب رياضي عربي مستقل. استعمل دفتر الوقائع فقط ولا تختلق واقعة أو اسمًا أو رقمًا، ولا تنسخ عبارات المصدر.",
    user: `الموضوع: ${topic.name}\nالنوع: ${topic.type}\n\n` +
      "اكتب ملفًا تاريخيًا أصليًا مطولًا، أكثر من ثمانمئة كلمة واستهدف نحو ألف كلمة. " +
      "استعمل عناوين ## و### وخمس فقرات على الأقل، مع مدخل وتسلسل وقراءة تحليلية غير مكررة. " +
      "أعد صياغة كل فكرة بأسلوبك، ولا تضع روابط أو HTML أو شرحًا للتعليمات. اربط الأرقام بسنواتها ولا تقدم القديم بصيغة حاليًا.\n\n" +
      `دفتر الوقائع:\n${facts.packet}` +
      (feedback ? `\n\nرفضت المسودة السابقة لهذا السبب: ${feedback}. صحح السبب وأرجع المقال فقط.` : ""),
  };
}

export function createRobustWriter(env = process.env, generate = generateAiText) {
  let lastDraft = "";
  return async prompt => {
    const retry = lastDraft && /رفضت المسودة السابقة/.test(prompt.user || "");
    const user = String(prompt.user || "") + (retry ? `\n\nهذه المسودة السابقة؛ صححها دون فقدان الطول:\n${lastDraft}` : "");
    let best = cleanGeneratedDraft(await generate({ ...prompt, user, env }));
    for (let expansion = 0; expansion < 2 && wordCount(best) < 930; expansion++) {
      const expanded = cleanGeneratedDraft(await generate({
        system: `${prompt.system || ""} أرجع المقال فقط.`,
        user: `${prompt.user}\n\nوسّع هذه المسودة نفسها إلى أكثر من ثمانمئة كلمة واستهدف نحو ألف كلمة، بوقائع الدفتر فقط ومن دون نسخ أو تكرار أو أرقام جديدة:\n\n${best}`,
        env,
      }));
      if (wordCount(expanded) > wordCount(best)) best = expanded;
    }
    lastDraft = best;
    return best;
  };
}

export async function fetchDailyImages(topic, wiki, fetcher = fetchJson) {
  const curated = CURATED_IMAGES[topic.name];
  if (!curated) return fetchImages(topic, wiki, fetcher);
  const url = "https://commons.wikimedia.org/w/api.php?action=query&format=json" +
    "&prop=imageinfo&iiprop=url%7Cmime%7Csize&iiurlwidth=1400&titles=" +
    encodeURIComponent(curated.map(file => "File:" + file).join("|"));
  const data = await fetcher(url);
  const pages = Object.values(data?.query?.pages || {});
  const output = [];
  for (const file of curated) {
    const page = pages.find(p => norm(String(p.title || "").replace(/^File:/i, "")) === norm(file));
    const info = page?.imageinfo?.[0];
    if (!info || !/^image\/(?:jpeg|png|webp)$/i.test(String(info.mime || ""))) continue;
    if (Number(info.width || 0) < 600 || Number(info.size || 0) < 10_000) continue;
    const imageUrl = String(info.thumburl || info.url || "");
    if (/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//i.test(imageUrl)) output.push({ url: imageUrl, file });
  }
  if (output.length !== 3) throw new Error(`NO_RELEVANT_IMAGES: الصور المؤكدة ${output.length}/3 لـ ${topic.name}.`);
  return output;
}

export async function buildDailyArticle(topic, options = {}) {
  const env = options.env || process.env;
  const fetcher = options.fetchJson || fetchJson;
  const wiki = await fetchDailyWiki(topic, fetcher);
  const facts = extractFacts(topic, wiki);
  const images = await fetchDailyImages(topic, wiki, fetcher);
  if (images.length < 3) throw new Error(`NO_RELEVANT_IMAGES: الصور المرتبطة ${images.length}/3.`);
  const sanitize = createTextSanitizer(facts.raw);
  const writer = options.generateText || createRobustWriter(env, options.aiGenerate);
  let feedback = "", lastReason = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    const raw = await writer({ ...dailyPrompt(topic, facts, feedback), topic, attempt });
    const text = sanitize(cleanGeneratedDraft(raw));
    const check = validateGeneratedText(text, facts.packet, facts.raw);
    if (check.ok) {
      const title = historyTitle(topic);
      return {
        topic, title,
        description: `ملف تاريخي أصلي عن ${topic.name} بوقائع موثقة وصور مرتبطة بالموضوع.`.slice(0, 150),
        labels: ["مقالات", "KOROVA أصلي", "كرة القدم", topic.name],
        words: check.words,
        images: images.map(x => x.url),
        html: buildArticleHtml({ topic, title, content: text, images, sourceUrl: wiki.sourceUrl }),
      };
    }
    lastReason = check.reason;
    feedback = check.reason;
  }
  throw new Error(`رفض الكاتب بعد 3 محاولات: ${lastReason}`);
}

async function dailyBlogger(env, fetcher) {
  for (const name of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"]) {
    if (!env[name]) throw new Error(`متغير ناقص للنشر: ${name}`);
  }
  const blogId = env.HISTORY_BLOG_ID || env.KH_NEWS_BLOG_ID || env.BLOG_ID;
  if (!blogId) throw new Error("HISTORY_BLOG_ID ناقص.");
  const token = await fetcher("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: env.GOOGLE_REFRESH_TOKEN, grant_type: "refresh_token" }).toString(),
  });
  if (!token.access_token) throw new Error("Google OAuth لم يرجع access token.");
  const auth = { Authorization: `Bearer ${token.access_token}` };
  const base = `https://www.googleapis.com/blogger/v3/blogs/${encodeURIComponent(blogId)}/posts`;
  return {
    async listPosts(withBodies = false) {
      const posts = [];
      const maxResults = withBodies ? 100 : 500, pageLimit = withBodies ? 3 : 10;
      for (const status of ["LIVE", "DRAFT"]) {
        let pageToken = "";
        for (let guard = 0; guard < pageLimit; guard++) {
          const data = await fetcher(`${base}?status=${status}&maxResults=${maxResults}&fetchBodies=${withBodies ? "true" : "false"}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`, { headers: auth });
          (data.items || []).forEach(post => posts.push({ ...post, status }));
          pageToken = data.nextPageToken || "";
          if (!pageToken) break;
        }
      }
      return posts;
    },
    async publish(article, live, category) {
      const data = await fetcher(`${base}?isDraft=${live ? "false" : "true"}`, {
        method: "POST", retries: 0,
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "blogger#post", title: article.title, content: article.html, labels: [...new Set([...(article.labels || []), category])].slice(0, 8), searchDescription: article.description }),
      });
      if (!data.id && !data.url) throw new Error("Blogger لم يرجع معرف المقال أو رابطه.");
      return { ...data, url: data.url || `https://www.blogger.com/blog/post/edit/${encodeURIComponent(blogId)}/${encodeURIComponent(data.id)}` };
    },
    async update(postId, html) {
      const data = await fetcher(`${base}/${encodeURIComponent(postId)}`, {
        method: "PATCH", retries: 0,
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ content: html }),
      });
      if (!data.id) throw new Error("Blogger لم يؤكد تحديث المقال التاريخي.");
      return data;
    },
  };
}

export async function repairExistingHistoryPosts(posts, blogger, options = {}) {
  const limit = Math.max(1, Math.min(100, Number(options.limit || 24)));
  const repairs = [];
  for (const post of posts || []) {
    if (repairs.length >= limit) break;
    if (!post?.id || !post?.content || !historyHtmlNeedsRepair(post.content)) continue;
    try {
      const repaired = repairHistoryHtml(post.content);
      if (!repaired.changed) continue;
      if (typeof blogger?.update !== "function") throw new Error("عميل Blogger لا يدعم تحديث المقالات.");
      await blogger.update(post.id, repaired.html);
      repairs.push({ id: post.id, title: post.title || repaired.topic, status: "repaired", words: repaired.words, images: 3 });
    } catch (error) {
      repairs.push({ id: post.id, title: post.title || "", status: "error", error: String(error?.message || error).slice(0, 300) });
    }
  }
  return repairs;
}

function dayKey(value) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
  const get = type => parts.find(x => x.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function throttled(fetcher, waitMs = 350) {
  let last = 0;
  return async (url, options) => {
    const wait = Math.max(0, last + waitMs - Date.now());
    if (wait) await sleep(wait);
    last = Date.now();
    return fetcher(url, options);
  };
}

function argumentValue(args, name) {
  const i = args.indexOf(name);
  if (i >= 0) return args[i + 1] || "";
  const found = args.find(x => x.startsWith(name + "="));
  return found ? found.slice(name.length + 1) : "";
}

export async function runDailyHistory(options = {}) {
  const env = options.env || process.env, publish = options.publish === true;
  const repairOnly = options.repairOnly === true;
  const fetcher = throttled(options.fetchJson || fetchJson, Number(env.HISTORY_HTTP_GAP_MS || 350));
  const requested = DAILY_CATEGORIES.slice(0, Math.max(1, Math.min(6, Number(options.count || 6))));
  const perCategory = Math.max(1, Number(env.HISTORY_DAILY_PER_CATEGORY || 4));
  const build = options.buildArticle || buildDailyArticle;
  const articles = [], errors = [];
  let blogger = null, categories = requested, alreadyPublished = 0, repairs = [];
  const usedTitles = new Set();

  if (publish) {
    blogger = options.blogger || await dailyBlogger(env, fetcher);
    const posts = await blogger.listPosts();
    const repairPosts = posts.some(post => post?.content) ? posts : await blogger.listPosts(true);
    repairs = await repairExistingHistoryPosts(repairPosts, blogger, { limit: Number(env.HISTORY_REPAIR_LIMIT || 24) });
    if (repairOnly) {
      const repairErrors = repairs.filter(item => item.status === "error");
      return {
        ok: repairErrors.length === 0, repairOnly: true, preview: false,
        repaired: repairs.filter(item => item.status === "repaired").length,
        repairs, published: 0, count: 0, target: 0, dailyCompleted: 0,
        alreadyPublished: 0, articles: [], errors: repairErrors,
      };
    }
    posts.forEach(post => { if (post.title) usedTitles.add(entityKey(post.title)); });
    const categoryByTitle = new Map();
    for (const topic of ALL_TOPICS) {
      for (const category of DAILY_CATEGORIES) {
        if (category.match(topic) && !categoryByTitle.has(entityKey(historyTitle(topic)))) {
          categoryByTitle.set(entityKey(historyTitle(topic)), category.label);
        }
      }
    }
    const today = dayKey(Date.now()), completed = new Set();
    posts.filter(post => post.status === "LIVE" && post.published && dayKey(post.published) === today)
      .forEach(post => {
        (post.labels || []).forEach(label => completed.add(label));
        const mapped = categoryByTitle.get(entityKey(post.title || ""));
        if (mapped) completed.add(mapped);
      });
    categories = requested.filter(category => !completed.has(category.label));
    alreadyPublished = requested.length - categories.length;
  }

  let mediaRateLimits = 0;
  for (const category of categories) {
    let succeeded = false, attempts = 0;
    const candidates = ALL_TOPICS.filter(category.match).sort((a, b) => {
      const ac = CURATED_IMAGES[a.name] ? 0 : 1, bc = CURATED_IMAGES[b.name] ? 0 : 1;
      if (ac !== bc) return ac - bc;
      if (category.id !== "clubs") return 0;
      return (CLUB_PRIORITY.indexOf(a.name) < 0 ? 999 : CLUB_PRIORITY.indexOf(a.name)) - (CLUB_PRIORITY.indexOf(b.name) < 0 ? 999 : CLUB_PRIORITY.indexOf(b.name));
    });
    for (const topic of candidates) {
      if (attempts >= perCategory) break;
      if (usedTitles.has(entityKey(historyTitle(topic)))) continue;
      attempts++;
      try {
        const article = await build(topic, { env, fetchJson: fetcher, generateText: options.generateText, aiGenerate: options.aiGenerate });
        const previewFile = `history-preview-${category.id}.html`;
        if (!publish) {
          await (options.writeFile || fsWriteFile)(previewFile, article.html, "utf8");
          articles.push({ category: category.label, topic: topic.name, title: article.title, words: article.words, images: article.images.length, file: previewFile });
        } else {
          let post;
          try {
            post = await blogger.publish(article, String(env.HISTORY_PUBLISH_LIVE || "1") === "1", category.label);
          } catch (error) {
            const publishError = new Error(`Blogger publish failed: ${String(error?.message || error)}`);
            publishError.name = "BloggerPublishError";
            throw publishError;
          }
          usedTitles.add(entityKey(article.title));
          articles.push({ category: category.label, topic: topic.name, title: article.title, words: article.words, images: article.images.length, url: post.url });
        }
        succeeded = true;
        break;
      } catch (error) {
        if (error?.name === "BloggerPublishError") throw error;
        const message = String(error?.message || error).slice(0, 300);
        errors.push({ category: category.label, topic: topic.name, error: message });
        const media429 = /429/.test(message) && /wikimedia|wikipedia/.test(message);
        if (media429 && ++mediaRateLimits < 3) { await sleep(4000); continue; }
        if (/429|quota|rate\s*limit/i.test(message)) {
          return { ok: false, retry: true, published: articles.length, count: articles.length, target: requested.length, dailyCompleted: alreadyPublished + articles.length, alreadyPublished, articles, errors, repairs, repaired: repairs.filter(item => item.status === "repaired").length };
        }
      }
    }
    if (!succeeded) errors.push({ category: category.label, error: "لم ينجح موضوع جديد في هذا الصنف." });
  }
  const repairFailed = repairs.some(item => item.status === "error");
  return { ok: articles.length === categories.length && !repairFailed, preview: !publish, published: publish ? articles.length : 0, count: articles.length, target: requested.length, dailyCompleted: alreadyPublished + articles.length, alreadyPublished, articles, errors, repairs, repaired: repairs.filter(item => item.status === "repaired").length };
}

async function main() {
  const args = process.argv.slice(2), repairOnly = args.includes("--repair-only");
  const publish = args.includes("--publish") || repairOnly;
  try {
    const result = await runDailyHistory({ publish, repairOnly, count: Number(argumentValue(args, "--count") || 6) });
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    console.error("KOROVA DAILY HISTORY ERROR:", String(error?.stack || error?.message || error));
    process.exitCode = 1;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
