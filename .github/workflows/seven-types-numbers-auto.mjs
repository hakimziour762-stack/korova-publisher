import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { analyzeMatch, renderMatchArticle, WORKER_DETAILS } from './seven-types-numbers-render.mjs';
import { listBeyondFootballPosts, publishBeyondFootball } from './seven-types-numbers-publish.mjs';
import { createFotmobSource } from './korova-fotmob.mjs';

const WORKER = `${new URL(WORKER_DETAILS).origin}/`;
const STRONG_ANGLES = new Set(['bench', 'efficiency', 'wasted', 'territory', 'low_quality']);
const ANGLE_WEIGHT = { bench: 28, efficiency: 27, wasted: 24, territory: 20, low_quality: 15 };

function idOf(match) { return String(match?.id || match?.event_key || '').trim(); }
function finished(match) { return match?.status === 'finished' || match?.status_ar === 'انتهت' || match?.status_text === 'FT'; }
const readyScore = x => /^(?:\d|[1-4]\d|50)$/.test(String(x));
function detailsAgree(row, detail) {
  return finished(detail)&&/^(?:ft|full time|انتهت المباراة|انتهت)$/i.test(String(detail.status_text??''))&&
    !detail.aet&&!detail.penalty_score&&readyScore(detail.home_score)&&readyScore(detail.away_score)&&
    ['home','away','home_score','away_score','date'].every(key=>String(row[key]??'').trim()===String(detail[key]??'').trim());
}
function interleaveLeagues(candidates, limit) {
  const groups=new Map();
  for(const candidate of candidates){
    const league=String(candidate.match.league_key||candidate.match.league_name||'unknown');
    if(!groups.has(league))groups.set(league,[]);
    groups.get(league).push(candidate);
  }
  const out=[];
  for(let i=0;out.length<limit&&[...groups.values()].some(xs=>xs[i]);i++)for(const xs of groups.values())if(xs[i]&&out.length<limit)out.push(xs[i]);
  return out;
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
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(value)) value += '+01:00';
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
function baseScore(match, now) {
  const text = `${match.league_name || ''} ${match.home || ''} ${match.away || ''}`.toLowerCase();
  let score = 4;
  if (/الجزائر|الجزائري|algeria/i.test(text)) score += 34;
  else if (/أبطال أوروبا|دوري الأبطال|champions league/i.test(text)) score += 36;
  else if (/الإنجليزي|الإسباني|الإيطالي|الألماني|الفرنسي|premier|la liga|serie a|bundesliga|ligue 1/i.test(text)) score += 27;
  else if (/كونفدرالية|الكونفيدرالية|caf/i.test(text)) score += 20;
  if (/ريال مدريد|برشلونة|أتلتيكو|اتلتيكو|مانشستر|ليفربول|أرسنال|ارسنال|تشيلسي|بايرن|دورتموند|باريس سان|ميلان|إنتر|انتر|يوفنتوس|نابولي|مولودية|اتحاد الجزائر|شبيبة القبائل|الوفاق/i.test(text)) score += 13;
  const time = matchTime(match);
  if (time) score += Math.max(0, 12 - Math.max(0, now - time) / 3600000 / 4);
  return score;
}
async function fetchJson(fetchImpl, url, wait) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let response, text;
    try {
      response = await fetchImpl(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
      text = await response.text();
    } catch (error) {
      if (attempt === 2) throw error;
      await wait(500 * 2 ** attempt);
      continue;
    }
    if (!response.ok) {
      if (attempt < 2 && [408, 429, 500, 502, 503, 504].includes(response.status)) {
        const header = response.headers.get('Retry-After');
        const seconds = header && /^\d+$/.test(header) ? Number(header) : NaN;
        const delay = !header ? 0 : Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - Date.now();
        await wait(Math.min(5000, Math.max(500 * 2 ** attempt, delay || 0)));
        continue;
      }
      throw new Error(`WORKER_HTTP_${response.status}`);
    }
    try { return JSON.parse(text); } catch { throw new Error('INVALID_WORKER_JSON'); }
  }
}
function numberSetting(value, fallback, max) {
  const raw = String(value ?? '').trim();
  const number = raw ? Number(raw) : fallback;
  if (!Number.isFinite(number)) return fallback;
  return Math.max(0, Math.min(max, Math.floor(number)));
}
async function writeSummary(summaryPath, result) {
  const lines = ['\n## KOROVA – الأرقام تحكي\n'];
  if (result.reason === 'daily_limit') lines.push(`توقف دون نشر: بلوغ الحد اليومي (${result.todayCount}/${result.dailyLimit}).`);
  else if (result.reason === 'match_data_unavailable') lines.push('تعذر التحقق من بيانات بعض المباريات. لم يحدث نشر.');
  else if (result.reason === 'no_eligible_match') lines.push(`توقف دون نشر: لا توجد مباراة حديثة بزاوية قوية وبيانات كاملة. فُحصت ${result.attempted || 0} مباراة.`);
  else {
    lines.push(`- **المباراة:** ${result.home} × ${result.away}`, `- **matchId:** \`${result.matchId}\``, `- **زاوية التحليل:** \`${result.angle}\``, `- **[فتح التدوينة](${result.url})**`);
    if (result.seoDescription) lines.push(`- **وصف SEO للنسخ اليدوي:** ${result.seoDescription}`);
  }
  if (summaryPath) await fs.appendFile(summaryPath, lines.join('\n') + '\n');
  console.log(JSON.stringify(result, null, 2));
}

