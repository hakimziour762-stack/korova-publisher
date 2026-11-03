#!/usr/bin/env node
/**
 * KOROVA HISTORY ARTICLES — GitHub Actions / Node.js
 * --------------------------------------------------
 * ملف مستقل تمامًا: لا Apps Script ولا Google Sheets ولا Cloudflare Worker.
 * يقرأ صفحة ويكيبيديا العربية المطابقة، يبني دفتر وقائع، يطلب كتابة أصلية،
 * وينشر عبر Blogger API فقط عند استعمال --publish.
 *
 * الاستعمال:
 *   node worker/history-articles.mjs --preview
 *   node worker/history-articles.mjs --publish
 *   node worker/history-articles.mjs --preview --topic "رابح ماجر"
 *
 * الأسرار في البيئة، وليست في الكود:
 *   NVIDIA_API_KEY أو GEMINI_API_KEY
 *   GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET + GOOGLE_REFRESH_TOKEN للنشر
 *   HISTORY_BLOG_ID (أو KH_NEWS_BLOG_ID) للنشر
 *
 * لا توجد تبعيات npm. Node 22 يكفي لأن fetch مدمج فيه.
 */

import { writeFile as fsWriteFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const HISTORY_CFG = Object.freeze({
  minWords: 800,
  imageCount: 3,
  maxAttempts: 6,
  maxWriterAttempts: 3,
  requestTimeoutMs: 180_000,
  previewFile: "history-preview.html",
});

export const HISTORY_TOPICS = [
  { name: "ريال مدريد", type: "نادي" },
  { name: "برشلونة", type: "نادي" },
  { name: "ليفربول", type: "نادي" },
  { name: "أياكس أمستردام", type: "نادي" },
  { name: "مولودية الجزائر", type: "نادي", aliases: ["Mouloudia d'Alger", "Mouloudia", "MCA"] },
  { name: "شبيبة القبائل", type: "نادي" },
  { name: "وفاق سطيف", type: "نادي", aliases: ["Entente de Setif", "ES Setif", "ESS"] },
  { name: "النادي الأهلي", type: "نادي" },
  { name: "نادي بورتو", type: "نادي" },
  { name: "نادي بنفيكا", type: "نادي" },
  { name: "كأس العالم لكرة القدم", type: "بطولة", aliases: ["كأس العالم"] },
  { name: "دوري أبطال أوروبا", type: "بطولة" },
  { name: "كأس أمم أفريقيا", type: "بطولة", aliases: ["كأس الأمم الإفريقية", "كأس الأمم الأفريقية"] },
  { name: "كوبا أمريكا", type: "بطولة" },
  { name: "دوري أبطال أفريقيا", type: "بطولة" },
  { name: "كأس العالم للأندية", type: "بطولة" },
  { name: "الدوري الإنجليزي الممتاز", type: "بطولة" },
  { name: "الدوري الإسباني", type: "بطولة", aliases: ["لا ليغا"] },
  { name: "رابح ماجر", type: "لاعب" },
  { name: "لخضر بلومي", type: "لاعب" },
  { name: "زين الدين زيدان", type: "لاعب" },
  { name: "دييغو مارادونا", type: "لاعب" },
  { name: "بيليه", type: "لاعب" },
  { name: "يوهان كرويف", type: "لاعب" },
  { name: "فرانز بكنباور", type: "لاعب" },
  { name: "جورج ويا", type: "لاعب" },
  { name: "صامويل إيتو", type: "لاعب" },
  { name: "ديدييه دروغبا", type: "لاعب" },
  { name: "أليكس فيرغسون", type: "مدرب" },
  { name: "أرسين فينغر", type: "مدرب" },
  { name: "كارلو أنشيلوتي", type: "مدرب" },
  { name: "بيب غوارديولا", type: "مدرب" },
  { name: "جوزيه مورينيو", type: "مدرب" },
  { name: "جمال بلماضي", type: "مدرب" },
  { name: "حرب كرة القدم", type: "قصة" },
  { name: "كارثة ميونخ الجوية", type: "قصة" },
  { name: "فضيحة خيخون", type: "قصة" },
  { name: "يد مارادونا", type: "قصة", aliases: ["يد مارادونا 1986"] },
  { name: "ملحمة إسطنبول 2005", type: "قصة", aliases: ["نهائي إسطنبول 2005", "نهائي دوري أبطال أوروبا 2005"] },
  { name: "معجزة ليستر سيتي 2016", type: "قصة", aliases: ["معجزة ليستر سيتي"] },
  { name: "معجزة بيرن 1954", type: "قصة" },
  { name: "مباراة الجزائر وألمانيا 1982", type: "قصة" },
  { name: "زائير وركلة 1974", type: "قصة" },
  { name: "مباراة 149-0 في مدغشقر", type: "قصة" },
  { name: "أستراليا وساموا الأمريكية 31-0", type: "قصة" },
  { name: "غانا والأوروغواي 2010", type: "قصة" },
  { name: "قضية كالتشيوبولي", type: "قصة" },
  { name: "هدف إنجلترا 1966", type: "قصة" },
];

const TYPE_LABELS = {
  "نادي": "أندية",
  "بطولة": "بطولات",
  "لاعب": "لاعبون",
  "مدرب": "مدربون",
  "قصة": "قصص تاريخية",
};

const TITLE_SUFFIX = {
  "نادي": "تاريخ النادي ومحطاته",
  "بطولة": "تاريخ البطولة ومحطاتها",
  "لاعب": "المسيرة والمحطات",
  "مدرب": "المسيرة التدريبية",
  "قصة": "القصة والمحطات الموثقة",
};

const GENERIC_IMAGE_RX = /Madeira_2018|Bronze_statue_of_a_football|Football_Spain|football[-_+ ]stadium[-_+ ]match|football[-_+ ]players[-_+ ]action|images\.pexels\.com|[?&]type=cover(?:&|$)/i;
const JUNK_IMAGE_RX = /(?:^|[^a-z])(logo|logos|crest|badge|escudo|flag|flags|kit|kits|jersey|icon|emblem|map|maps|diagram|chart|graph|infographic|statistics|standings|ranking|poster|stamp|signature|autograph|trophy|medal|screenshot|advert|merch|stock)(?:[^a-z]|$)|شعار|علم|خريطة|رسم بياني|إحصائي|لافطة|تمثال/i;

export function cleanText(value) {
  return String(value ?? "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\[([^\]]+)\]\([^\)]+\)/g, "$1")
    .replace(/\[\d+\]/g, " ")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalized(value) {
  return cleanText(value)
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase();
}

export function normalizeDigits(value) {
  return String(value ?? "")
    .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

export function entityKey(value) {
  const first = cleanText(value).split(/[:|—–\-⭐🌟✨]/)[0];
  return normalized(first)
    .replace(/\b(?:نادي|المنتخب|منتخب|كرة القدم|fc|cf)\b/gi, " ")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

export function wordCount(value) {
  const text = cleanText(value);
  return text ? text.split(/\s+/).filter(Boolean).length : 0;
}

export function historyTitle(topic) {
  const suffix = TITLE_SUFFIX[topic.type] || TITLE_SUFFIX["قصة"];
  return `ملف تاريخي عن ${topic.name}: ${suffix}`.slice(0, 90);
}

function historyDescription(topic) {
  return `ملف تاريخي أصلي عن ${topic.name}: محطات وسياق كروي من دفتر وقائع موثق، مع صور مرتبطة بالموضوع.`.slice(0, 150);
}

function historyLabels(topic) {
  return ["مقالات", "KOROVA أصلي", TYPE_LABELS[topic.type] || "كرة القدم", "كرة القدم", topic.name].slice(0, 5);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[ch]));
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, "&#96;");
}

function richText(value) {
  return escapeHtml(value).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

function parseBlocks(text) {
  const blocks = [];
  for (const rawLine of String(text || "").replace(/\r/g, "").split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const heading = line.match(/^(#{2,3})\s+(.+)$/);
    if (heading) {
      blocks.push({ kind: heading[1].length === 2 ? "h2" : "h3", text: heading[2].trim() });
      continue;
    }
    if (/^>\s*/.test(line)) {
      blocks.push({ kind: "quote", text: line.replace(/^>\s*/, "") });
      continue;
    }
    /* كل سطر فقرة: بعض الموديلات لا تترك سطرًا فارغًا بين الفقرات. */
    if (line.length <= 1000) {
      blocks.push({ kind: "p", text: line });
    } else {
      const pieces = line.split(/(?<=[.!؟])\s+/);
      let piece = "";
      for (const sentence of pieces) {
        if (piece && (piece + " " + sentence).length > 900) {
          blocks.push({ kind: "p", text: piece });
          piece = sentence;
        } else {
          piece = piece ? `${piece} ${sentence}` : sentence;
        }
      }
      if (piece) blocks.push({ kind: "p", text: piece });
    }
  }
  return blocks;
}

function numberSet(value) {
  let text = normalizeDigits(value);
  /* وحّد فواصل الآلاف قبل المقارنة: 40,000 و40000 رقم واحد.
     لا نضيف رقمًا للمصدر ولا للنص؛ نمنع فقط تقسيمه إلى 40 و000. */
  for (let guard = 0; guard < 4; guard++) {
    const compact = text.replace(/(\d)[,\u066C\u202F\u00A0](?=\d{3}(?:\D|$))/g, "$1");
    if (compact === text) break;
    text = compact;
  }
  return new Set((text.match(/\d+(?:[.,]\d+)?/g) || []).map(n => n.replace(",", ".")));
}

function comparisonWords(value) {
  return normalized(value).replace(/[^\p{L}\p{N}]+/gu, " ").split(/\s+/).filter(Boolean);
}

function hasCopiedPhrase(source, generated, length = 12) {
  const sourceWords = comparisonWords(source);
  const generatedWords = comparisonWords(generated);
  if (sourceWords.length < length || generatedWords.length < length) return false;
  const phrases = new Set();
  for (let i = 0; i <= sourceWords.length - length; i++) {
    phrases.add(sourceWords.slice(i, i + length).join(" "));
  }
  for (let i = 0; i <= generatedWords.length - length; i++) {
    if (phrases.has(generatedWords.slice(i, i + length).join(" "))) return true;
  }
  return false;
}

export function validateGeneratedText(text, factsPacket, sourceRaw = factsPacket, options = {}) {
  const value = String(text || "").trim();
  const words = wordCount(value);
  if (options.enforceMinWords !== false && words < HISTORY_CFG.minWords) return { ok: false, reason: `النص ${words}/${HISTORY_CFG.minWords} كلمة`, words };
  if (/<[a-z][^>]*>/i.test(value) || /```|https?:\/\//i.test(value)) {
    return { ok: false, reason: "النص يحتوي HTML أو رابطًا أو كتلة كود", words };
  }
  const blocks = parseBlocks(value);
  const headings = blocks.filter(x => x.kind === "h2" || x.kind === "h3").length;
  const paragraphs = blocks.filter(x => x.kind === "p").length;
  if (headings < 2 || paragraphs < 5) return { ok: false, reason: "البنية تحتاج عنوانين و5 فقرات على الأقل", words };
  const sourceNumbers = numberSet(sourceRaw);
  const unknown = [...numberSet(value)].filter(n => !sourceNumbers.has(n));
  if (unknown.length) return { ok: false, reason: `أرقام خارج دفتر الوقائع: ${unknown.slice(0, 6).join("، ")}`, words, unknown };
  if (hasCopiedPhrase(sourceRaw, value)) return { ok: false, reason: "مقطع منسوخ من المصدر", words };
  return { ok: true, words, headings, paragraphs };
}

function sourceSentences(text) {
  const clean = cleanText(text).replace(/\s+/g, " ").trim();
  if (!clean) return [];
  return clean.split(/(?<=[.!؟])\s+/).map(x => x.trim()).filter(s => {
    if (s.length < 45 || s.length > 430) return false;
    if (/https?:|==|المراجع|وصلات خارجية|انظر أيضًا|انظر ايضا/i.test(s)) return false;
    return /(?:1[89]\d{2}|20[0-2]\d)|كرة\s*القدم|نادي|منتخب|مباراة|بطولة|كأس|دوري|هدف|لاعب|مدرب|تأسس|حرب|فوز|تتويج/.test(s);
  }).slice(0, 18).map(s => s.slice(0, 340));
}

export function extractFacts(topic, wiki) {
  const raw = cleanText(wiki.text).slice(0, 30_000);
  if (wordCount(raw) < 60) throw new Error("المصدر أقل من 60 كلمة؛ لا توجد مادة كافية.");
  const sentences = sourceSentences(raw);
  const lines = [
    `الموضوع: ${topic.name}`,
    `النوع: ${topic.type}`,
    `الصفحة المطابقة: ${wiki.pageTitle}`,
    "الوقائع التالية من الصفحة المطابقة فقط؛ لا تضف خارجها:",
    ...sentences.map(s => `- ${s}`),
  ];
  const packet = lines.join("\n");
  if (wordCount(packet) < 45) throw new Error("دفتر الوقائع غير كافٍ؛ يُتخطى الموضوع.");
  return { raw, packet, sentenceCount: sentences.length };
}

function imageFileFromUrl(value) {
  let file = String(value || "").split("/").pop().split("?")[0].replace(/^\d+px-/, "");
  try { file = decodeURIComponent(file); } catch { /* keep encoded name */ }
  return file;
}

function imageKey(file) {
  return normalized(file).replace(/\.(?:jpe?g|png|webp)$/i, "").replace(/\(?cropped\)?/gi, "").replace(/[\s_]+/g, " ").trim();
}

function isJunkImage(file) {
  return JUNK_IMAGE_RX.test(String(file || "")) || /\.(?:svg|gif|pdf|webm|mp4|ogg)$/i.test(String(file || ""));
}

export function entityTokens(value) {
  const stop = /^(?:نادي|منتخب|فريق|كرة|القدم|الدوري|بطولة|كأس|club|team|football|soccer|fc|afc|cf|ac|as|league|cup|the|and|of|de|del|la|le)$/;
  return normalized(value).replace(/[^\p{L}\p{N}]+/gu, " ").split(/\s+/)
    .filter(w => w.length >= 2 && !stop.test(w)).filter((w, i, a) => a.indexOf(w) === i);
}

export function strictFileMatch(file, topic, englishTitle) {
  const normalizedFile = normalized(file).replace(/\.(?:jpe?g|png|webp)$/i, "");
  const hasToken = token => {
    if (token.length > 3) return normalizedFile.includes(token);
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    /* الاختصار يكون كلمة مستقلة أو متصلًا بسنة: ESS1990 مقبول،
       لكن مقطع ess داخل كلمة أخرى لا يثبت علاقة الصورة بالنادي. */
    return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:\\d|[^\\p{L}\\p{N}]|$)`, "u").test(normalizedFile);
  };
  const groups = [topic.name, ...(topic.aliases || []), englishTitle].map(entityTokens);
  return groups.some(tokens => {
    if (!tokens.length) return false;
    if (topic.type === "لاعب" || topic.type === "مدرب") {
      return hasToken(tokens[tokens.length - 1]);
    }
    const hits = tokens.filter(hasToken).length;
    return tokens.length === 1 ? hits === 1 : hits >= 2;
  });
}

export function cleanImages(images, limit = HISTORY_CFG.imageCount) {
  const output = [], seen = new Set();
  for (const item of images || []) {
    const url = String(typeof item === "string" ? item : item?.url || "").trim();
    const file = String(typeof item === "string" ? imageFileFromUrl(url) : item?.file || imageFileFromUrl(url));
    if (!/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//i.test(url)) continue;
    if (GENERIC_IMAGE_RX.test(url) || isJunkImage(file)) continue;
    const key = imageKey(file);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    output.push({ url, file });
    if (output.length >= limit) break;
  }
  return output;
}

function temporaryError(error) {
  const status = Number(error?.status || 0);
  return status === 429 || status >= 500 || /429|quota|rate\s*limit|timeout|network|HTTP\s+5\d\d/i.test(String(error?.message || error));
}

export async function fetchJson(url, options = {}) {
  const retries = options.retries ?? 1;
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        method: options.method || "GET",
        headers: { "User-Agent": "KorovaHistoryArticles/1.0", ...(options.headers || {}) },
        body: options.body,
        signal: AbortSignal.timeout(options.timeoutMs || HISTORY_CFG.requestTimeoutMs),
      });
      const text = await response.text();
      if (response.ok) {
        try { return JSON.parse(text); }
        catch { throw new Error(`JSON غير صالح من ${new URL(url).hostname}`); }
      }
      const error = new Error(`HTTP ${response.status} من ${new URL(url).hostname}`);
      error.status = response.status;
      lastError = error;
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt >= retries) throw error;
      const retryAfter = Number(response.headers.get("retry-after") || 0);
      await new Promise(resolve => setTimeout(resolve, Math.min(10_000, Math.max(500, retryAfter * 1000 || 800 * (attempt + 1)))));
    } catch (error) {
      lastError = error;
      if (attempt >= retries || !temporaryError(error)) throw error;
      await new Promise(resolve => setTimeout(resolve, Math.min(10_000, 800 * (attempt + 1))));
    }
  }
  throw lastError || new Error("فشل الطلب.");
}

