#!/usr/bin/env node
/**
 * KOROVA DIRECT NEWS V1
 * RSS مباشر ← مقال عربي أصلي كامل ← Blogger.
 * بلا Worker، بلا KV، بلا طابور مسودات، وبلا backlog.
 */

import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const NEWS_SOURCES = [
  { id: 'cnn-ar', name: 'CNN عربي', url: 'https://arabic.cnn.com/sport/rss', hosts: ['arabic.cnn.com'], arabic: true },
  { id: 'echorouk', name: 'الشروق', url: 'https://www.echoroukonline.com/sport/feed/', hosts: ['echoroukonline.com'], arabic: true },
  { id: 'ennahar', name: 'النهار', url: 'https://www.ennaharonline.com/sport/feed/', hosts: ['ennaharonline.com'], arabic: true },
  { id: 'bbc', name: 'BBC Sport', url: 'https://feeds.bbci.co.uk/sport/football/rss.xml', hosts: ['bbc.com', 'bbc.co.uk'], arabic: false },
  { id: 'guardian', name: 'The Guardian', url: 'https://www.theguardian.com/football/rss', hosts: ['theguardian.com'], arabic: false },
  { id: 'sky', name: 'Sky Sports', url: 'https://www.skysports.com/rss/11095', hosts: ['skysports.com'], arabic: false },
  { id: 'dzfoot', name: 'DZfoot', url: 'https://www.dzfoot.com/feed', hosts: ['dzfoot.com'], arabic: false },
  { id: 'gazette', name: 'La Gazette du Fennec', url: 'https://lagazettedufennec.com/feed/', hosts: ['lagazettedufennec.com'], arabic: false },
];

const MARKER = 'KOROVA_DIRECT_NEWS_V1';
const DEFAULT_FEED = 'https://korovasa.blogspot.com/feeds/posts/default?alt=json&max-results=150';
const NON_FOOTBALL = /كرة السلة|الكرة الطائرة|كرة اليد|التنس|الملاكمة|الجمباز|ألعاب القوى|السباحة|الفورمولا|فورمولا|\bNBA\b|\bNFL\b|\brugby\b|\bcricket\b|\btennis\b|\bbasketball\b|\bgymnastics\b|\bswimming\b|formula\s*1/i;
/* المطلوب خبر واحد واضح، لا صفحة تجمع نتائج وإصابات وأخبارًا مختلفة. */
const MULTI_STORY_PAGE = /\bround\s*-?up\b|\broundup\b|\blive\s+blog\b|\blatest\s+(?:news|updates)\b|ملخص مباريات|نشرة أخبار|مستجدات|آخر التطورات/i;
const WOMENS_FOOTBALL = /\bwsl\b|\bwomen(?:'s|s)?\b|السيدات|للسيدات|النساء|نسائية|f[ée]minine|femenil|femminile|frauen/i;

function num(env, key, fallback, min, max) {
  const n = Number(env[key] ?? fallback);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}
export function cleanText(value) {
  return String(value ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}
export function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
export function decodeXml(value) {
  return String(value ?? '').replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}
export function normalizeTitle(value) {
  return cleanText(value).toLowerCase().normalize('NFKD').replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
}
export function cleanNewsUrl(value) {
  const u = new URL(String(value));
  if (u.protocol !== 'https:' || u.username || u.password) throw new Error('رابط خبر غير صالح');
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid'].forEach(k => u.searchParams.delete(k));
  u.hash = '';
  return u.toString();
}
function hostMatches(url, hosts) {
  try {
    const h = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    return hosts.some(d => h === d || h.endsWith('.' + d));
  } catch { return false; }
}
function xmlTag(block, tag) {
  const m = new RegExp('<' + tag + '\\b[^>]*>([\\s\\S]*?)<\\/' + tag + '>', 'i').exec(block);
  return m ? decodeXml(m[1]) : '';
}
export function parseRss(source, xml, now = Date.now(), maxAgeHours = 6) {
  const out = [];
  for (const block of String(xml).match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || []) {
    const title = cleanText(xmlTag(block, 'title').replace(/<[^>]+>/g, ' '));
    const description = cleanText(xmlTag(block, 'description').replace(/<[^>]+>/g, ' '));
    const published = Date.parse(xmlTag(block, 'pubDate') || xmlTag(block, 'dc:date'));
    let link = '';
    try { link = cleanNewsUrl(xmlTag(block, 'link')); } catch { continue; }
    if (!title || title.length < 12 || !published || published > now + 3600000 || now - published > maxAgeHours * 3600000) continue;
    const context = title + ' ' + description + ' ' + link;
    if (/\blive\b|مباشر|مباشرة|بث مباشر/i.test(title + ' ' + description) || /\/live(?:\/|$)/i.test(link) || MULTI_STORY_PAGE.test(context)) continue;
    if (!hostMatches(link, source.hosts) || NON_FOOTBALL.test(title + ' ' + description)) continue;
    out.push({ sourceId: source.id, sourceName: source.name, title, description, link, published, arabic: !!source.arabic, women: WOMENS_FOOTBALL.test(context) });
  }
  return out;
}

async function fetchText(fetchImpl, url, timeoutMs = 12000, accept = 'text/html,application/xhtml+xml,application/rss+xml,application/xml;q=0.9,*/*;q=0.5', maxChars = 1600000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { redirect: 'follow', signal: ctl.signal, headers: { Accept: accept, 'User-Agent': 'KorovaDirectNews/1.0', 'Accept-Language': 'ar,en;q=0.8' } });
    const text = String(await res.text());
    return { ok: res.ok, status: res.status, url: res.url || url, text: text.slice(0, maxChars) };
  } finally { clearTimeout(timer); }
}

