#!/usr/bin/env node
/**
 * KOROVA — seven clearly defined editorial content types.
 * Existing systems keep types 4/5/6. This module adds the missing dedicated
 * types 1/2/3/7, publishes at most one article per day, and never invents facts.
 */
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import {
  cleanText,
  wordCount,
  fetchJson,
  generateAiText,
  validateGeneratedText,
} from './history-articles.mjs';

export const CONTENT_TYPES = Object.freeze([
  { id: 'tactical_secrets', number: 1, label: 'أسرار التكتيك', owner: 'seven-types', source: 'Wikipedia + grounded analysis' },
  { id: 'historical_comparisons', number: 2, label: 'المقارنات التاريخية', owner: 'seven-types', source: 'Two matched Wikipedia sources' },
  { id: 'transfer_analysis', number: 3, label: 'كواليس الانتقالات', owner: 'seven-types', source: 'Fresh Guardian/BBC reporting' },
  { id: 'unforgettable_stories', number: 4, label: 'قصص لا تُنسى', owner: 'history-daily', source: 'Existing documented history stories' },
  { id: 'algerian_memory', number: 5, label: 'ذاكرة الكرة الجزائرية', owner: 'history-daily', source: 'Existing Algerian clubs, players and coaches' },
  { id: 'numbers_tell', number: 6, label: 'الأرقام تحكي', owner: 'beyond-football-auto', source: 'Existing Worker-only match analysis' },
  { id: 'future_talents', number: 7, label: 'مواهب المستقبل', owner: 'seven-types', source: 'Fresh Guardian/BBC reporting' },
]);
export const AUTOMATED_TYPE_IDS = Object.freeze(CONTENT_TYPES.filter(x => x.owner === 'seven-types').map(x => x.id));

