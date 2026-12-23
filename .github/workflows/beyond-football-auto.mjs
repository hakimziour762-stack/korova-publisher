import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { analyzeMatch, renderMatchArticle } from './beyond-football-render.mjs';
import { listBeyondFootballPosts, publishBeyondFootball } from './beyond-football-publish.mjs';
import { beyondFootballConfig } from './beyond-football-guard.mjs';
import { createFotmobSource } from './korova-fotmob.mjs';

const WORKER = 'https://korovasa.hakimziour762.workers.dev/';
const STRONG_ANGLES = new Set(['bench', 'efficiency', 'wasted', 'territory', 'low_quality']);
const ANGLE_COOLDOWN_MS = 72 * 3600_000;
// Recognize previous issues too: older posts predate the structured angle marker.
function recentAngles(posts, now) {
  const angles = new Set();
  for (const post of posts) {
    const age = now - Date.parse(post?.published || '');
    if (!Number.isFinite(age) || age < 0 || age >= ANGLE_COOLDOWN_MS ||
        (post.status && String(post.status).toUpperCase() !== 'LIVE')) continue;
    const title = String(post.title || '').replace(/\s+/g, ' ');
    const marker = String(post.content || '').match(/<!-- KOROVA_BEYOND_ANGLE:([a-z_]+); -->/)?.[1];
    const legacy = /كيف صنع.*بديل.*الفارق/.test(title) ? 'bench'
      : /لماذا انتهت/.test(title) && /xG/i.test(title) ? 'wasted'
      : /رغم تفوق.*الأهداف المتوقعة/.test(title) ? 'efficiency'
      : /من دون أفضلية الاستحواذ/.test(title) ? 'territory'
      : /وصفر فرص محققة/.test(title) ? 'low_quality' : '';
    if (STRONG_ANGLES.has(marker || legacy)) angles.add(marker || legacy);
  }
  return angles;
}
const ANGLE_WEIGHT = { bench: 28, efficiency: 27, wasted: 24, territory: 20, low_quality: 15 };

function idOf(match) { return String(match?.id || match?.event_key || '').trim(); }
function finished(match) { return match?.status === 'finished' || match?.status_ar === 'انتهت' || /^\s*(?:ft|full time|finished)(?:\s+awarded)?\s*$/i.test(String(match?.status_text || '')); }
function removedFromSchedule(match) {
  const english = `${match?.status || ''} ${match?.status_text || ''}`;
  return /\b(?:canceled|cancelled|postponed|abandoned)\b/i.test(english) || /ملغا[ةه]|ملغ[اى]|مؤجل[ةه]?|تأجلت/.test(String(match?.status_ar || ''));
}
function livePublicationOn(post, day) {
  if (post?.status && String(post.status).toUpperCase() !== 'LIVE') return false;
  const value = post?.published;
  return Boolean(value && Number.isFinite(Date.parse(value)) && dayKey(value) === day);
}
export function dayKey(value) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value));
  const get = type => parts.find(part => part.type === type)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}
function shiftDay(key, days) {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
function matchTime(match) {
  const raw = String(match.time || '');
  let value = '';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw)) value = raw;
  else if (/^\d{2}:\d{2}/.test(raw) && match.date) value = `${match.date}T${raw.slice(0, 5)}`;
  else if (match.date) value = `${match.date}T12:00`;
  if (!value) return null;
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(value)) value += /T\d{2}:\d{2}$/.test(value) ? ':00Z' : 'Z';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}
export function publishedMatchIds(posts) {
  const ids = new Set();
  for (const post of posts || []) {
    const content = String(post.content || '');
    for (const match of content.matchAll(/KOROVA_BEYOND_MATCH_ID:(\d+);/g)) ids.add(match[1]);
    for (const match of content.matchAll(/matchId:\s*(\d+)(?:\D|$)/g)) ids.add(match[1]);
  }
  return ids;
}
function teamKey(value) {
  return String(value || '').normalize('NFKD').toLowerCase()
    .replace(/\p{M}/gu, '').replace(/ـ/g, '').replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^منتخب /, '');
}
const priorityConfig = beyondFootballConfig.matchPriority;
const statureByTeam = new Map(priorityConfig.statureTiers.flatMap(tier =>
  tier.teams.map(name => [teamKey(name), tier.weight])));