async function fetchWithTimeout(fetchImpl, url, options = {}, timeoutMs = 20000) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
  try { return await fetchImpl(url, { ...options, signal: ctl.signal }); }
  finally { clearTimeout(timer); }
}

async function isValidNewsImage(fetchImpl, url) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const res = await fetchWithTimeout(fetchImpl, url, { method, headers: { Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.3', 'User-Agent': 'Mozilla/5.0 (compatible; KorovaDirectNews/1.0)' } }, 12000);
      const type = String(res.headers.get('content-type') || '').toLowerCase();
      const valid = res.ok && /^image\/(?:jpe?g|png|webp|gif|avif)(?:\s*;|$)/.test(type);
      if (res.body) await res.body.cancel().catch(() => {});
      if (valid) return true;
    } catch { /* Try GET after a rejected or unsupported HEAD request. */ }
  }
  return false;
}

export async function collectCandidates(env = {}, fetchImpl = fetch) {
  const maxAgeHours = num(env, 'NEWS_MAX_AGE_HOURS', 6, 1, 24);
  const now = Date.now();
  const results = await Promise.allSettled(NEWS_SOURCES.map(async source => {
    const page = await fetchText(fetchImpl, source.url, 11000, 'application/rss+xml,application/atom+xml,application/xml,text/xml;q=0.9,*/*;q=0.4');
    if (!page.ok) throw new Error(source.name + ' HTTP ' + page.status);
    return parseRss(source, page.text, now, maxAgeHours);
  }));
  const items = [], feeds = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') { items.push(...r.value); feeds.push({ id: NEWS_SOURCES[i].id, ok: true, items: r.value.length }); }
    else feeds.push({ id: NEWS_SOURCES[i].id, ok: false, error: cleanText(r.reason && r.reason.message || r.reason).slice(0, 140) });
  });
  const unique = new Map();
  for (const item of items) {
    const key = item.link;
    const titleKey = normalizeTitle(item.title);
    if (!unique.has(key) && ![...unique.values()].some(x => normalizeTitle(x.title) === titleKey)) unique.set(key, item);
  }
  const candidates = [...unique.values()].sort((a, b) => b.published - a.published || Number(b.arabic) - Number(a.arabic));
  return { candidates, feeds };
}

