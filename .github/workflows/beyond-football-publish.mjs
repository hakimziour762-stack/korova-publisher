import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateBeyondFootballArticle } from './beyond-football-guard.mjs';

const DEFAULT_BLOG_ID = '5853455550669758392';
const SERIES_LABEL = 'ما وراء كرة القدم';

function cleanText(value) {
  return String(value ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}
function requiredEnv(env) {
  const missing = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN'].filter(name => !String(env[name] || '').trim());
  if (missing.length) {
    const error = new Error('إعدادات Google OAuth غير مكتملة في GitHub: ' + missing.join(', '));
    error.code = 'GOOGLE_OAUTH_ENV_MISSING';
    throw error;
  }
}
async function responseJson(response, context) {
  const text = await response.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = {}; }
  if (!response.ok) {
    const message = cleanText(data?.error?.message || text).slice(0, 260);
    const error = new Error(`${context} HTTP ${response.status}${message ? ': ' + message : ''}`);
    error.code = context === 'Blogger publish' ? 'BLOGGER_PUBLISH_FAILED' : 'GOOGLE_API_FAILED';
    throw error;
  }
  return data;
}
async function api(fetchImpl, url, options, context) {
  const method = String(options?.method || 'GET').toUpperCase();
  const maxAttempts = method === 'GET' ? 3 : 1; // Never retry POST/PUT blindly to avoid duplicates.
  for (let attempt = 0; ; attempt += 1) {
    let response;
    try {
      response = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(options?.timeoutMs || 25000) });
    } catch (error) {
      if (attempt >= maxAttempts - 1) throw error;
      await new Promise(resolve => setTimeout(resolve, 1000 * 2 ** attempt));
      continue;
    }
    if (method === 'GET' && (response.status === 429 || response.status >= 500) && attempt < maxAttempts - 1) {
      try { await response.body?.cancel(); } catch {}
      await new Promise(resolve => setTimeout(resolve, 1000 * 2 ** attempt));
      continue;
    }
    return responseJson(response, context);
  }
}
async function accessToken(env, fetchImpl) {
  requiredEnv(env);
  const body = new URLSearchParams({
    client_id: String(env.GOOGLE_CLIENT_ID),
    client_secret: String(env.GOOGLE_CLIENT_SECRET),
    refresh_token: String(env.GOOGLE_REFRESH_TOKEN),
    grant_type: 'refresh_token'
  });
  const data = await api(fetchImpl, 'https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, timeoutMs: 20000
  }, 'Google OAuth');
  if (!data.access_token) {
    const error = new Error('Google OAuth لم يرجع access token.');
    error.code = 'GOOGLE_TOKEN_MISSING';
    throw error;
  }
  return data.access_token;
}
function postMarker(matchId) {
  return `<!-- KOROVA_BEYOND_MATCH_ID:${matchId}; -->`;
}
function hasMatchMarker(content, matchId) {
  const html = String(content || '');
  const escapedId = String(matchId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return html.includes(`KOROVA_BEYOND_MATCH_ID:${matchId};`) || new RegExp(`matchId:\\s*${escapedId}(?:\\D|$)`).test(html);
}
export async function listBeyondFootballPosts({ env = process.env, fetchImpl = fetch, label = SERIES_LABEL } = {}) {
  const token = await accessToken(env, fetchImpl);
  const blogId = String(env.BEYOND_FOOTBALL_BLOG_ID || env.BLOG_ID || DEFAULT_BLOG_ID).trim();
  const base = `https://www.googleapis.com/blogger/v3/blogs/${encodeURIComponent(blogId)}/posts`;
  const auth = { Authorization: `Bearer ${token}` };
  const posts = [];
  let pageToken = '';
  for (let page = 0; page < 5; page += 1) {
    const query = new URLSearchParams({ labels: label, maxResults: '100', fetchBodies: 'true' });
    if (pageToken) query.set('pageToken', pageToken);
    const data = await api(fetchImpl, `${base}?${query}`, { headers: auth, timeoutMs: 25000 }, 'Blogger series state');
    posts.push(...(data.items || []));
    pageToken = data.nextPageToken || '';
    if (!pageToken) break;
  }
  return { posts, blogId };
}

async function findExisting({ base, auth, matchId, fetchImpl }) {
  let pageToken = '';
  for (let page = 0; page < 5; page += 1) {
    const query = new URLSearchParams({ labels: SERIES_LABEL, maxResults: '100', fetchBodies: 'true' });
    if (pageToken) query.set('pageToken', pageToken);
    const data = await api(fetchImpl, `${base}?${query}`, { headers: auth, timeoutMs: 25000 }, 'Blogger duplicate check');
    const found = (data.items || []).find(post => hasMatchMarker(post.content, matchId));
    if (found) return found;
    pageToken = data.nextPageToken || '';
    if (!pageToken) break;
  }
  return null;
}

export async function publishBeyondFootball({ prefix, env = process.env, fetchImpl = fetch, summaryPath = process.env.GITHUB_STEP_SUMMARY }) {
  if (!prefix) throw new Error('DRAFT_PREFIX_REQUIRED');
  const [input, fragment] = await Promise.all([
    fs.readFile(`${prefix}-input.json`, 'utf8').then(JSON.parse),
    fs.readFile(`${prefix}-blogger.html`, 'utf8')
  ]);
  const guard = validateBeyondFootballArticle(input);
  if (!guard.ok) {
    const error = new Error('الحارس منع النشر: ' + guard.errors.map(item => item.code).join(', '));
    error.code = 'EDITORIAL_GUARD_FAILED';
    throw error;
  }
  const matchId = String(input?.match?.matchId || '').trim();
  if (!matchId || input?.editorial?.publication && !['manual-review-only', 'direct-live'].includes(input.editorial.publication)) {
    const error = new Error('ملف المقال لا يحتوي matchId صالحًا للنشر.');
    error.code = 'PUBLISH_INPUT_INVALID';
    throw error;
  }
  if (!String(input.title || '').trim() || !fragment.includes('class="kbf"')) {
    const error = new Error('العنوان أو HTML النهائي غير صالح للنشر.');
    error.code = 'PUBLISH_INPUT_INVALID';
    throw error;
  }

  const token = await accessToken(env, fetchImpl);
  const blogId = String(env.BEYOND_FOOTBALL_BLOG_ID || env.BLOG_ID || DEFAULT_BLOG_ID).trim();
  const base = `https://www.googleapis.com/blogger/v3/blogs/${encodeURIComponent(blogId)}/posts`;
  const auth = { Authorization: `Bearer ${token}` };
  const existing = await findExisting({ base, auth, matchId, fetchImpl });
  const seoDescription = cleanText(input.seo?.description || input.question || '').slice(0, 150);
  if (existing) {
    const url = existing.url || `https://www.blogger.com/blog/post/edit/${encodeURIComponent(blogId)}/${encodeURIComponent(existing.id)}`;
    const result = { ok: true, published: false, alreadyPublished: true, matchId, id: existing.id, url, title: existing.title || input.title, seoDescription };
    await writeSummary(summaryPath, result);
    return result;
  }

  const labels = [...new Set([SERIES_LABEL, ...(input.seo?.labels || [])].map(label => String(label).trim()).filter(label => label && (label === SERIES_LABEL || !/^(?:تحليل مباريات|تحليل[- ]تكتيكي|تقرير[- ]مباراة|أسرار[- ]التكتيك|ما وراء كرة القدم|الأرقام تحكي)$/.test(label))))].slice(0, 8);
  const angle = input.editorial?.angle;
  const angleMarker = /^(?:bench|efficiency|wasted|territory|low_quality)$/.test(angle || '')
    ? `<!-- KOROVA_BEYOND_ANGLE:${angle}; -->\n` : '';
  const content = `${postMarker(matchId)}\n${angleMarker}${fragment}`;
  const data = await api(fetchImpl, `${base}?isDraft=false`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'blogger#post', title: input.title, content, labels }),
    timeoutMs: 30000
  }, 'Blogger publish');
  if (!data.id || !data.url) {
    const error = new Error('Blogger لم يؤكد النشر برابط ومعرف للتدوينة.');
    error.code = 'BLOGGER_CONFIRMATION_MISSING';
    throw error;
  }
  const result = { ok: true, published: true, alreadyPublished: false, matchId, id: data.id, url: data.url, title: data.title || input.title, seoDescription };
  await fs.writeFile(`${prefix}-published.json`, JSON.stringify(result, null, 2));
  await writeSummary(summaryPath, result);
  return result;
}

async function writeSummary(summaryPath, result) {
  const line = result.alreadyPublished
    ? `هذه المباراة منشورة مسبقًا؛ لم يتم إنشاء تدوينة مكررة.`
    : `تم نشر تدوينة ما وراء كرة القدم مباشرة على Blogger.`;
  const markdown = `\n## KOROVA – ما وراء كرة القدم\n\n${line}\n\n- **العنوان:** ${result.title}\n- **matchId:** \`${result.matchId}\`\n- **Blogger post ID:** \`${result.id}\`\n- **[فتح التدوينة](${result.url})**${result.seoDescription ? `\n- **وصف SEO للنسخ اليدوي:** ${result.seoDescription}` : ''}\n`;
  if (summaryPath) await fs.appendFile(summaryPath, markdown);
  console.log(JSON.stringify(result, null, 2));
  console.log(`PUBLISHED_URL=${result.url}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const prefix = process.argv[2];
  publishBeyondFootball({ prefix }).catch(error => {
    console.error(JSON.stringify({ ok: false, code: error.code || 'PUBLISH_FAILED', message: error.message }, null, 2));
    process.exitCode = 1;
  });
}