const flagsByAlias = new Map(priorityConfig.algeria.map(name => [teamKey(name), { id: 'algeria', priority: 2, stature: 4 }]));
for (const group of [...priorityConfig.regionalNationalTeams, ...priorityConfig.worldNationalTeams, ...priorityConfig.clubs]) {
  const id = teamKey(group[0]);
  for (const name of group) flagsByAlias.set(teamKey(name), { id, priority: 1, stature: statureByTeam.get(id) || 1 });
}
export function matchEditorialRank(match) {
  const home = flagsByAlias.get(teamKey(match?.home));
  const away = flagsByAlias.get(teamKey(match?.away));
  return {
    priority: Math.max(home?.priority || 0, away?.priority || 0),
    spotlight: Boolean(home && away && home.id !== away.id),
    largerTeam: Math.max(home?.stature || 0, away?.stature || 0),
    otherTeam: Math.min(home?.stature || 0, away?.stature || 0)
  };
}
export function matchPriority(match) { return matchEditorialRank(match).priority; }
function compareCandidates(a, b) {
  return b.day.localeCompare(a.day) || b.priority - a.priority || Number(b.spotlight) - Number(a.spotlight) ||
    b.largerTeam - a.largerTeam || b.otherTeam - a.otherTeam || b.time - a.time ||
    (b.score || 0) - (a.score || 0) || a.id.localeCompare(b.id, 'en', { numeric: true });
}
const sleepMs = ms => new Promise(resolve => setTimeout(resolve, ms));
async function fetchJson(fetchImpl, url, maxAttempts = 3) {
  for (let attempt = 0; ; attempt += 1) {
    let response;
    try {
      response = await fetchImpl(url, { cache: 'no-store', signal: AbortSignal.timeout(25000) });
    } catch (error) {
      if (attempt >= maxAttempts - 1) throw error;
      await sleepMs(1000 * 2 ** attempt);
      continue;
    }
    const text = await response.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = {}; }
    if (response.ok) return data;
    if ((response.status === 429 || response.status >= 500) && attempt < maxAttempts - 1) {
      const retryAfter = Number(response.headers?.get?.('retry-after'));
      const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 10000) : 1000 * 2 ** attempt;
      await sleepMs(wait);
      continue;
    }
    throw new Error(`WORKER_HTTP_${response.status}: ${String(data.error || text).slice(0, 180)}`);
  }
}
function numberSetting(value, fallback, max) {
  const raw = String(value ?? '').trim();
  const number = raw ? Number(raw) : fallback;
  if (!Number.isFinite(number)) return fallback;
  return Math.max(0, Math.min(max, Math.floor(number)));
}
// Shows in the run summary why matches were skipped, so a silent source failure is visible.
function rejectionCounts(rejected) {
  const counts = new Map();
  for (const item of rejected || []) {
    const key = item.stats ? `${item.reason} (${item.stats})` : item.reason;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts].map(([key, count]) => `${key} ×${count}`).join('، ');
}
async function writeSummary(summaryPath, result) {
  const lines = ['\n## KOROVA – الاختيار التلقائي\n'];
  if (result.reason === 'daily_limit') lines.push(`توقف دون نشر: بلوغ الحد اليومي (${result.todayCount}/${result.dailyLimit}).`);
  else if (result.reason === 'no_eligible_match') lines.push(`توقف دون نشر: لا توجد مباراة حديثة بزاوية قوية وبيانات كاملة. فُحصت ${result.attempted || 0} مباراة.`);
  else if (result.reason === 'stats_source_unavailable') lines.push('**تعذّر جلب الإحصائيات من FotMob** (محجوب أو متوقف أو تغيّرت صفحته). لم يحدث نشر.');
  else {
    lines.push(`- **المباراة:** ${result.home} × ${result.away}`, `- **matchId:** \`${result.matchId}\``, `- **زاوية التحليل:** \`${result.angle}\``, `- **[فتح التدوينة](${result.url})**`);
    if (result.seoDescription) lines.push(`- **وصف SEO للنسخ اليدوي:** ${result.seoDescription}`);
    if (result.statsProvider === 'fotmob') lines.push('- **الإحصائيات:** من صفحة المباراة في FotMob.');
  }
  if (!result.url && result.rejected?.length) lines.push(`- أسباب التخطي: ${rejectionCounts(result.rejected)}`);
  const repeats = (result.rejected || []).filter(item => item.reason === 'RECENT_EDITORIAL_ANGLE');
  if (repeats.length) lines.push(`- استبعاد زوايا مكررة خلال 72 ساعة: ${repeats.map(item => `${item.id} (${item.angle})`).join('، ')}.`);
  if (result.ordinaryFallback) {
    const policy = result.ordinaryFallback;
    lines.push(`- **المباريات العادية:** ${policy.allowed ? 'مسموح بها اليوم' : 'غير مسموح بها اليوم'} — منشورات السلسلة أمس: ${policy.yesterdayPosts}، مباريات الأولوية اليوم: ${policy.priorityMatchesToday}.`);
  }
  if (summaryPath) await fs.appendFile(summaryPath, lines.join('\n') + '\n');
  console.log(JSON.stringify(result, null, 2));
}