function htmlAttr(tag, name) {
  const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return m ? decodeXml(m[1] || m[2] || m[3] || '').trim() : '';
}
export function extractArticleImages(html, baseUrl) {
  const out = [];
  const add = raw => {
    raw = String(raw || '').trim();
    if (!raw || raw.startsWith('data:') || /logo|avatar|placeholder|sprite/i.test(raw)) return;
    try {
      const u = new URL(raw, baseUrl);
      if (u.protocol === 'http:') u.protocol = 'https:';
      if (u.protocol !== 'https:') return;
      u.hash = '';
      if (!out.includes(u.toString())) out.push(u.toString());
    } catch { /* Ignore malformed image URLs. */ }
  };
  for (const tag of String(html || '').match(/<meta\b[^>]*>/gi) || []) {
    const key = htmlAttr(tag, 'property') || htmlAttr(tag, 'name');
    if (/^(?:og:image(?::secure_url)?|twitter:image(?::src)?)$/i.test(key)) add(htmlAttr(tag, 'content'));
  }
  const article = /<article\b[^>]*>([\s\S]*?)<\/article>/i.exec(String(html || ''));
  for (const tag of String(article && article[1] || '').match(/<img\b[^>]*>/gi) || [])
    add(htmlAttr(tag, 'src') || htmlAttr(tag, 'data-src') || htmlAttr(tag, 'data-lazy-src'));
  return out.slice(0, 5);
}

export function extractArticleText(html) {
  let body = String(html || '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<(nav|header|footer|aside|form)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  const article = /<article\b[^>]*>([\s\S]*?)<\/article>/i.exec(body);
  let scope = article && article[1].length > 300 ? article[1] : body;
  let paragraphs = extractParagraphs(scope);
  if (paragraphs.join(' ').length < 300 && scope !== body) paragraphs = extractParagraphs(body);
  return paragraphs.join('\n').slice(0, 14000);
}
function extractParagraphs(scope) {
  const out = [], seen = new Set();
  for (const p of String(scope).match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) || []) {
    const text = cleanText(decodeXml(p.replace(/<[^>]+>/g, ' ')));
    if (text.length < 35 || /cookie|اشترك الآن|اشترك في|حقوق النشر|copyright|تابعنا على|اقرأ أيضا|اقرأ أيضاً/i.test(text)) continue;
    const key = normalizeTitle(text).slice(0, 100);
    if (!key || seen.has(key)) continue;
    seen.add(key); out.push(text);
    if (out.length >= 35) break;
  }
  return out;
}