function wikiKindMatches(text, type) {
  const lead = String(text || "").slice(0, 2200).toLowerCase();
  const rules = {
    "نادي": /ناد[يىٍ]?\s+رياضي|(?:نادي|فريق)[^،؛.\n]{0,140}كرة\s*القدم|football club|association football/,
    "لاعب": /لاعب[^،؛.\n]{0,120}كرة\s*القدم|footballer|football player/,
    "مدرب": /مدرب[^،؛.\n]{0,120}كرة\s*القدم|football (?:coach|manager)/,
    "بطولة": /دوري|كأس|بطولة|league|cup|tournament|competition/,
    "قصة": /كرة\s*القدم|football|مباراة|نادي|منتخب/,
  };
  return !rules[type] || rules[type].test(lead);
}

function wikiCandidates(topic) {
  const names = [topic.name, ...(topic.aliases || [])];
  const output = [];
  for (const name of names) {
    const value = String(name || "").trim();
    if (!value) continue;
    output.push(value);
    if (topic.type === "نادي" && !/^نادي\s+/.test(value)) output.push(`نادي ${value}`);
  }
  return [...new Set(output)];
}

export async function fetchWiki(topic, fetcher = fetchJson) {
  let lastError;
  for (const title of wikiCandidates(topic)) {
    const url = "https://ar.wikipedia.org/w/api.php?action=query&format=json&utf8=1" +
      "&prop=extracts%7Cpageimages&explaintext=1&piprop=original&titles=" + encodeURIComponent(title);
    let data;
    try { data = await fetcher(url); }
    catch (error) {
      lastError = error;
      if (temporaryError(error)) throw error;
      continue;
    }
    const pages = data?.query?.pages || {};
    const page = Object.values(pages)[0];
    if (!page || page.missing || !String(page.extract || "").trim()) continue;
    if (normalized(page.title || title) !== normalized(title)) continue;
    const text = cleanText(page.extract).slice(0, 30_000);
    if (!wikiKindMatches(text, topic.type)) continue;
    return {
      text,
      pageTitle: String(page.title || title),
      image: String(page.original?.source || ""),
      sourceUrl: "https://ar.wikipedia.org/wiki/" + encodeURIComponent(String(page.title || title).replace(/ /g, "_")),
    };
  }
  throw lastError || new Error(`لا توجد صفحة ويكيبيديا مطابقة لـ ${topic.name}.`);
}