const TACTICAL_TOPICS = [
  { id: 'high-press', title: 'أسرار التكتيك: لماذا أصبح الضغط العالي سلاحًا في كرة القدم؟', topic: 'الضغط العالي واستعادة الكرة', sources: [{ lang: 'en', title: 'Gegenpressing' }] },
  { id: 'total-football', title: 'أسرار التكتيك: كيف غيّرت الكرة الشاملة فكرة المراكز؟', topic: 'الكرة الشاملة والمراكز', sources: [{ lang: 'en', title: 'Total Football' }] },
  { id: 'tiki-taka', title: 'أسرار التكتيك: كيف تعمل التمريرات والحركة في تيكي تاكا؟', topic: 'تيكي تاكا والاستحواذ', sources: [{ lang: 'en', title: 'Tiki-taka' }] },
  { id: 'catenaccio', title: 'أسرار التكتيك: كيف بُنيت منظومة كاتيناتشو الدفاعية؟', topic: 'كاتيناتشو والتنظيم الدفاعي', sources: [{ lang: 'en', title: 'Catenaccio' }] },
];
const COMPARISON_TOPICS = [
  { id: 'zidane-iniesta', title: 'زيدان ضد إنييستا: مقارنة تاريخية في صناعة اللعب', topic: 'زيدان وإنييستا', sources: [{ lang: 'ar', title: 'زين الدين زيدان' }, { lang: 'ar', title: 'أندريس إنييستا' }] },
  { id: 'messi-ronaldo', title: 'ميسي ضد رونالدو: مقارنة تاريخية بالأرقام والإنجازات والأسلوب', topic: 'ميسي ورونالدو', sources: [{ lang: 'ar', title: 'ليونيل ميسي' }, { lang: 'ar', title: 'كريستيانو رونالدو' }] },
  { id: 'pele-maradona', title: 'بيليه ضد مارادونا: مقارنة تاريخية بين مسارين استثنائيين', topic: 'بيليه ومارادونا', sources: [{ lang: 'ar', title: 'بيليه' }, { lang: 'ar', title: 'دييغو مارادونا' }] },
  { id: 'guardiola-mourinho', title: 'غوارديولا ضد مورينيو: مقارنة تاريخية في المسيرة والأسلوب', topic: 'غوارديولا ومورينيو', sources: [{ lang: 'ar', title: 'بيب غوارديولا' }, { lang: 'ar', title: 'جوزيه مورينيو' }] },
];
const FEEDS = [
  'https://www.theguardian.com/football/rss',
  'https://feeds.bbci.co.uk/sport/football/rss.xml',
];
const TRANSFER_RX = /\b(?:transfer|signs?|signing|signed|joins?|joined|bid|offer|loan|clause|move|linked|interest|window|fee|agent|free agent)\b/i;
const TALENT_RX = /wonderkid|teenager|teenage|youngsters?|starlet|prospect|academy|under[- ]?21|u[- ]?21|breakthrough|young talents?/i;
const NEWS_EXCLUDE = {
  transfer_analysis: /streaming|broadcast|television|tv rights|legal action|manager|head coach|sacked|move (?:clear|top|up)|win at|victory|defeat|draw/i,
  future_talents: /under threat|manager|head coach|sacked|young boys|as a youngster|retired|legend|former/i,
};
const NEWS_RULES = {
  transfer_analysis: { regex: TRANSFER_RX, maxAgeMs: 72 * 3600000, minWords: 260, instruction: 'حلّل سبب الاهتمام باللاعب والقيمة الفنية المحتملة والملاءمة، لكن افصل بوضوح بين الواقعة المنقولة والتحليل الشرطي. لا تحوّل اهتمامًا أو تخمينًا إلى صفقة مؤكدة، ولا تضف رسمًا انتقاليًا أو عقدًا أو أجرًا غير موجود.' },
  future_talents: { regex: TALENT_RX, maxAgeMs: 7 * 86400000, minWords: 260, instruction: 'اشرح أسلوب الموهبة ونقاط القوة ومسارات التطور الممكنة بالاستناد إلى الوصف المصدر فقط. لا تتنبأ بنجومية مؤكدة، ولا تضف عمرًا أو ناديًا أو إحصائية أو إصابة غير موجودة في المصدر.' },
};

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const hash = value => createHash('sha256').update(String(value)).digest('hex').slice(0, 20);
const norm = value => cleanText(value).normalize('NFKD').replace(/\p{M}+/gu, '').replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// Keep the full title: entityKey() intentionally cuts at a colon and would
// wrongly make every article in the same series look like a duplicate.
const titleKey = value => norm(value).replace(/\s+/g, '');
const typeOf = id => CONTENT_TYPES.find(x => x.id === id);
const quotaError = error => /429|quota|rate\s*limit/i.test(String(error?.message || error));
function decodeXml(value) {
  return String(value ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (all, entity) => {
    const table = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    if (table[entity.toLowerCase()]) return table[entity.toLowerCase()];
    const hex = entity[1]?.toLowerCase() === 'x';
    const number = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    return Number.isFinite(number) ? String.fromCodePoint(number) : all;
  });
}
function tag(block, name) {
  const match = String(block).match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i'));
  return match ? decodeXml(match[1]).trim() : '';
}
export function parseRss(xml, feedUrl = '') {
  const items = String(xml || '').match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  return items.map(block => ({
    title: cleanText(tag(block, 'title')),
    url: tag(block, 'link') || tag(block, 'guid'),
    published: tag(block, 'pubDate') || tag(block, 'date'),
    description: cleanText(tag(block, 'description')),
    feedUrl,
  })).filter(x => x.title && x.url && Number.isFinite(Date.parse(x.published)));
}
export function selectNewsCandidate(entries, typeId, now = new Date(), usedKeys = new Set()) {
  const rule = NEWS_RULES[typeId];
  if (!rule) return null;
  const timestamp = now instanceof Date ? now.getTime() : new Date(now).getTime();
  return (entries || []).filter(item => {
    const age = timestamp - Date.parse(item.published);
    // The headline must itself establish the topic; a stray word in a summary
    // must not turn broadcasting, legal or manager news into a player analysis.
    if (age < 0 || age > rule.maxAgeMs || !rule.regex.test(item.title) || NEWS_EXCLUDE[typeId].test(item.title)) return false;
    if (!/^https:\/\/(?:www\.theguardian\.com|www\.bbc\.com|www\.bbc\.co\.uk)\//i.test(item.url)) return false;
    return !usedKeys.has(`${typeId}:${hash(item.url)}`);
  }).sort((a, b) => Date.parse(b.published) - Date.parse(a.published))[0] || null;
}
async function fetchText(url, fetchImpl = fetch) {
  const response = await fetchImpl(url, { headers: { 'User-Agent': 'Mozilla/5.0 KorovaContentTypes/1.0', Accept: 'text/html,application/rss+xml,application/xml,text/xml' }, signal: AbortSignal.timeout(30000) });
  const text = await response.text();
  if (!response.ok) { const error = new Error(`HTTP ${response.status}: ${new URL(url).hostname}`); error.status = response.status; throw error; }
  return text;
}
export function articleText(html) {
  const source = String(html || '').replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' ');
  const article = source.match(/<article\b[^>]*>[\s\S]*?<\/article>/i)?.[0] || source;
  const paragraphs = [...article.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(match => cleanText(decodeXml(match[1]))).filter(text => text.length >= 40 && !/cookie|newsletter|sign up|subscribe|advertisement|all rights reserved/i.test(text));
  return paragraphs.join('\n').slice(0, 30000);
}
async function wikiSource(reference, fetcher) {
  const lang = reference.lang === 'en' ? 'en' : 'ar';
  const api = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&utf8=1&redirects=1&prop=extracts&explaintext=1&titles=${encodeURIComponent(reference.title)}`;
  const data = await fetcher(api);
  const page = Object.values(data?.query?.pages || {})[0] || {};
  const title = String(page.title || '');
  const redirected = (data?.query?.redirects || []).some(x => norm(x.from) === norm(reference.title) && norm(x.to) === norm(title));
  if ((!title || norm(title) !== norm(reference.title)) && !redirected) throw new Error(`WIKI_TITLE_MISMATCH:${reference.title}`);
  const text = cleanText(page.extract).slice(0, 24000);
  if (wordCount(text) < 140) throw new Error(`WIKI_SOURCE_TOO_SHORT:${reference.title}`);
  return { title: reference.title, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`, text };
}
function groundedPrompt(type, article, sources, feedback = '') {
  const sourcePacket = sources.map((source, index) => `المصدر ${index + 1}: ${source.title}\n${source.text}`).join('\n\n');
  return {
    system: 'أنت كاتب ومحلل رياضي عربي مستقل. اكتب بالفصحى الواضحة، ولا تختلق واقعة أو اسمًا أو رقمًا أو اقتباسًا أو سببًا نفسيًا. التحليل يجب أن ينتج عن الوقائع المعطاة فقط، والنسخ الحرفي ممنوع.',
    user: `النوع: ${type.label}\nالعنوان المرجعي: ${article.title}\nالموضوع: ${article.topic}\n\nاكتب مقالًا عربيًا أصليًا بين 900 و1100 كلمة. استعمل ## و### وخمس فقرات على الأقل، مع مدخل قوي وأقسام مختلفة وخاتمة تحمل فكرة مفيدة. ${article.dynamicTitle ? 'ابدأ بسطر واحد فقط بصيغة TITLE: عنوان عربي واضح، ثم ابدأ المقال. يجب أن يكون العنوان خاصًا بالموضوع لا ترجمة حرفية ركيكة.' : 'لا تكتب العنوان الرئيسي.'} لا تضع روابط أو HTML أو تعليمات داخل النص. كل رقم يجب أن يكون موجودًا حرفيًا في المصدر. لا تستخدم معرفتك الخارجة لإكمال نقص، ولا تقدم القديم كأنه حدث اليوم.\n${NEWS_RULES[type.id]?.instruction || 'قدّم شرحًا تحليليًا واضحًا لا مجرد سرد أو إعادة صياغة سطحية.'}\n\nالوقائع المسموح بها فقط:\n${sourcePacket}${feedback ? `\n\nرُفضت المسودة السابقة: ${feedback}. صحح السبب واعد كتابة المقال كاملًا.` : ''}`,
  };
}
function renderArticle(article) {
  const blocks = [];
  for (const raw of String(article.text || '').replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const heading = line.match(/^(#{2,3})\s+(.+)$/);
    if (heading) blocks.push(`<h${heading[1].length}>${esc(heading[2])}</h${heading[1].length}>`);
    else blocks.push(`<p>${esc(line).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</p>`);
  }
  const links = article.sources.map((source, index) => `<li><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">المصدر ${index + 1}: ${esc(source.title)}</a></li>`).join('');
  return `<style>.kbf{direction:rtl;text-align:right;max-width:860px;margin:0 auto;padding:24px;background:#0b1118;color:#e5edf5;border-radius:18px;font-family:Tahoma,Arial,sans-serif;line-height:2}.kbf *{box-sizing:border-box}.kbf .kbf-tag{display:inline-block;color:#0b1118;background:#e7aa20;padding:5px 12px;border-radius:999px;font-weight:800;font-size:13px}.kbf h1{color:#fff;line-height:1.55;font-size:28px;margin:18px 0 10px}.kbf .kbf-lead{color:#b8c5d2;font-size:17px;border-right:3px solid #e7aa20;padding-right:14px}.kbf h2{color:#f2c458;font-size:23px;margin-top:30px}.kbf h3{color:#9fc5ef;font-size:19px}.kbf p{font-size:17px}.kbf .kbf-sources{margin-top:30px;padding-top:18px;border-top:1px solid #2b3642;color:#aebdca;font-size:14px}.kbf a{color:#8fc5ff;overflow-wrap:anywhere}@media(max-width:600px){.kbf{padding:17px}.kbf h1{font-size:23px}}</style><article class="kbf" dir="rtl"><span class="kbf-tag">${esc(article.label)}</span><h1>${esc(article.title)}</h1><p class="kbf-lead">${esc(article.description)}</p>${blocks.join('')}<footer class="kbf-sources"><strong>المصادر المستخدمة:</strong><ul>${links}</ul><div>كتابة وتحليل في حدود هذه المصادر؛ لا إضافة رقمية خارجها.</div></footer></article>`;
}
async function buildGrounded(typeId, seed, sources, options) {
  const type = typeOf(typeId);
  const article = {
    typeId, label: type.label, key: `${typeId}:${seed.id}`, title: seed.title, topic: seed.topic,
    dynamicTitle: Boolean(seed.dynamicTitle),
    description: String(seed.description || `${type.label}: ${seed.topic}، في مقال أصلي موثق بمصادر واضحة.`).slice(0, 150), sources,
  };
  const packet = sources.map(x => x.text).join('\n');
  const generate = options.generateText || (prompt => generateAiText({ ...prompt, env: options.env || process.env }));
  let feedback = '', reason = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const raw = await generate({ ...groundedPrompt(type, article, sources, feedback), typeId, attempt });
    let text = String(raw || '').replace(/^\s*```(?:markdown|text)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
    let title = article.title;
    if (article.dynamicTitle) {
      const match = text.match(/^TITLE:\s*(.+)$/m);
      title = match?.[1]?.trim() || '';
      text = text.replace(/^TITLE:\s*.+(?:\r?\n|$)/m, '').trim();
      if (!match || title.length < 15 || title.length > 110 || !/[\u0600-\u06ff]/.test(title) || /[0-9<>{}\[\]\\/]/.test(title)) {
        reason = 'العنوان العربي المولد غير صالح'; feedback = reason; continue;
      }
    }
    const check = validateGeneratedText(text, packet, packet);
    if (check.ok) {
      const output = { ...article, title, text };
      return { ...output, words: check.words, html: renderArticle(output) };
    }
    reason = check.reason; feedback = reason;
  }
  throw new Error(`WRITER_REJECTED:${reason}`);
}
async function buildCurated(typeId, options, usedKeys, usedTitles) {
  const topics = typeId === 'tactical_secrets' ? TACTICAL_TOPICS : COMPARISON_TOPICS;
  const errors = [];
  for (const topic of topics) {
    const key = `${typeId}:${topic.id}`;
    if (usedKeys.has(key) || usedTitles.has(titleKey(topic.title))) continue;
    try {
      const sources = [];
      for (const reference of topic.sources) sources.push(await wikiSource(reference, options.fetchJson || fetchJson));
      return await buildGrounded(typeId, topic, sources, options);
    } catch (error) {
      if (quotaError(error)) throw error;
      errors.push(`${topic.id}: ${String(error.message || error).slice(0, 140)}`);
    }
  }
  throw new Error(`NO_ELIGIBLE_CONTENT:${errors.join(' | ') || 'all topics used'}`);
}
async function buildNews(typeId, options, usedKeys, usedTitles) {
  const fetcher = options.fetchText || fetchText;
  const errors = [];
  const entries = [];
  for (const feed of FEEDS) {
    try { entries.push(...parseRss(await fetcher(feed, options.fetchImpl), feed)); }
    catch (error) { errors.push(`${new URL(feed).hostname}: ${String(error.message || error).slice(0, 100)}`); }
  }
  const candidates = [];
  const remaining = new Set(entries);
  while (remaining.size) {
    const candidate = selectNewsCandidate([...remaining], typeId, options.now || new Date(), usedKeys);
    if (!candidate) break;
    remaining.delete(candidate);
    candidates.push(candidate);
    if (candidates.length >= 4) break;
  }
  for (const candidate of candidates) {
    const key = `${typeId}:${hash(candidate.url)}`;
    const prefix = typeId === 'transfer_analysis' ? 'كواليس الانتقالات' : 'مواهب المستقبل';
    const title = `${prefix}: ${candidate.title}`.slice(0, 110);
    if (usedTitles.has(titleKey(title))) continue;
    try {
      const html = await fetcher(candidate.url, options.fetchImpl);
      const text = articleText(html);
      if (wordCount(text) < NEWS_RULES[typeId].minWords) throw new Error('SOURCE_TOO_SHORT');
      const source = { title: candidate.title, url: candidate.url, text };
      const article = await buildGrounded(typeId, { id: hash(candidate.url), title, topic: candidate.title, dynamicTitle: true, description: `${prefix} بقراءة تحليلية مبنية على تقرير حديث مع رابط المصدر.` }, [source], options);
      if (usedTitles.has(titleKey(article.title))) throw new Error('GENERATED_TITLE_ALREADY_USED');
      return article;
    } catch (error) {
      if (quotaError(error)) throw error;
      errors.push(`${candidate.title.slice(0, 55)}: ${String(error.message || error).slice(0, 100)}`);
    }
  }
  throw new Error(`NO_ELIGIBLE_CONTENT:${errors.join(' | ') || 'no fresh matching report'}`);
}
export async function buildTypeArticle(typeId, options = {}, usedKeys = new Set(), usedTitles = new Set()) {
  if (!AUTOMATED_TYPE_IDS.includes(typeId)) throw new Error(`TYPE_NOT_HANDLED_HERE:${typeId}`);
  if (typeId === 'tactical_secrets' || typeId === 'historical_comparisons') return buildCurated(typeId, options, usedKeys, usedTitles);
  return buildNews(typeId, options, usedKeys, usedTitles);
}
export function contentKeys(posts) {
  const keys = new Set();
  for (const post of posts || []) for (const match of String(post.content || '').matchAll(/KOROVA_CONTENT_KEY:([a-z_]+:[A-Za-z0-9_-]+);/g)) keys.add(match[1]);
  return keys;
}
function dayKey(value) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value));
  const get = type => parts.find(x => x.type === type)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}
function requiredGoogle(env) {
  const missing = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN'].filter(x => !String(env[x] || '').trim());
  if (missing.length) throw new Error(`GOOGLE_OAUTH_ENV_MISSING:${missing.join(',')}`);
}
async function makeBlogger(env, fetcher) {
  requiredGoogle(env);
  const token = await fetcher('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: env.GOOGLE_REFRESH_TOKEN, grant_type: 'refresh_token' }).toString() });
  if (!token.access_token) throw new Error('GOOGLE_TOKEN_MISSING');
  const blogId = String(env.CONTENT_BLOG_ID || env.HISTORY_BLOG_ID || env.KH_NEWS_BLOG_ID || env.BLOG_ID || '5853455550669758392');
  const base = `https://www.googleapis.com/blogger/v3/blogs/${encodeURIComponent(blogId)}/posts`;
  const headers = { Authorization: `Bearer ${token.access_token}` };
  return {
    async listPosts() {
      const posts = [];
      for (const status of ['LIVE', 'DRAFT']) {
        let pageToken = '';
        for (let page = 0; page < 2; page++) {
          const query = new URLSearchParams({ status, maxResults: '100', fetchBodies: 'true' });
          if (pageToken) query.set('pageToken', pageToken);
          const data = await fetcher(`${base}?${query}`, { headers });
          posts.push(...(data.items || []));
          pageToken = data.nextPageToken || '';
          if (!pageToken) break;
        }
      }
      return posts;
    },
    async publish(article) {
      const content = `<!-- KOROVA_CONTENT_TYPE:${article.typeId};KOROVA_CONTENT_KEY:${article.key}; -->\n${article.html}`;
      const data = await fetcher(`${base}?isDraft=false`, { method: 'POST', retries: 0, headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'blogger#post', title: article.title, content, labels: [...new Set([article.label, 'مقالات', 'KOROVA أصلي', 'كرة القدم'])].slice(0, 8) }) });
      if (!data.id || !data.url) throw new Error('BLOGGER_CONFIRMATION_MISSING');
      return data;
    },
  };
}
async function writeSummary(path, result) {
  if (!path) return;
  const lines = ['\n## KOROVA – الأنواع السبعة\n'];
  if (result.reason === 'published') lines.push(`- **النوع:** ${result.label}`, `- **العنوان:** ${result.title}`, `- **[فتح التدوينة](${result.url})**`, `- **وصف SEO للنسخ اليدوي:** ${result.description}`);
  else if (result.reason === 'preview') lines.push(`معاينة بلا نشر: **${result.label} — ${result.title}**`);
  else lines.push('توقف دون نشر: لا يوجد موضوع صالح جديد أو بلغ الحد اليومي.');
  const { appendFile } = await import('node:fs/promises');
  await appendFile(path, lines.join('\n') + '\n');
}
export async function runSevenTypes(options = {}) {
  const env = options.env || process.env;
  const now = options.now instanceof Date ? options.now : new Date();
  const publish = options.publish === true;
  // Preview needs no Blogger credentials and never writes to the blog.
  const blogger = options.blogger || (publish ? await makeBlogger(env, options.fetchJson || fetchJson) : null);
  const posts = options.posts || (blogger ? await blogger.listPosts() : []);
  const keys = contentKeys(posts);
  const titles = new Set(posts.map(x => titleKey(x.title || '')).filter(Boolean));
  const today = dayKey(now);
  const todayCount = posts.filter(x => x.published && dayKey(x.published) === today && /KOROVA_CONTENT_TYPE:/.test(String(x.content || ''))).length;
  if (todayCount >= 1) {
    const result = { ok: true, published: 0, reason: 'daily_limit', todayCount };
    await writeSummary(options.summaryPath, result); return result;
  }
  const requested = String(options.typeId || env.CONTENT_TYPE || 'auto').trim();
  if (requested !== 'auto' && !AUTOMATED_TYPE_IDS.includes(requested)) throw new Error('INVALID_CONTENT_TYPE');
  const latestType = posts.filter(x => x.published).sort((a, b) => Date.parse(b.published) - Date.parse(a.published)).map(x => String(x.content || '').match(/KOROVA_CONTENT_TYPE:([a-z_]+);/)?.[1]).find(id => AUTOMATED_TYPE_IDS.includes(id));
  const start = requested === 'auto' ? Math.max(0, AUTOMATED_TYPE_IDS.indexOf(latestType) + 1) : 0;
  const order = requested === 'auto' ? AUTOMATED_TYPE_IDS.map((_, i) => AUTOMATED_TYPE_IDS[(start + i) % AUTOMATED_TYPE_IDS.length]) : [requested];
  const errors = [];
  for (const typeId of order) {
    let article;
    try {
      const build = options.buildArticleImpl || buildTypeArticle;
      article = await build(typeId, { ...options, env, now }, keys, titles);
      if (!article?.html || !article.title || !article.text || article.typeId !== typeId) throw new Error('INVALID_BUILT_ARTICLE');
    } catch (error) {
      if (quotaError(error)) throw error;
      errors.push(`${typeId}: ${String(error.message || error).slice(0, 180)}`);
      continue;
    }
    // Publishing/IO failures are fatal, not an invitation to try another topic.
    // In particular, an ambiguous Blogger response must never trigger a second POST.
    if (publish) {
      const posted = await blogger.publish(article);
      const result = { ok: true, published: 1, reason: 'published', typeId, label: article.label, title: posted.title || article.title, url: posted.url, description: article.description, words: article.words };
      await writeSummary(options.summaryPath, result); return result;
    }
    const file = options.previewFile || 'seven-types-preview.html';
    await (options.writeFileImpl || writeFile)(file, `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>${esc(article.title)}</title><body style="margin:0;background:#070b10">${article.html}</body></html>`, 'utf8');
    const result = { ok: true, published: 0, reason: 'preview', typeId, label: article.label, title: article.title, file, words: article.words };
    await writeSummary(options.summaryPath, result); return result;
  }
  const result = { ok: true, published: 0, reason: 'no_eligible_content', errors };
  await writeSummary(options.summaryPath, result); return result;
}
async function main() {
  const args = process.argv.slice(2);
  const typeIndex = args.indexOf('--type');
  const result = await runSevenTypes({ publish: args.includes('--publish'), typeId: typeIndex >= 0 ? args[typeIndex + 1] : 'auto', summaryPath: process.env.GITHUB_STEP_SUMMARY });
  console.log(JSON.stringify(result, null, 2));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => { console.error(JSON.stringify({ ok: false, error: String(error.message || error) }, null, 2)); process.exitCode = 1; });