function localDay(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
export async function readBloggerState(env = {}, fetchImpl = fetch) {
  const url = env.NEWS_BLOG_FEED || DEFAULT_FEED;
  const page = await fetchText(fetchImpl, url, 20000, 'application/json', 8000000);
  if (!page.ok) throw new Error('تعذر قراءة حالة Blogger: HTTP ' + page.status);
  let data;
  try { data = JSON.parse(page.text); } catch { throw new Error('رد Blogger feed غير صالح'); }
  const entries = data.feed && Array.isArray(data.feed.entry) ? data.feed.entry : [];
  const sources = new Set(), titles = new Set(), missingImages = [], today = localDay();
  let lastPublishAt = 0, todayCount = 0;
  for (const entry of entries) {
    const title = entry.title && entry.title.$t || '';
    if (title) titles.add(normalizeTitle(title));
    const html = entry.content && entry.content.$t || '';
    const marker = new RegExp(MARKER + ';SOURCE:([^\\s]+)').exec(html);
    const directPost = html.includes(MARKER) || /<article\b[^>]*class=["'][^"']*korova-direct-news/i.test(html);
    if (directPost) {
      let sourceUrl = '';
      if (marker) {
        try { sourceUrl = decodeURIComponent(marker[1]); } catch { sourceUrl = marker[1]; }
      } else {
        const href = /<a\b[^>]*href=["']([^"']+)["']/i.exec(html);
        if (href) sourceUrl = decodeXml(href[1]);
      }
      if (sourceUrl) sources.add(sourceUrl);
      const at = Date.parse(entry.published && entry.published.$t || '') || 0;
      lastPublishAt = Math.max(lastPublishAt, at);
      if (entry.published && localDay(new Date(at)) === today) todayCount++;
      const postId = (/(?:^|\.)post-(\d+)/.exec(entry.id && entry.id.$t || '') || [])[1] || '';
      const postUrl = ((entry.link || []).find(x => x && x.rel === 'alternate') || {}).href || '';
      if (postId && sourceUrl && !/<img\b/i.test(html)) missingImages.push({ postId, title, sourceUrl, content: html, url: postUrl });
    }
  }
  return { sources, titles, lastPublishAt, todayCount, missingImages, entries: entries.length };
}

function longestRun(a, b) {
  const aa = normalizeTitle(a).split(' ').filter(Boolean), bb = new Set();
  const bt = normalizeTitle(b).split(' ').filter(Boolean);
  for (let n = 1; n <= Math.min(14, bt.length); n++) for (let i = 0; i + n <= bt.length; i++) bb.add(n + ':' + bt.slice(i, i + n).join(' '));
  let best = 0;
  for (let n = Math.min(14, aa.length); n >= 1 && best === 0; n--) {
    for (let i = 0; i + n <= aa.length; i++) if (bb.has(n + ':' + aa.slice(i, i + n).join(' '))) { best = n; break; }
  }
  return best;
}
function digits(value) {
  return String(value).replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 1776));
}
export function validateGeneratedArticle(article, sourceText, context = {}) {
  const title = cleanText(article.title), body = String(article.body || '').trim();
  const words = cleanText(body).split(/\s+/).filter(Boolean).length;
  if (title.length < 20 || title.length > 110) throw new Error('عنوان المقال غير صالح');
  if (context.women && !/السيدات|للسيدات|النساء|نسائية/.test(title)) throw new Error('عنوان خبر السيدات لا يوضح أنه عن كرة قدم السيدات');
  if (words < 150 || words > 650) throw new Error('طول المقال غير صالح: ' + words);
  if (body.split(/\n{2,}/).filter(x => x.trim()).length < 3) throw new Error('المقال يحتاج 3 فقرات على الأقل');
  if (/https?:\/\//i.test(body)) throw new Error('المقال يحتوي رابطًا غير مطلوب');
  if (longestRun(title + ' ' + body, sourceText) > 10) throw new Error('صياغة قريبة حرفيًا من المصدر');
  const sourceNums = new Set((digits(sourceText).match(/\d+(?:[.,:/-]\d+)*/g) || []));
  const outNums = [...new Set(digits(title + ' ' + body).match(/\d+(?:[.,:/-]\d+)*/g) || [])];
  const unknown = outNums.filter(n => !sourceNums.has(n));
  if (unknown.length) throw new Error('أرقام غير موجودة في المصدر: ' + unknown.slice(0, 4).join(','));
  const summary = cleanText(article.summary || body.split(/\n{2,}/)[0]).slice(0, 155);
  return { title, body, summary, words };
}
function parseJsonText(raw) {
  const text = String(raw || '').replace(/^```(?:json)?/i, '').replace(/```$/g, '').trim();
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('رد الكاتب ليس JSON');
  return JSON.parse(text.slice(start, end + 1));
}

async function callProvider(provider, env, prompt, fetchImpl) {
  const key = String(provider === 'nvidia' ? env.NVIDIA_API_KEY : provider === 'groq' ? env.GROQ_API_KEY : env.GEMINI_API_KEY || '').trim();
  if (!key) throw new Error(provider + ': المفتاح غير موجود');
  const system = 'أنت محرر رياضي عربي. تكتب مقالًا أصليًا من الوقائع المعطاة فقط، ولا تنسخ عبارات المصدر ولا تضف معلومات من الذاكرة. أخرج JSON صالحًا فقط.';
  if (provider === 'gemini') return callGemini(env, prompt, fetchImpl);
  const url = provider === 'nvidia' ? 'https://integrate.api.nvidia.com/v1/chat/completions' : 'https://api.groq.com/openai/v1/chat/completions';
  const model = provider === 'nvidia' ? String(env.NEWS_NVIDIA_MODEL || 'nvidia/nemotron-3-ultra-550b-a55b') : String(env.NEWS_GROQ_MODEL || 'openai/gpt-oss-20b');
  const body = { model, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }], temperature: 0.45, max_tokens: 2800, stream: false };
  if (provider === 'nvidia') body.chat_template_kwargs = { enable_thinking: false };
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 65000);
  try {
    const res = await fetchImpl(url, { method: 'POST', signal: ctl.signal, headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
    const text = await res.text();
    if (!res.ok) throw new Error(provider + ' HTTP ' + res.status + ': ' + cleanText(text).slice(0, 130));
    const data = JSON.parse(text), choice = data.choices && data.choices[0] || {}, message = choice.message || {};
    const content = typeof message.content === 'string' ? message.content : Array.isArray(message.content) ? message.content.map(x => x && x.text || '').join('\n') : '';
    if (!content.trim()) throw new Error(provider + ': رد فارغ');
    return content;
  } finally { clearTimeout(timer); }
}

async function callGemini(env, prompt, fetchImpl) {
  const key = String(env.GEMINI_API_KEY || '').trim();
  if (!key) throw new Error('gemini: المفتاح غير موجود');
  const models = String(env.NEWS_GEMINI_MODELS || 'gemini-3.8-flash,gemini-3.5-flash,gemini-flash-latest').split(/[,\s]+/).filter(Boolean);
  const errors = [];
  for (const model of models) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 65000);
    try {
      const res = await fetchImpl('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key), {
        method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: 'أنت محرر رياضي عربي. اكتب من الوقائع فقط، بلا نسخ وبلا إضافة من الذاكرة. أخرج JSON فقط.' }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.45, maxOutputTokens: 2800, responseMimeType: 'application/json' } })
      });
      const text = await res.text();
      if (!res.ok) { errors.push(model + ' HTTP ' + res.status); continue; }
      const data = JSON.parse(text), parts = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts || [];
      const content = parts.map(x => x.text || '').join('\n').trim();
      if (!content) { errors.push(model + ' رد فارغ'); continue; }
      return content;
    } catch (e) { errors.push(model + ': ' + cleanText(e.message).slice(0, 100)); }
    finally { clearTimeout(timer); }
  }
  throw new Error('gemini: ' + errors.join(' | '));
}