async function commonsFiles(titles, fetcher) {
  const output = [];
  for (let i = 0; i < titles.length; i += 20) {
    const chunk = titles.slice(i, i + 20).map(t => "File:" + String(t).replace(/^File:/i, ""));
    const url = "https://commons.wikimedia.org/w/api.php?action=query&format=json" +
      "&prop=imageinfo&iiprop=url%7Cmime%7Csize&iiurlwidth=1400&titles=" + encodeURIComponent(chunk.join("|"));
    const data = await fetcher(url);
    for (const page of Object.values(data?.query?.pages || {})) {
      const info = page.imageinfo?.[0];
      if (!info) continue;
      if (!/^image\/(?:jpeg|png|webp)$/i.test(String(info.mime || ""))) continue;
      if (Number(info.width || 0) < 600 || Number(info.size || 0) < 10_000) continue;
      const file = String(page.title || "").replace(/^File:/i, "");
      const imageUrl = String(info.thumburl || info.url || "");
      if (imageUrl) output.push({ url: imageUrl, file });
    }
  }
  return output;
}

export async function fetchImages(topic, wiki, fetcher = fetchJson) {
  const output = [];
  const seen = new Set();
  const add = (item, fromVerifiedPage = false, englishTitle = "", isPrimary = false) => {
    if (!item?.url || output.length >= HISTORY_CFG.imageCount) return;
    if (!/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//i.test(item.url)) return;
    const file = item.file || imageFileFromUrl(item.url);
    if (isJunkImage(file) || GENERIC_IMAGE_RX.test(item.url) || GENERIC_IMAGE_RX.test(file)) return;
    /* الصورة الرئيسية للصفحة مقبولة بعد حراس القوائم. كل صورة إضافية،
       حتى لو جاءت من الصفحة نفسها، يجب أن يطابق اسم ملفها الكيان أو أحد
       أسمائه المعروفة؛ وجود زهرة أو مدينة في صفحة النادي لا يكفي. */
    if (!isPrimary && !strictFileMatch(file, topic, englishTitle)) return;
    const key = imageKey(file);
    if (!key || seen.has(key)) return;
    seen.add(key);
    output.push({ url: item.url, file });
  };

  if (wiki.image) add({ url: wiki.image, file: imageFileFromUrl(wiki.image) }, true, "", true);

  let englishTitle = "";
  let pageFiles = [];
  try {
    const mediaUrl = "https://ar.wikipedia.org/w/api.php?action=query&format=json&utf8=1" +
      "&prop=images%7Clanglinks&imlimit=60&lllang=en&titles=" + encodeURIComponent(wiki.pageTitle);
    const media = await fetcher(mediaUrl);
    const page = Object.values(media?.query?.pages || {})[0] || {};
    englishTitle = String(page.langlinks?.[0]?.["*"] || page.langlinks?.[0]?.title || "");
    pageFiles = (page.images || []).map(x => String(x.title || ""))
      .filter(t => /^(?:File|ملف):/i.test(t) && /\.(?:jpe?g|png|webp)$/i.test(t))
      .map(t => t.replace(/^ملف:/i, "File:")).filter(t => !isJunkImage(t));
  } catch (error) {
    if (temporaryError(error)) throw error;
  }

  if (pageFiles.length) {
    const photos = await commonsFiles(pageFiles, fetcher);
    photos.forEach(photo => add(photo, true, englishTitle));
  }

  if (output.length < HISTORY_CFG.imageCount && (englishTitle || topic.name)) {
    const searchName = englishTitle || topic.name;
    const query = `"${searchName.replace(/["\\]/g, " ")}"`;
    const searchUrl = "https://commons.wikimedia.org/w/api.php?action=query&format=json" +
      "&prop=imageinfo&iiprop=url%7Cmime%7Csize&iiurlwidth=1400&generator=search" +
      "&gsrnamespace=6&gsrlimit=35&gsrsearch=" + encodeURIComponent(query);
    try {
      const data = await fetcher(searchUrl);
      const found = [];
      for (const page of Object.values(data?.query?.pages || {})) {
        const info = page.imageinfo?.[0];
        if (!info || !/^image\/(?:jpeg|png|webp)$/i.test(String(info.mime || ""))) continue;
        if (Number(info.width || 0) < 600 || Number(info.size || 0) < 10_000) continue;
        found.push({ url: String(info.thumburl || info.url || ""), file: String(page.title || "").replace(/^File:/i, "") });
      }
      found.forEach(photo => add(photo, false, englishTitle));
    } catch (error) {
      if (temporaryError(error)) throw error;
    }
  }
  return cleanImages(output, HISTORY_CFG.imageCount);
}

function aiPrompt(topic, facts, feedback = "") {
  const system = "أنت كاتب رياضي عربي في كوروفا. تكتب بالعربية الفصحى بأسلوب أصلي واضح. " +
    "لا تختلق أي واقعة أو اسم أو رقم أو اقتباس، ولا تنسخ من المصدر. استعمل دفتر الوقائع وحده.";
  const user = `الموضوع: ${topic.name}\nالنوع: ${topic.type}\n\n` +
    `اكتب ملفًا تاريخيًا أصليًا بين 1000 و1200 كلمة، وتجاوز 950 كلمة حتى لا يقترب من حد ${HISTORY_CFG.minWords} كلمة. ` +
    "استعمل عناوين ## و###، وخمس فقرات على الأقل، مع مدخل وتسلسل زمني وقراءة تحليلية للسياق. " +
    "هذا ليس خبرًا عن اليوم. لا تضف معلومات خارج دفتر الوقائع، ولا تذكر تعليمات الكتابة أو ويكيبيديا داخل النص. " +
    "كل سنة أو رقم أو إحصائية تكتبها يجب أن تكون موجودة في دفتر الوقائع؛ إذا لم تجدها فاحذف الفكرة الرقمية ولا تستعمل معرفتك العامة. " +
    "اربط الأرقام والتصنيفات بسنواتها، ولا تقدّم بيانات قديمة بصيغة «حاليًا». " +
    "لا تضع روابط أو HTML أو Markdown code fences.\n\n" +
    `دفتر الوقائع:\n${facts.packet}` +
    (feedback ? `\n\nرفضت المسودة السابقة لهذا السبب: ${feedback}. أعد كتابة مسودة جديدة وصحح السبب.` : "");
  return { system, user };
}

export async function generateAiText({ system, user, env = process.env }) {
  const provider = String(env.HISTORY_AI_PROVIDER || (env.NVIDIA_API_KEY ? "nvidia" : "gemini")).toLowerCase();
  if (provider === "nvidia") {
    if (!env.NVIDIA_API_KEY) throw new Error("NVIDIA_API_KEY ناقص.");
    const model = env.HISTORY_AI_MODEL || "nvidia/nemotron-3-ultra-550b-a55b";
    const data = await fetchJson("https://integrate.api.nvidia.com/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${env.NVIDIA_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [{ role: "system", content: system }, { role: "user", content: user }], temperature: 0.55, max_tokens: 6500 }),
    });
    const content = data?.choices?.[0]?.message?.content;
    return Array.isArray(content) ? content.map(x => x.text || "").join("\n") : String(content || "");
  }
  if (provider === "gemini") {
    if (!env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY ناقص.");
    const model = String(env.HISTORY_AI_MODEL || "gemini-3.8-flash").replace(/^models\//, "");
    const data = await fetchJson(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": env.GEMINI_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { temperature: 0.55, maxOutputTokens: 6500 },
      }),
    });
    return (data?.candidates?.[0]?.content?.parts || []).map(x => x.text || "").join("\n");
  }
  throw new Error("HISTORY_AI_PROVIDER يجب أن يكون nvidia أو gemini.");
}