export async function runBeyondFootballAuto(options = {}) {
  const env = options.env || process.env;
  const fetchImpl = options.fetchImpl || fetch;
  const now = options.now instanceof Date ? options.now : new Date();
  const listPosts = options.listPostsImpl || listBeyondFootballPosts;
  const render = options.renderImpl || renderMatchArticle;
  const publish = options.publishImpl || publishBeyondFootball;
  const completeStats = options.statsImpl || createFotmobSource({ fetchImpl });
  // An explicit null disables summaries in tests; only undefined falls back to GitHub.
  const summaryPath = options.summaryPath === undefined ? process.env.GITHUB_STEP_SUMMARY : options.summaryPath;
  const dailyLimit = numberSetting(env.BEYOND_FOOTBALL_DAILY_LIMIT, 5, 10);
  const maxCandidates = Math.max(1, numberSetting(env.BEYOND_FOOTBALL_MAX_CANDIDATES, 8, 15));
  const state = await listPosts({ env, fetchImpl });
  const posts = state.posts || [];
  const publishedIds = publishedMatchIds(posts);
  // الأرقام تحكي uses the same analysis: a match it covered is not analysed a second time.
  const listNumbers = options.listNumbersPostsImpl || (options.listPostsImpl ? null : args => listBeyondFootballPosts({ ...args, label: 'الأرقام تحكي' }));
  const coveredByNumbers = publishedMatchIds(listNumbers ? (await listNumbers({ env, fetchImpl })).posts : []);
  const blockedAngles = recentAngles(posts, now);
  const today = dayKey(now);
  const todayCount = posts.filter(post => post.published && dayKey(post.published) === today && publishedMatchIds([post]).size).length;
  if (todayCount >= dailyLimit) {
    const result = { ok: true, published: 0, reason: 'daily_limit', todayCount, dailyLimit };
    await writeSummary(summaryPath, result);
    return result;
  }

  const yesterday = shiftDay(today, -1);
  const dates = [today, yesterday];
  const lists = await Promise.all(dates.map(async date => {
    const listing = await fetchJson(fetchImpl, `${WORKER}?type=matches&date=${date}`);
    if (listing.success === false || !Array.isArray(listing.matches) || (listing.date && listing.date !== date)) {
      throw new Error(`INVALID_MATCH_LIST: ${date}`);
    }
    return listing.matches;
  }));
  const priorityToday = new Set();
  lists.forEach((matches, index) => {
    for (const match of matches) {
      if (!matchPriority(match) || removedFromSchedule(match)) continue;
      const time = matchTime(match);
      if ((time ? dayKey(time) : dates[index]) !== today) continue;
      // An incomplete schedule entry still blocks the fallback conservatively.
      priorityToday.add(idOf(match) || JSON.stringify([match.home, match.away, match.time]));
    }
  });
  const yesterdayPosts = posts.filter(post => livePublicationOn(post, yesterday)).length;
  const ordinaryFallback = { allowed: yesterdayPosts === 0 && priorityToday.size === 0,
    yesterdayPosts, priorityMatchesToday: priorityToday.size };
  const seen = new Set();
  const candidates = [];
  for (const matches of lists) {
    for (const match of matches) {
      const id = idOf(match);
      const time = matchTime(match);
      if (!id || seen.has(id) || publishedIds.has(id) || coveredByNumbers.has(id) || !finished(match) || removedFromSchedule(match) || !time) continue;
      const age = now - time;
      if (age < 0 || age > 60 * 3600000) continue;
      const day = dayKey(time);
      const rank = matchEditorialRank(match);
      if (!rank.priority && (!ordinaryFallback.allowed || day !== today)) continue;
      seen.add(id);
      candidates.push({ match, id, time, day, ...rank });
    }
  }
  candidates.sort(compareCandidates);
  const shortlisted = candidates.slice(0, maxCandidates);
  const eligible = [];
  const rejected = [];
  let completedFromFotmob = 0;
  let sourceErrors = 0;
  for (const candidate of shortlisted) {
    try {
      const detail = await fetchJson(fetchImpl, `${WORKER}?type=details&matchId=${encodeURIComponent(candidate.id)}`);
      if (!detail?.match) { rejected.push({ id: candidate.id, reason: 'NO_DETAILS' }); continue; }
      const listHasScores = candidate.match.home_score != null && candidate.match.away_score != null && candidate.match.home_score !== '' && candidate.match.away_score !== '';
      const detailHasScores = detail.match.home_score != null && detail.match.away_score != null && detail.match.home_score !== '' && detail.match.away_score !== '';
      if (listHasScores && detailHasScores && (Number(detail.match.home_score) !== Number(candidate.match.home_score) || Number(detail.match.away_score) !== Number(candidate.match.away_score))) {
        rejected.push({ id: candidate.id, reason: 'STALE_SCORE_MISMATCH' });
        continue;
      }
      const completion = await completeStats(detail.match);
      if (completion.sourceError) sourceErrors += 1;
      if (completion.ok && completion.provider === 'fotmob') completedFromFotmob += 1;
      const match = completion.ok ? completion.match : detail.match;
      const analysis = analyzeMatch(match);
      if (!analysis.eligible) { rejected.push({ id: candidate.id, reason: analysis.code, ...(completion.ok ? {} : { stats: completion.reason }) }); continue; }
      if (!STRONG_ANGLES.has(analysis.angle)) { rejected.push({ id: candidate.id, reason: 'WEAK_ANGLE', angle: analysis.angle }); continue; }
      if (blockedAngles.has(analysis.angle)) { rejected.push({ id: candidate.id, reason: 'RECENT_EDITORIAL_ANGLE', angle: analysis.angle }); continue; }
      const score = (ANGLE_WEIGHT[analysis.angle] || 0) + Math.min(8, (match.statistics || []).length / 5) + Math.min(8, analysis.contributions.length * 3);
      eligible.push({ ...candidate, detail: { ...detail, match }, analysis, score });
    } catch (error) {
      rejected.push({ id: candidate.id, reason: String(error.message || error).slice(0, 140) });
    }
  }
  eligible.sort(compareCandidates);
  const selected = eligible[0];
  if (!selected) {
    const outage = sourceErrors > 0 && completedFromFotmob === 0;
    const result = { ok: !outage, published: 0, reason: outage ? 'stats_source_unavailable' : 'no_eligible_match', attempted: shortlisted.length, rejected, ordinaryFallback };
    await writeSummary(summaryPath, result);
    return result;
  }

  const retrievedAt = now.toISOString();
  const rendered = await render(selected.detail.match, { retrievedAt, now });
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'korova-beyond-auto-'));
  const prefix = path.join(directory, 'draft');
  await Promise.all([
    fs.writeFile(`${prefix}-blogger.html`, rendered.fragment),
    fs.writeFile(`${prefix}-preview.html`, rendered.preview),
    fs.writeFile(`${prefix}-input.json`, JSON.stringify(rendered.input, null, 2)),
    fs.writeFile(`${prefix}-raw.json`, JSON.stringify({ ...selected.detail, retrievedAt }, null, 2))
  ]);
  const posted = await publish({ prefix, env, fetchImpl, summaryPath: null });
  const result = {
    ok: true,
    published: posted.published ? 1 : 0,
    alreadyPublished: Boolean(posted.alreadyPublished),
    reason: posted.alreadyPublished ? 'already_published' : 'published',
    matchId: selected.id,
    home: selected.detail.match.home,
    away: selected.detail.match.away,
    angle: selected.analysis.angle,
    statsProvider: rendered.input.match.statsProvider,
    matchDay: selected.day,
    editorialPriority: ['normal', 'priority_team', 'algeria'][selected.priority],
    priorityHeadToHead: selected.spotlight,
    teamStature: [selected.largerTeam, selected.otherTeam],
    ordinaryFallback,
    candidates: shortlisted.length,
    rejected,
    todayCount,
    dailyLimit,
    title: posted.title,
    url: posted.url,
    seoDescription: posted.seoDescription || rendered.input.seo?.description || ''
  };
  await writeSummary(summaryPath, result);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runBeyondFootballAuto().then(result => { if (result?.ok === false) process.exitCode = 1; }).catch(error => {
    console.error(JSON.stringify({ ok: false, code: error.code || 'AUTO_PUBLISH_FAILED', message: error.message }, null, 2));
    process.exitCode = 1;
  });
}