export async function writeOriginalArticle(env, item, sourceText, fetchImpl = fetch) {
  const prompt = 'اكتب مقالًا إخباريًا عربيًا كاملًا بصياغة أصلية، من 3 إلى 7 فقرات، وعادة بين 220 و450 كلمة حسب كفاية المادة. '
    + 'إذا كانت المادة قصيرة فالمقال 150 كلمة على الأقل دون حشو. اجعل العنوان دقيقًا وأقل من 100 حرف. لا تضف نتائج أو أرقامًا أو تصريحات أو خلفية غير موجودة في المادة. '
    + 'إذا كان الخبر احتمالًا أو رأيًا فوضح ذلك ولا تجعله رسميًا. لا تستخدم روابط ولا قوائم ولا Markdown إلا ## لعنوان فرعي اختياري. '
    + (item.women ? 'هذا الخبر عن كرة قدم السيدات؛ يجب أن يتضمن العنوان كلمة «السيدات» أو «الكرة النسائية» حتى لا يُفهم أنه عن فريق الرجال. ' : '')
    + 'أخرج JSON بالشكل {"title":"...","summary":"وصف من 120 حرفًا","body":"فقرة\\n\\nفقرة\\n\\nفقرة"}.\n\n'
    + 'الناشر: ' + item.sourceName + '\nعنوان المادة: ' + item.title + '\nالمادة للوقائع فقط:\n' + sourceText.slice(0, 12500);
  const order = String(env.NEWS_AI_ORDER || 'nvidia,groq,gemini').split(/[,\s]+/).filter(x => ['nvidia', 'groq', 'gemini'].includes(x));
  const maxCalls = num(env, 'NEWS_MAX_AI_CALLS_PER_CANDIDATE', 3, 1, 3), errors = [];
  for (const provider of order.slice(0, maxCalls)) {
    let correction = '';
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const attemptPrompt = prompt + correction;
        const raw = provider === 'gemini' ? await callGemini(env, attemptPrompt, fetchImpl) : await callProvider(provider, env, attemptPrompt, fetchImpl);
        const article = validateGeneratedArticle(parseJsonText(raw), item.title + '\n' + sourceText, item);
        return { ...article, provider };
      } catch (e) {
        const message = cleanText(e.message || e).slice(0, 180);
        errors.push(provider + (attempt === 2 ? ' (إعادة)' : '') + ': ' + message);
        /* الشبكة وBlogger لا يُعادان هنا. نعيد الكتابة مرة واحدة فقط إذا
           رفض الحارس JSON أو الصياغة أو الطول أو رقمًا غير موثق. */
        const retryable = /طول المقال|أرقام غير موجودة|صياغة قريبة|المقال يحتاج|عنوان المقال|خبر السيدات|JSON/i.test(message);
        if (attempt === 2 || !retryable) break;
        correction = '\n\nالمحاولة السابقة رُفضت لهذا السبب: ' + message
          + '. أعد إنشاء المقال من الوقائع الأصلية فقط، وصحح السبب حرفيًا. ممنوع نقل الرقم المرفوض أو أي رقم غير موجود في المادة.';
      }
    }
  }
  throw new Error(errors.join(' | ') || 'لا يوجد كاتب متاح');
}