export async function buildHistoryArticle(topic, options = {}) {
  if (!topic || !TYPE_LABELS[topic.type]) throw new Error("موضوع أو نوع غير مدعوم.");
  const fetcher = options.fetchJson || fetchJson;
  const wiki = await fetchWiki(topic, fetcher);
  const facts = extractFacts(topic, wiki);
  const images = await fetchImages(topic, wiki, fetcher);
  if (images.length < HISTORY_CFG.imageCount) {
    throw new Error(`NO_RELEVANT_IMAGES: الصور المرتبطة ${images.length}/${HISTORY_CFG.imageCount}؛ لا صور عامة ولا نشر ناقص.`);
  }
  const generate = options.generateText || (prompt => generateAiText({ ...prompt, env: options.env || process.env }));
  let feedback = "", lastReason = "";
  for (let attempt = 1; attempt <= HISTORY_CFG.maxWriterAttempts; attempt++) {
    const prompt = aiPrompt(topic, facts, feedback);
    const raw = await generate({ ...prompt, topic, attempt });
    const text = String(raw || "").replace(/^\s*```(?:markdown|text)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
    const check = validateGeneratedText(text, facts.packet, facts.raw);
    if (check.ok) {
      const title = historyTitle(topic);
      return {
        topic, title, description: historyDescription(topic), labels: historyLabels(topic),
        content: text, html: buildArticleHtml({ topic, title, content: text, images, sourceUrl: wiki.sourceUrl }),
        images: images.map(x => x.url), words: check.words, sourceUrl: wiki.sourceUrl, wiki,
      };
    }
    lastReason = check.reason;
    feedback = check.reason;
  }
  throw new Error(`رفض الكاتب بعد ${HISTORY_CFG.maxWriterAttempts} محاولات: ${lastReason}`);
}

const HISTORY_TYPE_DESIGN = {
  "نادي": {
    tag: "تاريخ الأندية", subtitle: "التأسيس | الأجيال | البطولات | الإرث", schema: "SportsTeam",
    hero: name => `تاريخ ${name}`,
    angle: "يركز على محطات النادي وأجياله وهويته الكروية، مع ربط الأحداث بسياقها بدل عرضها كسرد زمني جاف.",
    accent: "#d4af37", accent2: "#f1d36a",
  },
  "بطولة": {
    tag: "تاريخ البطولات", subtitle: "النشأة | التطور | المنافسة | المحطات", schema: "SportsEvent",
    hero: name => `تاريخ ${name}`,
    angle: "يتتبع نشأة البطولة وتطورها وأبرز محطاتها، ويشرح أهميتها الكروية في حدود المادة المصدرية.",
    accent: "#d4af37", accent2: "#f1d36a",
  },
  "لاعب": {
    tag: "تاريخ اللاعبين", subtitle: "البداية | المسيرة | المحطات | الإرث", schema: "Person",
    hero: name => `مسيرة ${name}`,
    angle: "يقرأ مسيرة اللاعب ومحطاته ودوره الكروي، مع التمييز بين الواقعة الموثقة ودلالتها التحريرية.",
    accent: "#73a7f2", accent2: "#bed7ff",
  },
  "مدرب": {
    tag: "تاريخ المدربين", subtitle: "البداية | الفرق | الفلسفة | الإرث", schema: "Person",
    hero: name => `${name}: المسيرة التدريبية`,
    angle: "يركز على مسيرة المدرب ومحطاته وأثره الكروي، دون نسبة أفكار أو إنجازات غير موجودة في المصدر.",
    accent: "#b69ae7", accent2: "#ddcefa",
  },
  "قصة": {
    tag: "قصص كروية تاريخية", subtitle: "الواقعة | السياق | التفاصيل | الأثر", schema: "Event",
    hero: name => `${name}: القصة والسياق`,
    angle: "يعيد ترتيب الواقعة وسياقها وتفاصيلها كي يفهم القارئ ما حدث ولماذا بقيت محطة مؤثرة في الذاكرة الكروية.",
    accent: "#e49a64", accent2: "#f4c9a5",
  },
};

const HISTORY_CLUB_COLORS = {
  "ريال مدريد": ["#d4af37", "#f1d36a"],
  "برشلونة": ["#7aa7ff", "#c2d4ff"],
  "ليفربول": ["#e66f75", "#f3b0b4"],
  "أياكس أمستردام": ["#e77777", "#f4bcbc"],
  "مولودية الجزائر": ["#69c788", "#b5e8c5"],
  "شبيبة القبائل": ["#76c893", "#c0ebd0"],
  "وفاق سطيف": ["#d7dce3", "#ffffff"],
  "النادي الأهلي": ["#e46c72", "#f2b2b5"],
  "نادي بورتو": ["#68a8ec", "#bfdcff"],
  "نادي بنفيكا": ["#e47777", "#f3bcbc"],
};

function historyDesign(topic) {
  const base = HISTORY_TYPE_DESIGN[topic.type] || HISTORY_TYPE_DESIGN["قصة"];
  const colors = HISTORY_CLUB_COLORS[topic.name] || [base.accent, base.accent2];
  return { ...base, accent: colors[0], accent2: colors[1] };
}

function imageFigure(image, topic, index) {
  const alt = cleanText(image.alt || `صورة ${index} مرتبطة بـ ${topic.name}`).slice(0, 220);
  const credit = image.sourceUrl
    ? ` <a href="${escapeAttr(image.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(image.sourceTitle || image.publisher || "المصدر الرسمي")}</a>`
    : "";
  return `<figure class="history-photo history-photo-${index}"><img src="${escapeAttr(image.url)}" alt="${escapeAttr(alt)}" loading="lazy" decoding="async" width="1200" height="675"><figcaption>${escapeHtml(alt)}${credit}</figcaption></figure>`;
}


const HISTORY_ACHIEVEMENT_HEADING = /إنجاز|ألقاب|القاب|بطولات|جوائز|تكريم|honou?rs|achievements?|trophies|titles|awards|recognition|legacy/i;
const HISTORY_EVENT_HEADING = /أحداث|احداث|محطات|محطة|مسيرة|تسلسل|تاريخ|timeline|milestones?|events?|career|history|campaign|journey/i;
const HISTORY_ACHIEVEMENT_SENTENCE = /توج|فاز|يفوز|أحرز|احرز|حقق|نال|حصد|فوز|لقب|بطولة|جائزة|won|win|winner|lifted|claimed|secured|achieved|honou?r|trophy|title|award/i;
const HISTORY_EVENT_SENTENCE = /\b(?:1[0-9]{3}|20[0-9]{2})\b|year|season|when|after|before|joined|became|moved|played|match|final|التحق|انتقل|شارك|لعب|أصبح|بدأ|تولى|قاد|حدث|وقع|جرى|أقيم|انتهى|سجل|اعتزل/i;
const HISTORY_CARD_META = /دفتر الوقائع|تعليمات الكتابة|عدد الكلمات|كلمة في الملف|محاور تحريرية|فقرات/i;

function historySentences(value) {
  return cleanText(String(value || '').replace(/\*\*/g, ''))
    .split(/(?<=[.!؟])\s+/)
    .map(x => x.trim())
    .filter(x => x.length >= 25 && !HISTORY_CARD_META.test(x));
}

function historyClip(value) {
  const text = String(value || '').trim();
  if (text.length <= 190) return text;
  const cut = text.slice(0, 188);
  return cut.slice(0, Math.max(80, cut.lastIndexOf(' '))) + '…';
}

/* بطاقات تحريرية من المقال نفسه: لا عدد كلمات ولا عدد صور ولا إحصاءات قالب. */
export function historyHighlights(content) {
  const sections = [];
  let current = { heading: '', texts: [] };
  sections.push(current);
  for (const block of parseBlocks(content)) {
    if (block.kind === 'h2' || block.kind === 'h3') {
      current = { heading: block.text, texts: [] };
      sections.push(current);
    } else if (block.kind === 'p' || block.kind === 'quote') {
      current.texts.push(block.text);
    }
  }
  const withSentences = sections.map(section => ({
    ...section,
    sentences: section.texts.flatMap(historySentences),
  }));
  const allSentences = withSentences.flatMap(section => section.sentences);
  const achievements = [], events = [], used = new Set();
  const add = (target, sentence) => {
    if (target.length >= 3) return;
    const key = normalized(sentence).replace(/\s+/g, ' ');
    if (!key || used.has(key)) return;
    used.add(key);
    target.push(historyClip(sentence));
  };
  const addPreferred = (target, sentences, preferred) => {
    sentences.filter(x => preferred.test(x)).forEach(x => add(target, x));
    if (target.length < 3) sentences.forEach(x => add(target, x));
  };

  const achievementSections = withSentences.filter(x => HISTORY_ACHIEVEMENT_HEADING.test(x.heading));
  for (const section of achievementSections) addPreferred(achievements, section.sentences, HISTORY_ACHIEVEMENT_SENTENCE);
  if (!achievements.length) allSentences.filter(x => HISTORY_ACHIEVEMENT_SENTENCE.test(x)).forEach(x => add(achievements, x));

  const exactEventSections = withSentences.filter(x => /أحداث|احداث|events?|timeline/i.test(x.heading) && !HISTORY_ACHIEVEMENT_HEADING.test(x.heading));
  const eventSections = exactEventSections.length ? exactEventSections : withSentences.filter(x => HISTORY_EVENT_HEADING.test(x.heading) && !HISTORY_ACHIEVEMENT_HEADING.test(x.heading));
  for (const section of eventSections) addPreferred(events, section.sentences, HISTORY_EVENT_SENTENCE);
  if (!events.length) allSentences.filter(x => HISTORY_EVENT_SENTENCE.test(x)).forEach(x => add(events, x));

  return { achievements, events };
}


/* حتى 6 بطاقات موضوعية. العناوين والجمل مأخوذة من محاور المقال،
   والجمل المستعملة في الإنجازات/الأحداث لا تتكرر في باقي البطاقات. */
export function historyTopicCards(content) {
  const highlights = historyHighlights(content);
  const cards = [
    { title: 'الإنجازات', items: highlights.achievements },
    { title: 'الأحداث', items: highlights.events },
  ];
  const used = new Set([...highlights.achievements, ...highlights.events]);
  const sections = [];
  let current = { heading: '', texts: [] };
  sections.push(current);
  for (const block of parseBlocks(content)) {
    if (block.kind === 'h2' || block.kind === 'h3') {
      current = { heading: block.text, texts: [] };
      sections.push(current);
    } else if (block.kind === 'p' || block.kind === 'quote') {
      current.texts.push(block.text);
    }
  }
  for (const section of sections) {
    if (cards.length >= 6) break;
    const heading = cleanText(section.heading).replace(/\*\*/g, '').trim();
    if (!heading || /مدخل|مقدمة|خاتمة|خلاصة|introduction|conclusion|summary/i.test(heading)) continue;
    const items = [];
    for (const sentence of section.texts.flatMap(historySentences)) {
      const clipped = historyClip(sentence);
      if (used.has(clipped)) continue;
      used.add(clipped);
      items.push(clipped);
      if (items.length === 2) break;
    }
    if (items.length) cards.push({ title: historyClip(heading).slice(0, 70), items });
  }
  return cards.slice(0, 6);
}

function historyCard(title, items, fallback) {
  const values = items.length ? items : [fallback];
  return `<div class="club-stat club-fact"><h2>${escapeHtml(title)}</h2><ul>${values.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></div>`;
}

export function buildArticleHtml({ topic, title, content, images, sources = [] }) {
  const photos = (images || []).filter(image => image && image.url).slice(0, HISTORY_CFG.imageCount);
  if (photos.length !== HISTORY_CFG.imageCount) {
    throw new Error(`القالب يحتاج ${HISTORY_CFG.imageCount} صور مرتبطة؛ المتاح ${photos.length}.`);
  }
  const design = historyDesign(topic);
  const discoveryMeta = topic.discoveryKey ? `<meta content="${escapeAttr(topic.discoveryKey)}" itemprop="identifier"><meta content="${escapeAttr((topic.discoveryAnchors || []).join(","))}" itemprop="keywords">` : "";
  const blocks = parseBlocks(content);
  const paragraphCount = blocks.filter(x => x.kind === "p").length;
  const thirdAfter = Math.max(3, Math.ceil(paragraphCount * 0.65));
  const topicCards = historyTopicCards(content);
  const heroCredit = photos[0].sourceUrl
    ? `<p class="history-hero-credit">صورة الغلاف: <a href="${escapeAttr(photos[0].sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(photos[0].sourceTitle || photos[0].publisher || "المصدر الرسمي")}</a></p>`
    : "";
  const officialSources = [];
  const seenSources = new Set();
  for (const source of sources || []) {
    const url = String(source?.url || "").trim();
    if (!/^https:\/\//i.test(url) || seenSources.has(url)) continue;
    seenSources.add(url);
    officialSources.push({ url, title: cleanText(source.title || source.publisher || "مصدر رسمي").slice(0, 220) });
  }
  let paragraphs = 0, secondInserted = false, thirdInserted = false;
  let html = `<!-- KOROVA_ORIGINAL_V1 --><!-- KOROVA_HISTORY_V2 --><article class="korova-club-report" dir="rtl" lang="ar" itemscope itemtype="https://schema.org/${design.schema}" style="--accent:${design.accent};--accent2:${design.accent2};--dark:#08090c;--card:#111318;--soft:#191c23;">` +
    `<meta content="${escapeAttr(topic.name)}" itemprop="name"><meta content="${escapeAttr(title)}" itemprop="headline">${discoveryMeta}<style>` +
    `.korova-club-report{max-width:1000px;margin:auto;background:var(--dark);color:#edf0f5;font-family:Arial,Tahoma,sans-serif;border-radius:18px;overflow:hidden}.korova-club-report *{box-sizing:border-box}.korova-club-report .club-hero{background:linear-gradient(135deg,#15130b,#403512,#090b0f);padding:15px}.korova-club-report .club-hero figure{height:420px;margin:0;border-radius:18px;overflow:hidden;position:relative;background:#111318}.korova-club-report .club-hero img{width:100%;height:100%;object-fit:cover;object-position:center 30%;display:block}.korova-club-report .club-overlay{position:absolute;right:0;bottom:0;left:0;padding:70px 40px 35px;background:linear-gradient(to top,rgba(3,4,6,.98),transparent)}.korova-club-report .club-tag{display:inline-block;background:var(--accent);color:#19150a;padding:5px 16px;border-radius:20px;font-size:13px;font-weight:bold}.korova-club-report .club-overlay h1{font-size:44px;line-height:1.3;color:#fff;margin:12px 0 5px}.korova-club-report .club-sub{color:var(--accent2);font-size:18px;font-weight:bold;margin:0}.korova-club-report .club-body{padding:35px}.korova-club-report .club-stats{display:grid;grid-template-columns:repeat(2,1fr);gap:15px}.korova-club-report .club-stat{background:linear-gradient(145deg,#292312,#13151b);border:1px solid #63542c;border-radius:16px;padding:21px 18px;text-align:right}.korova-club-report .club-stat b{display:block;font-size:31px;color:var(--accent2)}.korova-club-report .club-stat span{display:block;color:#fff;font-size:13px;font-weight:bold;margin-top:5px}.korova-club-report .club-stat h2{color:var(--accent2);font-size:21px;margin:0 0 14px;border-right:4px solid var(--accent);padding-right:10px}.korova-club-report .club-stat ul{list-style:none;padding:0;margin:0}.korova-club-report .club-stat li{color:#f2f3f5;font-size:14px;line-height:1.85;margin:0 0 10px;padding-right:12px;border-right:2px solid #4b4230}.korova-club-report .club-stat li:last-child{margin-bottom:0}.korova-club-report .club-info{display:grid;grid-template-columns:.8fr 1.2fr;gap:20px;margin:30px 0}.korova-club-report .club-box{background:var(--card);border:1px solid #30343d;border-radius:18px;padding:25px}.korova-club-report .club-box h2{color:var(--accent2);font-size:22px;margin:0 0 18px;border-right:4px solid var(--accent);padding-right:12px}.korova-club-report dt{color:#9d9b90;font-size:13px;margin-top:9px}.korova-club-report dd{color:#fff;margin:0}.korova-club-report .club-box p{line-height:1.9;margin:0}.korova-club-report .club-content{max-width:900px;margin:auto;font-size:16px;line-height:2.12}.korova-club-report .club-content h2{font-size:28px;line-height:1.5;color:var(--accent2);border-right:5px solid var(--accent);padding-right:15px;margin:42px 0 18px}.korova-club-report .club-content h3{font-size:21px;line-height:1.5;color:#fff;margin:32px 0 14px}.korova-club-report .club-content p{margin:0 0 24px}.korova-club-report .club-highlight{background:linear-gradient(90deg,rgba(212,175,55,.03),rgba(212,175,55,.12));border-right:3px solid var(--accent);border-radius:12px;padding:20px;margin:0 0 24px}.korova-club-report .history-photo{margin:28px 0;border-radius:16px;overflow:hidden;background:var(--card);border:1px solid #30343d}.korova-club-report .history-photo img{width:100%;height:360px;object-fit:cover;object-position:center 30%;display:block}.korova-club-report .history-photo figcaption{padding:10px 14px;color:#c6c9d1;font-size:13px;text-align:center}.korova-club-report .history-photo figcaption a,.korova-club-report .history-hero-credit a,.korova-club-report .history-references a{color:var(--accent2);text-decoration:underline}.korova-club-report .history-hero-credit{margin:10px 4px 0;color:#c6c9d1;font-size:12px;text-align:left}.korova-club-report .history-references{margin:36px 0 0;padding:22px;background:var(--card);border:1px solid #30343d;border-radius:16px}.korova-club-report .history-references h2{margin:0 0 14px;color:var(--accent2);font-size:21px}.korova-club-report .history-references ol{margin:0;padding-right:22px}.korova-club-report .history-references li{margin:0 0 10px;line-height:1.8}@media(max-width:760px){.korova-club-report .club-hero{padding:10px}.korova-club-report .club-hero figure{height:310px}.korova-club-report .club-overlay{padding:60px 20px 24px}.korova-club-report .club-overlay h1{font-size:32px}.korova-club-report .club-sub{font-size:15px}.korova-club-report .club-body{padding:20px}.korova-club-report .club-stats{grid-template-columns:1fr;gap:10px}.korova-club-report .club-stat{padding:15px 8px}.korova-club-report .club-stat b{font-size:25px}.korova-club-report .club-info{grid-template-columns:1fr}.korova-club-report .club-content h2{font-size:23px}.korova-club-report .history-photo img{height:250px}}@media(max-width:380px){.korova-club-report .club-stats{grid-template-columns:1fr}.korova-club-report .club-overlay h1{font-size:27px}}</style>` +
    `<header class="club-hero"><figure><img src="${escapeAttr(photos[0].url)}" alt="${escapeAttr(cleanText(photos[0].alt || `صورة رئيسية مرتبطة بـ ${topic.name}`).slice(0, 220))}" decoding="async" itemprop="image" loading="eager" width="1200" height="675"><div class="club-overlay"><span class="club-tag">KOROVA | ${escapeHtml(design.tag)}</span><h1 itemprop="name">${escapeHtml(design.hero(topic.name))}</h1><p class="club-sub">${escapeHtml(design.subtitle)}</p></div></figure>${heroCredit}</header>` +
    `<section class="club-body"><div class="club-stats">${topicCards.map(card => historyCard(card.title, card.items, "محطات موثقة في متن الملف.")).join("")}</div><main class="club-content">`;

  const addSecond = () => { if (!secondInserted) { html += imageFigure(photos[1], topic, 2); secondInserted = true; } };
  const addThird = () => { if (!thirdInserted) { html += imageFigure(photos[2], topic, 3); thirdInserted = true; } };

  for (const block of blocks) {
    if (block.kind === "h2") html += `<h2>${escapeHtml(block.text)}</h2>`;
    else if (block.kind === "h3") html += `<h3>${escapeHtml(block.text)}</h3>`;
    else if (block.kind === "quote") html += `<blockquote class="club-highlight">${richText(block.text)}</blockquote>`;
    else {
      paragraphs++;
      html += `<p>${richText(block.text)}</p>`;
      if (paragraphs === 1) addSecond();
      if (paragraphs === thirdAfter) addThird();
    }
  }
  addSecond();
  addThird();
  if (officialSources.length) {
    html += `<aside class="history-references" aria-label="المصادر الرسمية"><h2>المصادر الرسمية</h2><ol>${officialSources.map(source => `<li><a href="${escapeAttr(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.title)}</a></li>`).join("")}</ol></aside>`;
  }
  html += `</main></section></article>`;
  return html;
}

/* إصلاح المقالات المنشورة بالقالب القديم من دون إعادة كتابة المتن أو
   اختلاق حقائق: نستخرج النص والصور من HTML نفسه ثم نعيد بناءه بلا
   إحصاءات قالب وبطاقات ملف وبلا رابط مصدر ظاهر. */
const HISTORY_LEGACY_VISIBLE = /كلمة في الملف|صور مرتبطة|محاور تحريرية|>\s*فقرات\s*<\/span>|بطاقة الملف|زاوية القراءة|class=["'][^"']*history-source(?:["'\s]|$)|class=["'][^"']*club-info/i;

function historyAttr(tag, name) {
  const match = String(tag || '').match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i'));
  return match ? match[1] : '';
}

function historyDecode(value) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…' };
  return String(value || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity) => {
    if (entity[0] !== '#') return named[entity.toLowerCase()] ?? whole;
    const hex = entity[1].toLowerCase() === 'x';
    const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return whole;
    try { return String.fromCodePoint(code); } catch { return whole; }
  });
}

function historyFragmentText(value) {
  const withMarkdown = String(value || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<strong\b[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
    .replace(/<[^>]+>/g, '');
  return cleanText(historyDecode(withMarkdown));
}

function historyMeta(html, property) {
  for (const match of String(html || '').matchAll(/<meta\b[^>]*>/gi)) {
    if (historyAttr(match[0], 'itemprop') === property) return historyDecode(historyAttr(match[0], 'content')).trim();
  }
  return '';
}

function historyImageUrl(tag) {
  return historyDecode(historyAttr(tag, 'src')).trim();
}

function historyExistingType(html, name) {
  const known = HISTORY_TOPICS.find(topic => entityKey(topic.name) === entityKey(name));
  if (known) return known;
  const typeMatch = String(html || '').match(/<dt>\s*النوع\s*<\/dt>\s*<dd>([\s\S]*?)<\/dd>/i);
  const value = historyFragmentText(typeMatch?.[1] || '');
  const type = /مدرب/.test(value) ? 'مدرب' : /لاعب/.test(value) ? 'لاعب' : /نادي|أندية/.test(value) ? 'نادي' : /بطولة/.test(value) ? 'بطولة' : 'قصة';
  return { name, type };
}

export function historyHtmlNeedsRepair(html) {
  const value = String(html || '');
  if (!/KOROVA_HISTORY_V[12]|KOROVA_ORIGINAL_V1/.test(value) || !/korova-club-report/.test(value)) return false;
  return !/KOROVA_HISTORY_V2/.test(value) || HISTORY_LEGACY_VISIBLE.test(value);
}

export function extractHistoryArticle(html) {
  const value = String(html || '');
  const name = historyMeta(value, 'name');
  const title = historyMeta(value, 'headline') || name;
  if (!name || !title) throw new Error('تعذر استخراج موضوع وعنوان المقال التاريخي.');
  const topic = historyExistingType(value, name);

  const hero = value.match(/<header\b[^>]*class=["'][^"']*club-hero[^"']*["'][^>]*>([\s\S]*?)<\/header>/i)?.[1] || '';
  const heroImage = hero.match(/<img\b[^>]*>/i)?.[0];
  const photoImages = [...value.matchAll(/<figure\b[^>]*class=["'][^"']*history-photo[^"']*["'][^>]*>([\s\S]*?)<\/figure>/gi)]
    .map(match => match[1].match(/<img\b[^>]*>/i)?.[0] || '');
  let urls = [heroImage || '', ...photoImages].filter(Boolean).map(historyImageUrl).filter(Boolean);
  if (new Set(urls).size !== 3) {
    urls = [...value.matchAll(/<img\b[^>]*>/gi)].map(match => historyImageUrl(match[0])).filter(Boolean);
  }
  urls = [...new Set(urls)].slice(0, 3);
  if (urls.length !== 3) throw new Error(`الصور الموجودة في المقال القديم ${urls.length}/3؛ لم يتغير المقال.`);

  const main = value.match(/<main\b[^>]*class=["'][^"']*club-content[^"']*["'][^>]*>([\s\S]*?)<\/main>/i)?.[1];
  if (!main) throw new Error('تعذر استخراج متن المقال التاريخي؛ لم يتغير المقال.');
  const withoutPhotos = main.replace(/<figure\b[\s\S]*?<\/figure>/gi, '');
  const lines = [];
  for (const match of withoutPhotos.matchAll(/<(h2|h3|p|blockquote)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
    if (/history-source/i.test(match[2])) continue;
    const textValue = historyFragmentText(match[3]);
    if (!textValue) continue;
    const kind = match[1].toLowerCase();
    lines.push(kind === 'h2' ? '## ' + textValue : kind === 'h3' ? '### ' + textValue : kind === 'blockquote' ? '> ' + textValue : textValue);
  }
  const content = lines.join('\n').trim();
  if (lines.length < 3 || wordCount(content) < 40) throw new Error('المتن المستخرج قصير أو غير مكتمل؛ لم يتغير المقال.');
  return { topic, title, content, images: urls.map(url => ({ url })) };
}

export function repairHistoryHtml(html) {
  const value = String(html || '');
  if (!historyHtmlNeedsRepair(value)) return { changed: false, html: value };
  const extracted = extractHistoryArticle(value);
  const next = buildArticleHtml(extracted);
  if (HISTORY_LEGACY_VISIBLE.test(next) || !/KOROVA_HISTORY_V2/.test(next)) {
    throw new Error('فشل التحقق من القالب الجديد؛ لم يتغير المقال.');
  }
  if ((next.match(/<img\b/g) || []).length !== 3) throw new Error('القالب الجديد لا يحتوي ثلاث صور؛ لم يتغير المقال.');
  return { changed: next !== value, html: next, words: wordCount(extracted.content), topic: extracted.topic.name };
}

function requiredEnv(env, names) {
  const missing = names.filter(name => !String(env[name] || "").trim());
  if (missing.length) throw new Error(`متغيرات ناقصة للنشر: ${missing.join(", ")}`);
}

export async function createBloggerClient(env = process.env, fetcher = fetchJson) {
  requiredEnv(env, ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"]);
  const blogId = env.HISTORY_BLOG_ID || env.KH_NEWS_BLOG_ID || env.BLOG_ID;
  requiredEnv({ ...env, HISTORY_BLOG_ID: blogId }, ["HISTORY_BLOG_ID"]);
  const tokenData = await fetcher("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }).toString(),
  });
  if (!tokenData.access_token) throw new Error("Google OAuth لم يرجع access token.");
  const auth = { Authorization: `Bearer ${tokenData.access_token}` };
  const base = `https://www.googleapis.com/blogger/v3/blogs/${encodeURIComponent(blogId)}/posts`;
  return {
    async listTitles() {
      const titles = [];
      /* نفحص المنشور والمسودة: وضع HISTORY_PUBLISH_LIVE=0 يحفظ مسودات،
         ولا يجوز أن تتحول إلى تكرار في الدورة التالية. */
      for (const status of ["LIVE", "DRAFT"]) {
        let pageToken = "";
        for (let guard = 0; guard < 10; guard++) {
          const url = `${base}?status=${status}&maxResults=500&fetchBodies=false${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
          const data = await fetcher(url, { headers: auth });
          (data.items || []).forEach(post => { if (post.title) titles.push(String(post.title)); });
          pageToken = data.nextPageToken || "";
          if (!pageToken) break;
        }
      }
      return titles;
    },
    async publish(article, live) {
      const data = await fetcher(`${base}?isDraft=${live ? "false" : "true"}`, {
        method: "POST",
        retries: 0, /* لا نعيد POST للنشر: الرد غير الواضح قد يتبعه منشور فعلي. */
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "blogger#post",
          title: article.title,
          content: article.html,
          labels: article.labels,
          searchDescription: article.description.slice(0, 150),
        }),
      });
      if (!data.id && !data.url) throw new Error("Blogger لم يرجع معرف المقال أو رابطه.");
      return {
        ...data,
        url: data.url || `https://www.blogger.com/blog/post/edit/${encodeURIComponent(blogId)}/${encodeURIComponent(data.id)}`,
      };
    },
  };
}

function topicMatches(topic, requested) {
  const wanted = entityKey(requested);
  return [topic.name, ...(topic.aliases || [])].some(name => entityKey(name) === wanted);
}

export async function runHistory(options = {}) {
  const env = options.env || process.env;
  const publish = options.publish === true;
  const requested = String(options.topic || env.HISTORY_TOPIC || "").trim();
  const fetcher = options.fetchJson || fetchJson;
  let blogger = options.blogger || null;
  let publishedKeys = new Set();
  if (publish) {
    blogger ||= await createBloggerClient(env, fetcher);
    const titles = await blogger.listTitles();
    publishedKeys = new Set(titles.map(entityKey));
  }

  let topics = HISTORY_TOPICS.filter(topic => !requested || topicMatches(topic, requested));
  if (requested && !topics.length) throw new Error("الموضوع المطلوب غير موجود في HISTORY_TOPICS.");
  topics = topics.filter(topic => !publishedKeys.has(entityKey(historyTitle(topic))));
  if (!topics.length) return { ok: true, published: false, skipped: true, reason: "الموضوع منشور من قبل أو لا توجد مواضيع جديدة." };

  const errors = [];
  for (const topic of topics.slice(0, Number(env.HISTORY_MAX_ATTEMPTS || HISTORY_CFG.maxAttempts))) {
    let article;
    try {
      article = await buildHistoryArticle(topic, { fetchJson: fetcher, generateText: options.generateText, env });
    } catch (error) {
      errors.push({ topic: topic.name, error: String(error.message || error).slice(0, 240) });
      if (temporaryError(error)) return { ok: false, retry: true, error: String(error.message || error), errors };
      continue;
    }

    if (!publish) {
      const output = options.previewFile || env.HISTORY_PREVIEW_OUTPUT || HISTORY_CFG.previewFile;
      await (options.writeFile || fsWriteFile)(output, article.html, "utf8");
      return {
        ok: true, preview: true, published: false, topic: topic.name, title: article.title,
        words: article.words, images: article.images.length, sourceUrl: article.sourceUrl, file: output,
      };
    }

    /* لا نلتقط خطأ Blogger وننتقل لموضوع آخر: قد يكون الطلب وصل فعلًا. */
    const live = String(env.HISTORY_PUBLISH_LIVE || "0") === "1";
    const post = await blogger.publish(article, live);
    return {
      ok: true, published: true, draft: !live, topic: topic.name, title: article.title,
      words: article.words, images: article.images.length, url: post.url,
    };
  }
  return { ok: false, published: false, error: "لم يجتز أي موضوع الحراس في هذه الدورة.", errors };
}

/* The daily entry point owns execution. This shared module deliberately has
   no legacy CLI side effect, so obsolete source adapters cannot be pulled into
   the official-only daily bundle. */