export async function runBeyondFootballAuto(options = {}) {
  const env = options.env || process.env;
  const fetchImpl = options.fetchImpl || fetch;
  const wait = options.waitImpl || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const now = options.now instanceof Date ? options.now : new Date();
  const listPosts = options.listPostsImpl || listBeyondFootballPosts;
  const render = options.renderImpl || renderMatchArticle;
  const publish = options.publishImpl || publishBeyondFootball;
  const completeStats = options.statsImpl || createFotmobSource({ fetchImpl, waitImpl: wait });
  // An explicit null disables summaries in tests; only undefined falls back to GitHub.
  const summaryPath = options.summaryPath === undefined ? process.env.GITHUB_STEP_SUMMARY : options.summaryPath;
  const dailyLimit = numberSetting(env.BEYOND_FOOTBALL_DAILY_LIMIT, 5, 10);
  const maxCandidates = Math.max(1, numberSetting(env.BEYOND_FOOTBALL_MAX_CANDIDATES, 8, 15));
  const preview = options.preview === true;
  const state = preview ? { posts: options.posts || [] } : await listPosts({ env, fetchImpl });
  const posts = state.posts || [];
  const publishedIds = publishedMatchIds(posts);
  // ما وراء كرة القدم uses the same analysis: a match it covered is not analysed a second time.
  const listBeyond = preview ? null : options.listBeyondPostsImpl || (options.listPostsImpl ? null : args => listBeyondFootballPosts({ ...args, label: 'ما وراء كرة القدم' }));
  const coveredByBeyond = publishedMatchIds(listBeyond ? (await listBeyond({ env, fetchImpl })).posts : []);
  const today = dayKey(now);
  const todayCount = posts.filter(post => post.published && dayKey(post.published) === today && publishedMatchIds([post]).size).length;
  if (!preview && todayCount >= dailyLimit) {
    const result = { ok: true, published: 0, reason: 'daily_limit', todayCount, dailyLimit };
    await writeSummary(summaryPath, result);
    return result;
  }

  const dates = [today, shiftDay(today, -1)];
  const listReads = await Promise.allSettled(dates.map(date => fetchJson(fetchImpl, `${WORKER}?type=matches&date=${date}`, wait)));
  const lists = listReads.flatMap(read=>read.status==='fulfilled'&&read.value?.success!==false&&Array.isArray(read.value?.matches)?[read.value]:[]);
  const unavailableLists = dates.length-lists.length;
  if (!lists.length) throw new Error('INVALID_NUMBERS_MATCH_LIST');
  const seen = new Set();
  const candidates = [];
  for (const data of lists) {
    for (const match of data.matches || []) {
      const id = idOf(match);
      const time = matchTime(match);
      if (!id || seen.has(id) || publishedIds.has(id) || coveredByBeyond.has(id) || !finished(match) || !readyScore(match.home_score) || !readyScore(match.away_score) || !time) continue;
      const age = now - time;
      if (age < 0 || age > 60 * 3600000) continue;
      seen.add(id);
      candidates.push({ match, id, time, base: baseScore(match, now) });
    }
  }
  candidates.sort((a, b) => b.base - a.base || b.time - a.time);
  const shortlisted = interleaveLeagues(candidates, maxCandidates);
  const eligible = [];
  const rejected = [];
  let blockedReads = unavailableLists;
  for (const candidate of shortlisted) {
    try {
      const detail = await fetchJson(fetchImpl, `${WORKER}?type=details&matchId=${encodeURIComponent(candidate.id)}`, wait);
      if (detail?.success === false || !detail?.match || idOf(detail.match) !== candidate.id) { blockedReads++; rejected.push({ id: candidate.id, reason: 'NO_DETAILS' }); continue; }
      if (!detailsAgree(candidate.match,detail.match)) { blockedReads++; rejected.push({id:candidate.id,reason:'FIXTURE_FACTS_MISMATCH'});continue; }
      const completion = await completeStats(detail.match);
      if (completion.sourceError) blockedReads++;
      const match = completion.ok ? completion.match : detail.match;
      const analysis = analyzeMatch(match);
      if (!analysis.eligible) { rejected.push({ id: candidate.id, reason: analysis.code, ...(completion.ok ? {} : { stats: completion.reason }) }); continue; }
      if (!STRONG_ANGLES.has(analysis.angle)) { rejected.push({ id: candidate.id, reason: 'WEAK_ANGLE', angle: analysis.angle }); continue; }
      const score = candidate.base + (ANGLE_WEIGHT[analysis.angle] || 0) + Math.min(8, (match.statistics || []).length / 5) + Math.min(8, analysis.contributions.length * 3);
      eligible.push({ ...candidate, detail: { ...detail, match }, analysis, score });
    } catch (error) {
      blockedReads++;
      rejected.push({ id: candidate.id, reason: String(error.message || error).slice(0, 140) });
    }
  }
  eligible.sort((a, b) => b.score - a.score || b.time - a.time);
  const selected = eligible[0];
  if (!selected) {
    const result = { ok: blockedReads === 0, published: 0, reason: blockedReads ? 'match_data_unavailable' : 'no_eligible_match', attempted: shortlisted.length, rejected };
    await writeSummary(summaryPath, result);
    return result;
  }

  const retrievedAt = now.toISOString();
  const rendered = await render(selected.detail.match, { retrievedAt, now });
  if (preview) return { ok: true, published: 0, reason: 'preview', title: rendered.input.title, html: rendered.preview, matchId:selected.id, angle:selected.analysis.angle };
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
    candidates: shortlisted.length,
    todayCount,
    dailyLimit,
    title: posted.title,
    url: posted.url,
    seoDescription: posted.seoDescription || rendered.input.seo?.description || ''
  };
  await writeSummary(summaryPath, result);
  return result;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`, 'file:').href) {
  runBeyondFootballAuto().catch(error => {
    console.error(JSON.stringify({ ok: false, code: error.code || 'AUTO_PUBLISH_FAILED', message: error.message }, null, 2));
    process.exitCode = 1;
  });
}