function renderNewsFigure(image, title, sourceName) {
  return '<figure class="korova-news-image" style="margin:0 0 20px"><img src="' + escapeHtml(image) + '" alt="' + escapeHtml(title) + '" loading="lazy" referrerpolicy="no-referrer" style="display:block;width:100%;max-width:100%;height:auto;border-radius:12px"><figcaption style="margin-top:7px;font-size:12px;color:#777">صورة الخبر: ' + escapeHtml(sourceName) + '</figcaption></figure>';
}

export function renderArticleHtml(article, item, sourceUrl) {
  const blocks = String(article.body).split(/\n{2,}/).map(x => x.trim()).filter(Boolean).map(block => {
    if (/^##\s+/.test(block)) return '<h2>' + escapeHtml(block.replace(/^##\s+/, '')) + '</h2>';
    return '<p>' + escapeHtml(block.replace(/\n+/g, ' ')) + '</p>';
  }).join('\n');
  const marker = '<!-- ' + MARKER + ';SOURCE:' + encodeURIComponent(sourceUrl) + ' -->';
  const figure = item.image ? renderNewsFigure(item.image, article.title, item.sourceName) : '';
  const source = '<p style="margin-top:22px;font-size:12px;color:#777">مرجع الوقائع: <a href="' + escapeHtml(sourceUrl) + '" rel="nofollow noopener" target="_blank">' + escapeHtml(item.sourceName) + '</a></p>';
  return '<article dir="rtl" class="korova-direct-news">' + marker + '\n' + figure + '\n' + blocks + '\n' + source + '</article>';
}

async function bloggerAccessToken(env, fetchImpl) {
  const body = new URLSearchParams({ client_id: String(env.GOOGLE_CLIENT_ID || ''), client_secret: String(env.GOOGLE_CLIENT_SECRET || ''), refresh_token: String(env.GOOGLE_REFRESH_TOKEN || ''), grant_type: 'refresh_token' });
  if (!body.get('client_id') || !body.get('client_secret') || !body.get('refresh_token')) throw new Error('أسرار Blogger OAuth غير مكتملة في GitHub');
  const res = await fetchWithTimeout(fetchImpl, 'https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body }, 20000);
  const data = await res.json();
  if (!res.ok || !data.access_token) throw new Error('تعذر تجديد Blogger OAuth');
  return data.access_token;
}
async function publishBlogger(env, article, fetchImpl) {
  const token = await bloggerAccessToken(env, fetchImpl);
  const blogId = String(env.NEWS_BLOG_ID || '5853455550669758392');
  const res = await fetchWithTimeout(fetchImpl, 'https://www.googleapis.com/blogger/v3/blogs/' + encodeURIComponent(blogId) + '/posts?isDraft=false', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'blogger#post', title: article.title, content: article.html, labels: ['أخبار', 'كرة القدم'], searchDescription: article.summary })
  }, 25000);
  const text = await res.text();
  if (!res.ok) throw new Error('Blogger HTTP ' + res.status + ': ' + cleanText(text).slice(0, 150));
  const data = JSON.parse(text);
  if (!data.url) throw new Error('Blogger لم يرجع رابط المقال');
  return { id: data.id, url: data.url };
}
async function repairMissingImage(env, task, fetchImpl) {
  const source = NEWS_SOURCES.find(s => hostMatches(task.sourceUrl, s.hosts));
  if (!source) throw new Error('مصدر المقال القديم غير معروف');
  const page = await fetchText(fetchImpl, task.sourceUrl, 16000);
  if (!page.ok || !hostMatches(page.url, source.hosts)) throw new Error('تعذر فتح مصدر الصورة');
  let image = '';
  for (const candidate of extractArticleImages(page.text, page.url).slice(0, 3)) {
    if (await isValidNewsImage(fetchImpl, candidate)) { image = candidate; break; }
  }
  if (!image) throw new Error('ما لقيناش صورة صالحة للمقال الحالي');
  const figure = renderNewsFigure(image, task.title || 'صورة الخبر', source.name);
  let content = '';
  const markerAt = task.content.indexOf(MARKER), markerEnd = markerAt >= 0 ? task.content.indexOf('-->', markerAt) : -1;
  if (markerEnd >= 0) content = task.content.slice(0, markerEnd + 3) + '\n' + figure + task.content.slice(markerEnd + 3);
  else content = task.content.replace(/(<article\b[^>]*>)/i, '$1\n' + figure);
  if (!/<img\b/i.test(content)) throw new Error('تعذر إدخال الصورة في HTML');
  const token = await bloggerAccessToken(env, fetchImpl);
  const blogId = String(env.NEWS_BLOG_ID || '5853455550669758392');
  const res = await fetchWithTimeout(fetchImpl, 'https://www.googleapis.com/blogger/v3/blogs/' + encodeURIComponent(blogId) + '/posts/' + encodeURIComponent(task.postId), {
    method: 'PATCH', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ content })
  }, 25000);
  const text = await res.text();
  if (!res.ok) throw new Error('Blogger PATCH HTTP ' + res.status + ': ' + cleanText(text).slice(0, 140));
  const data = JSON.parse(text);
  return { id: data.id || task.postId, url: data.url || task.url, image };
}

async function pauseLegacy(env, fetchImpl) {
  const key = String(env.KH_NEWS_OP_KEY || '').trim();
  if (!key) return { attempted: false, reason: 'KH_NEWS_OP_KEY غير موجود في GitHub Secrets' };
  const base = String(env.NEWS_LEGACY_WORKER || 'https://yellow-river-8e14.hkym25608.workers.dev').replace(/\/$/, '');
  const res = await fetchWithTimeout(fetchImpl, base + '/?type=pause', { headers: { 'x-kh-news-op-key': key, Accept: 'application/json' } }, 15000);
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { /* A non-JSON response is not proof of a pause. */ }
  return { attempted: true, ok: res.ok && data.ok === true && data.paused === true, status: res.status };
}

export async function runDirectNews(env = process.env, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const live = String(env.NEWS_PUBLISH_LIVE || '0') === '1';
  let legacyPause = { attempted: false, reason: 'الوضع التجريبي أو مفتاح القديم غير موجود' };
  if (live && (String(env.KH_NEWS_OP_KEY || '').trim() || String(env.NEWS_REQUIRE_LEGACY_PAUSE || '0') === '1')) {
    legacyPause = await pauseLegacy(env, fetchImpl);
    if (!legacyPause.attempted) throw new Error('أوقف الناشر القديم أولًا أو أضف KH_NEWS_OP_KEY إلى GitHub Secrets؛ لن يبدأ النشر المزدوج');
    if (!legacyPause.ok) throw new Error('تعذر إيقاف الناشر القديم: HTTP ' + legacyPause.status + '؛ لم يُنشر الخبر الجديد');
  }
  const state = await readBloggerState(env, fetchImpl);
  let imageRepair = null;
  if (live && state.missingImages.length) {
    try {
      const fixed = await repairMissingImage(env, state.missingImages[0], fetchImpl);
      return { ok: true, repairedImage: true, published: false, title: state.missingImages[0].title, url: fixed.url, id: fixed.id, image: fixed.image, legacyPause };
    } catch (e) { imageRepair = { ok: false, error: cleanText(e.message || e).slice(0, 240) }; }
  }
  const minInterval = num(env, 'NEWS_MIN_INTERVAL_MIN', 25, 0, 180);
  if (state.lastPublishAt && Date.now() - state.lastPublishAt < minInterval * 60000)
    return { ok: true, skipped: 'recent-direct-news', lastPublishAt: new Date(state.lastPublishAt).toISOString(), legacyPause, imageRepair };
  const dailyCap = num(env, 'NEWS_DAILY_CAP', 36, 1, 48);
  if (state.todayCount >= dailyCap) return { ok: true, skipped: 'daily-cap', todayCount: state.todayCount, dailyCap, legacyPause, imageRepair };

  const { candidates, feeds } = await collectCandidates(env, fetchImpl);
  const fresh = candidates.filter(x => !state.sources.has(x.link) && !state.titles.has(normalizeTitle(x.title)));
  if (!fresh.length) return { ok: true, skipped: 'no-fresh-news', candidates: candidates.length, feeds, legacyPause, imageRepair };
  const maxCandidates = num(env, 'NEWS_MAX_CANDIDATES', 10, 1, 10), errors = [];
  let publishAttempted = false;
  for (const item of fresh.slice(0, maxCandidates)) {
    try {
      const page = await fetchText(fetchImpl, item.link, 16000);
      if (!page.ok || !hostMatches(page.url, NEWS_SOURCES.find(s => s.id === item.sourceId).hosts)) throw new Error('صفحة المصدر غير متاحة');
      const sourceText = extractArticleText(page.text);
      if (sourceText.length < 300) throw new Error('نص المصدر قصير: ' + sourceText.length);
      let image = '';
      for (const candidate of extractArticleImages(page.text, page.url).slice(0, 3)) {
        if (await isValidNewsImage(fetchImpl, candidate)) { image = candidate; break; }
      }
      if (!image && String(env.NEWS_REQUIRE_IMAGE || '1') === '1') throw new Error('ما لقيناش صورة خبر صالحة؛ لن يُنشر المقال بلا صورة');
      const finalItem = { ...item, link: cleanNewsUrl(page.url), image };
      if (state.sources.has(finalItem.link)) throw new Error('الخبر منشور من قبل');
      const article = await writeOriginalArticle(env, finalItem, sourceText, fetchImpl);
      article.html = renderArticleHtml(article, finalItem, finalItem.link);
      if (!live) {
        if (options.previewPath) await writeFile(options.previewPath, '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + escapeHtml(article.title) + '</title></head><body>' + article.html + '</body></html>');
        return { ok: true, preview: true, title: article.title, words: article.words, provider: article.provider, source: finalItem.sourceName, feeds };
      }
      publishAttempted = true;
      const posted = await publishBlogger(env, { ...article, html: article.html }, fetchImpl);
      return { ok: true, published: true, title: article.title, words: article.words, provider: article.provider, source: finalItem.sourceName, image: finalItem.image, url: posted.url, id: posted.id, legacyPause, imageRepair, feeds };
    } catch (e) {
      errors.push({ title: item.title.slice(0, 90), error: cleanText(e.message || e).slice(0, 300) });
      // Once a POST was attempted, never try a second article: the first post may exist despite a lost response.
      if (publishAttempted) break;
    }
  }
  return { ok: false, published: false, reason: publishAttempted ? 'تعذر تأكيد نشر Blogger؛ توقفت الدورة لمنع التكرار' : 'لا يوجد خبر جديد صالح في هذه الدورة', candidates: candidates.length, fresh: fresh.length, feeds, legacyPause, imageRepair, publishAttempted, errors: errors.slice(0, 8) };
}

async function main() {
  const preview = process.argv.includes('--preview') || process.argv.includes('--dry-run');
  const env = { ...process.env, NEWS_PUBLISH_LIVE: preview ? '0' : (process.env.NEWS_PUBLISH_LIVE || '1') };
  const result = await runDirectNews(env, { previewPath: preview ? 'direct-news-preview.html' : '' });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 2;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
