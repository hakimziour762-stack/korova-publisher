import { createHash } from 'node:crypto';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

const WIDTH = 800;
const HEIGHT = 1076;
const PITCH = { x: 20, y: 80, width: 760, height: 940 };
const PLAYER_WIDTH = 118;
const PLAYER_HEIGHT = 86;
const IMAGE_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36 KOROVA-Social/1.0';

export function escapeXml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
  })[ch]);
}

function short(value, max = 25) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text;
}

function validPlayers(value) {
  return Array.isArray(value) ? value.filter(player => player && typeof player === 'object').slice(0, 11) : [];
}

export function lineupSides(details) {
  const root = details?.match || details?.data || details || {};
  const lineups = root.lineups || {};
  const home = lineups.home_team || lineups.home || {};
  const away = lineups.away_team || lineups.away || {};
  return {
    home: validPlayers(home.starting_lineups),
    away: validPlayers(away.starting_lineups),
    homeFormation: String(root.home_formation || home.formation || '').trim(),
    awayFormation: String(root.away_formation || away.formation || '').trim()
  };
}

function formationParts(value) {
  const parts = String(value || '').split('-').map(part => Number.parseInt(part, 10))
    .filter(part => Number.isInteger(part) && part > 0 && part <= 6);
  return parts.length && parts.reduce((sum, part) => sum + part, 0) === 10 ? parts : [4, 3, 3];
}

export function groupStartersByFormation(players, formation) {
  const list = validPlayers(players);
  const gkIndex = list.findIndex(player => Number(player.player_position) === 1);
  const goalkeeperIndex = gkIndex >= 0 ? gkIndex : 0;
  const gk = list[goalkeeperIndex];
  const outfield = list.filter((_, index) => index !== goalkeeperIndex);
  let offset = 0;
  const bands = formationParts(formation).map(count => {
    const band = outfield.slice(offset, offset + count);
    offset += count;
    return band;
  });
  return { gk, bands };
}

function playerName(player) {
  return short(player.player || player.name || player.player_name || 'لاعب', 18);
}

function playerNumber(player) {
  return short(player.player_number || player.number || '•', 4);
}

function playerPhotoUrl(player) {
  const direct = String(player.player_image || player.image || player.photo || '').trim();
  if (/^https?:\/\//i.test(direct)) return direct;
  const id = String(player.player_key || player.player_id || '').trim();
  return /^\d{1,12}$/.test(id)
    ? 'https://images.fotmob.com/image_resources/playerimages/' + encodeURIComponent(id) + '.png'
    : '';
}

async function fetchPlayerPhoto(player) {
  const url = playerPhotoUrl(player);
  if (!url) return null;
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': IMAGE_UA, Accept: 'image/png,image/jpeg,image/webp,image/*' },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) return null;
    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/json')) return null;
    const input = Buffer.from(await response.arrayBuffer());
    if (!input.length || input.length > 3 * 1024 * 1024) return null;
    const mask = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="116" height="116"><circle cx="58" cy="58" r="58" fill="#fff"/></svg>');
    return await sharp(input, { limitInputPixels: 16000000 })
      .resize(116, 116, { fit: 'cover', position: 'top' })
      .ensureAlpha()
      .composite([{ input: mask, blend: 'dest-in' }])
      .png()
      .toBuffer();
  } catch {
    return null;
  }
}

async function loadPlayerPhotos(sides) {
  const players = [...sides.home, ...sides.away];
  const loaded = await Promise.all(players.map(async player => [player, await fetchPlayerPhoto(player)]));
  return new Map(loaded.filter(([, photo]) => photo));
}

function horizontalCenters(count) {
  if (!count) return [];
  const gap = (PITCH.width - count * PLAYER_WIDTH) / (count + 1);
  return Array.from({ length: count }, (_, index) =>
    PITCH.x + gap + PLAYER_WIDTH / 2 + index * (PLAYER_WIDTH + gap));
}

function playerSvg(player, x, top, photo) {
  const name = playerName(player);
  const number = playerNumber(player);
  const photoY = top + 29;
  const numberY = top + 55;
  const nameY = top + 68;
  const nameWidth = Math.min(PLAYER_WIDTH, Math.max(34, Array.from(name).length * 6.5 + 12));
  const captain = player.captain === true || player.captain === 1 || player.captain === '1';
  const photoMarkup = photo
    ? `<circle cx="${x}" cy="${photoY}" r="30" fill="#101419"/>
       <image x="${x - 29}" y="${top}" width="58" height="58" href="data:image/png;base64,${photo.toString('base64')}" preserveAspectRatio="xMidYMin slice"/>
       <circle cx="${x}" cy="${photoY}" r="29" fill="none" stroke="#e7aa20" stroke-width="2.5"/>
       <circle cx="${x}" cy="${numberY}" r="11" fill="#101419" stroke="#e7aa20" stroke-width="1.5"/>
       <text x="${x}" y="${numberY + 4}" class="number-with-photo">${escapeXml(number)}</text>`
    : `<circle cx="${x}" cy="${photoY}" r="22" fill="#101419" stroke="#e7aa20" stroke-width="2"/>
       <text x="${x}" y="${photoY + 5}" class="number-without-photo">${escapeXml(number)}</text>`;
  return `${photoMarkup}
    ${captain ? `<circle cx="${x + 23}" cy="${top + 3}" r="9" fill="#e7aa20"/><text x="${x + 23}" y="${top + 7}" class="captain">C</text>` : ''}
    <rect x="${x - nameWidth / 2}" y="${nameY}" width="${nameWidth}" height="20" rx="6" fill="#000000" opacity=".8"/>
    <text x="${x}" y="${nameY + 14}" class="player-name" direction="rtl" unicode-bidi="plaintext">${escapeXml(name)}</text>`;
}

function teamSvg(players, formation, side, photos) {
  const groups = groupStartersByFormation(players, formation);
  const rows = side === 'home'
    ? [[groups.gk], ...groups.bands]
    : [...groups.bands.slice().reverse(), [groups.gk]];
  const halfY = side === 'home' ? PITCH.y + 10 : PITCH.y + PITCH.height / 2 + 10;
  const rowHeight = (PITCH.height / 2 - 20) / rows.length;
  return rows.map((row, rowIndex) => {
    const centers = horizontalCenters(row.length);
    const top = halfY + rowIndex * rowHeight + (rowHeight - PLAYER_HEIGHT) / 2;
    return row.map((player, index) => playerSvg(player, centers[index], top, photos.get(player))).join('');
  }).join('');
}

function pitchStripes() {
  const stripes = [];
  for (let y = PITCH.y; y < PITCH.y + PITCH.height; y += 80) {
    stripes.push(`<rect x="${PITCH.x}" y="${y}" width="${PITCH.width}" height="40" fill="#ffffff" opacity=".03"/>`);
  }
  return stripes.join('');
}

export function lineupCardSvg(match, details, photos = new Map()) {
  const sides = lineupSides(details);
  if (sides.home.length < 11 || sides.away.length < 11) {
    throw new Error('Official lineups are incomplete');
  }
  const home = short(match.home || match.home_team_name || 'المضيف', 22);
  const away = short(match.away || match.away_team_name || 'الضيف', 22);
  const centerY = PITCH.y + PITCH.height / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
    <style>
      .title{font:800 22px Tahoma,Arial,'DejaVu Sans',sans-serif;fill:#ffffff;text-anchor:middle}
      .player-name{font:700 12px Tahoma,Arial,'DejaVu Sans',sans-serif;fill:#ffffff;text-anchor:middle}
      .number-with-photo{font:800 11px Arial,'DejaVu Sans',sans-serif;fill:#ffffff;text-anchor:middle}
      .number-without-photo{font:800 14px Arial,'DejaVu Sans',sans-serif;fill:#ffffff;text-anchor:middle}
      .captain{font:900 10px Arial,sans-serif;fill:#000000;text-anchor:middle}
      .footer{font:800 15px Arial,'DejaVu Sans',sans-serif;fill:#e7aa20;text-anchor:middle;letter-spacing:.5px}
    </style>
    <defs>
      <linearGradient id="pitch-bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0d2b16"/><stop offset="1" stop-color="#0a2211"/>
      </linearGradient>
      <clipPath id="pitch-clip"><rect x="${PITCH.x}" y="${PITCH.y}" width="${PITCH.width}" height="${PITCH.height}" rx="14"/></clipPath>
    </defs>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="#101419"/>
    <rect x="20" y="16" width="760" height="52" rx="12" fill="#171c22" stroke="#e7aa20" stroke-opacity=".6" stroke-width="1.5"/>
    <text x="400" y="50" class="title" direction="rtl" unicode-bidi="plaintext">التشكيلة الرسمية  •  ${escapeXml(home)} × ${escapeXml(away)}</text>
    <rect x="${PITCH.x}" y="${PITCH.y}" width="${PITCH.width}" height="${PITCH.height}" rx="14" fill="url(#pitch-bg)"/>
    <g clip-path="url(#pitch-clip)">
      ${pitchStripes()}
      <rect x="${PITCH.x}" y="${centerY - 1}" width="${PITCH.width}" height="2" fill="#ffffff" opacity=".35"/>
      <circle cx="400" cy="${centerY}" r="65" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="2"/>
    </g>
    ${teamSvg(sides.home, sides.homeFormation, 'home', photos)}
    ${teamSvg(sides.away, sides.awayFormation, 'away', photos)}
    <rect x="${PITCH.x}" y="${PITCH.y}" width="${PITCH.width}" height="${PITCH.height}" rx="14" fill="none" stroke="#e7aa20" stroke-opacity=".45" stroke-width="3"/>
    <text x="400" y="1052" class="footer">KOROVA  •  FOOTBALL</text>
  </svg>`;
}

export async function renderLineupCard(match, details) {
  const sides = lineupSides(details);
  if (sides.home.length < 11 || sides.away.length < 11) {
    throw new Error('Official lineups are incomplete');
  }
  const photos = await loadPlayerPhotos(sides);
  const svg = lineupCardSvg(match, details, photos);
  return sharp(Buffer.from(svg), { density: 144 })
    .resize(WIDTH * 2, HEIGHT * 2, { fit: 'fill' })
    .png({ compressionLevel: 9 })
    .toBuffer();
}


const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36 KOROVA-Social/1.0';
const SITE = 'https://korovasa.blogspot.com';
const MATCH_PAGE = SITE + '/p/blog-page_27.html?m=';
const DAY = 86400000;
const MAX_ARTICLES_PER_CHANNEL = 2;
const MAX_MATCH_ALERTS = 12;
const MAX_LINEUPS_PER_RUN = 3;
const LINEUP_LEAD_MS = 60 * 60000;

export function hash(value, length = 20) {
  return createHash('sha256').update(String(value)).digest('hex').slice(0, length);
}

function envBool(value) {
  return /^(1|true|yes|on)$/i.test(String(value || '').trim());
}

function configFromEnv(env = process.env) {
  const requestedMode = String(env.SOCIAL_MODE || 'run').toLowerCase() === 'doctor' ? 'doctor' : 'run';
  const liveEnabled = envBool(env.KOROVA_SOCIAL_LIVE);
  return {
    requestedMode,
    liveEnabled,
    mode: requestedMode === 'run' && liveEnabled ? 'run' : 'doctor',
    backfill: envBool(env.SOCIAL_BACKFILL),
    statePath: env.SOCIAL_STATE_PATH || '.social-state.json',
    worker: String(env.MATCH_WORKER_URL || 'https://korovasa.hakimziour762.workers.dev').replace(/\/+$/, ''),
    feed: String(env.BLOG_FEED_URL || SITE + '/feeds/posts/default?alt=json&max-results=50'),
    telegramToken: String(env.TELEGRAM_BOT_TOKEN || '').trim(),
    telegramChat: String(env.TELEGRAM_CHAT_ID || '@korovasport').trim(),
    telegramBase: String(env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/+$/, ''),
    facebookId: String(env.FB_PAGE_ID || '').trim(),
    facebookToken: String(env.FB_PAGE_ACCESS_TOKEN || '').trim(),
    facebookBase: String(env.FACEBOOK_GRAPH_BASE || 'https://graph.facebook.com').replace(/\/+$/, ''),
    facebookVersion: String(env.FB_API_VERSION || 'v26.0').trim()
  };
}

function initialState() {
  return {
    version: 1,
    articles: {},
    matches: { initialized: false, items: {} },
    lineups: {}
  };
}

function normalizeState(raw) {
  const base = initialState();
  if (!raw || typeof raw !== 'object') return base;
  return {
    version: 1,
    articles: raw.articles && typeof raw.articles === 'object' ? raw.articles : {},
    matches: {
      initialized: raw.matches?.initialized === true,
      items: raw.matches?.items && typeof raw.matches.items === 'object' ? raw.matches.items : {}
    },
    lineups: raw.lineups && typeof raw.lineups === 'object' ? raw.lineups : {}
  };
}

async function loadState(path) {
  try {
    const text = await readFile(path, 'utf8');
    return normalizeState(JSON.parse(text));
  } catch (error) {
    if (error.code === 'ENOENT') return initialState();
    throw new Error('State file is unreadable; refusing to reinitialize and risk duplicates: ' + error.message);
  }
}

async function saveState(path, state) {
  const temp = path + '.tmp';
  await writeFile(temp, JSON.stringify(state, null, 2) + '\n', 'utf8');
  await rename(temp, path);
}

async function getJson(url, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json,text/plain,*/*' },
        signal: AbortSignal.timeout(25000)
      });
      const text = await response.text();
      if (!response.ok) throw new Error('HTTP ' + response.status + ': ' + text.slice(0, 180));
      try { return JSON.parse(text); }
      catch { throw new Error('Invalid JSON: ' + text.slice(0, 120)); }
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await new Promise(resolve => setTimeout(resolve, 700 * attempt));
    }
  }
  throw lastError || new Error('GET failed');
}

async function postForm(url, fields) {
  try {
    const body = new URLSearchParams(fields);
    const response = await fetch(url, {
      method: 'POST', body, signal: AbortSignal.timeout(30000),
      headers: { 'User-Agent': UA, Accept: 'application/json' }
    });
    const text = await response.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 300) }; }
    return {
      ok: response.ok && !data.error,
      status: response.status,
      data,
      error: data.error?.message || data.raw || (!response.ok ? 'HTTP ' + response.status : '')
    };
  } catch (error) {
    return { ok: false, uncertain: true, error: String(error?.message || error) };
  }
}

async function postJson(url, payload) {
  try {
    const response = await fetch(url, {
      method: 'POST', body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(30000)
    });
    const text = await response.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 300) }; }
    return {
      ok: response.ok && data.ok === true,
      status: response.status,
      data,
      error: data.description || data.raw || (!response.ok ? 'HTTP ' + response.status : '')
    };
  } catch (error) {
    return { ok: false, uncertain: true, error: String(error?.message || error) };
  }
}

function firstImage(html) {
  const match = String(html || '').match(/<img\b[^>]*\bsrc=["'](https:\/\/[^"']+)["']/i);
  return match ? match[1].replace(/&amp;/g, '&') : '';
}

export function parseBlogFeed(data) {
  const entries = Array.isArray(data?.feed?.entry) ? data.feed.entry : [];
  return entries.map(entry => {
    const html = entry.content?.$t || entry.summary?.$t || '';
    const url = (entry.link || []).find(link => link.rel === 'alternate' && /html/i.test(link.type || ''))?.href ||
      (entry.link || []).find(link => link.rel === 'alternate')?.href || '';
    const title = String(entry.title?.$t || '').trim();
    const published = String(entry.published?.$t || entry.updated?.$t || '');
    const rawId = String(entry.id?.$t || '');
    const id = rawId.match(/post-(\d+)/)?.[1] || hash(url || rawId || title, 24);
    return { id, url, title, published, image: firstImage(html) };
  }).filter(entry => entry.id && entry.url && entry.title);
}

function algeriaDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Algiers', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  const get = type => parts.find(part => part.type === type)?.value || '';
  return get('year') + '-' + get('month') + '-' + get('day');
}

function shiftedDate(dateString, days) {
  return algeriaDate(new Date(Date.parse(dateString + 'T12:00:00+01:00') + days * DAY));
}

async function fetchMatches(config) {
  const today = algeriaDate();
  const dates = [shiftedDate(today, -1), today];
  const all = new Map();
  let succeeded = 0;
  let lastError = null;
  for (const date of dates) {
    try {
      const data = await getJson(config.worker + '/?type=matches&date=' + encodeURIComponent(date) + '&t=' + Date.now());
      succeeded++;
      for (const match of data.matches || []) {
        const id = String(match.id || match.event_key || '').trim();
        if (id) all.set(id, { ...match, id });
      }
    } catch (error) {
      lastError = error;
    }
  }
  if (!succeeded) throw lastError || new Error('No match dates available');
  return [...all.values()];
}

export function matchStatus(match) {
  const status = String(match?.status || match?.status_key || match?.status_text || '').toLowerCase();
  if (/live|مباشر|1h|2h|ht|halftime/.test(status)) return 'live';
  if (/finish|ended|انتهت|ft|aet|penalt/.test(status)) return 'finished';
  return 'scheduled';
}

export function matchScore(match) {
  const home = match?.home_score ?? match?.homeScore;
  const away = match?.away_score ?? match?.awayScore;
  return home == null || away == null || home === '' || away === '' ? '' : home + ' - ' + away;
}

export function parseKickoff(raw) {
  const text = String(raw || '').trim();
  const local = text.match(/^(\d{4})[-\/](\d{2})[-\/](\d{2})[T\s]+(\d{2}):(\d{2})/);
  if (local) return Date.parse(local[1] + '-' + local[2] + '-' + local[3] + 'T' + local[4] + ':' + local[5] + ':00+01:00');
  const timestamp = Date.parse(text);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function lineupReleaseGate(match, now = Date.now()) {
  const kickoff = parseKickoff(match?.time || match?.match_date || match?.date);
  if (kickoff == null) return { ok: false, reason: 'kickoff_unknown' };
  const remaining = kickoff - now;
  if (remaining <= 0) return { ok: false, reason: 'match_started' };
  if (remaining > LINEUP_LEAD_MS) return { ok: false, reason: 'too_early', releaseAt: kickoff - LINEUP_LEAD_MS };
  return { ok: true, kickoff, remaining };
}

function cleanText(value) {
  return String(value ?? '').replace(/https?:\/\/\S+/g, ' ').replace(/[=<>{}[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function extractEvents(details, match) {
  const root = details?.match || details?.data || details || {};
  const events = [];
  const home = cleanText(match.home || match.home_team_name || 'المضيف');
  const away = cleanText(match.away || match.away_team_name || 'الضيف');
  for (const goal of root.goalscorers || []) {
    const player = cleanText(goal.home_scorer || goal.away_scorer || '');
    const team = goal.home_scorer ? home : (goal.away_scorer ? away : '');
    const raw = [goal.info, goal.goal_description, goal.type].join(' ').toLowerCase();
    const penalty = goal.penalty === true || goal.is_penalty === true || /penalt|جزاء/.test(raw);
    const own = goal.own_goal === true || /own\s*goal|عكسي/.test(raw);
    events.push({
      type: 'goal', time: cleanText(goal.time), player, team,
      assist: cleanText(goal.home_assist || goal.away_assist || goal.assist),
      score: cleanText(goal.score), penalty, own,
      keySource: [goal.time, goal.home_scorer, goal.away_scorer, goal.score, penalty, own].join('|')
    });
  }
  for (const card of root.cards || []) {
    const raw = String(card.card || card.type || card.info || '').toLowerCase();
    const red = /red|حمراء|طرد|second_yellow/.test(raw);
    const player = cleanText(card.player || card.name || card.home_fault || card.away_fault);
    events.push({
      type: red ? 'red' : 'yellow', time: cleanText(card.time || card.minute), player,
      team: card.home_fault ? home : (card.away_fault ? away : cleanText(card.team)),
      keySource: ['card', card.time || card.minute, player, red, card.home_fault, card.away_fault].join('|')
    });
  }
  const substitutions = [...(root.substitutions || []), ...(root.substitutes || [])];
  for (const sub of substitutions) {
    const playerIn = cleanText(sub.player_in || sub.in || sub.substitution_in);
    const playerOut = cleanText(sub.player_out || sub.out || sub.substitution_out);
    if (!playerIn && !playerOut) continue;
    events.push({
      type: 'sub', time: cleanText(sub.time || sub.minute), playerIn, playerOut,
      team: cleanText(sub.team), keySource: ['sub', sub.time || sub.minute, playerIn, playerOut, sub.team].join('|')
    });
  }
  for (const item of root.var_events || []) {
    const reason = cleanText(item.home_assist || item.away_assist || item.reason || item.info || item.text || 'مراجعة حكم الفيديو');
    const raw = (reason + ' ' + String(item.kind || '')).toLowerCase();
    const type = /cancel|revers|ملغ|إلغاء/.test(raw) ? 'goal_cancelled' : 'var';
    events.push({
      type, time: cleanText(item.time), player: cleanText(item.home_scorer || item.away_scorer),
      reason, score: cleanText(item.score), keySource: ['var', item.time, reason, item.score].join('|')
    });
  }
  const penalties = root.penalty_events || root.penalties || [];
  for (const item of penalties) {
    const raw = JSON.stringify(item).toLowerCase();
    const missed = /miss|ضائعة|ضايع/.test(raw);
    events.push({
      type: missed ? 'missed_penalty' : 'penalty', time: cleanText(item.time || item.minute),
      player: cleanText(item.player || item.name || item.player_name), reason: cleanText(item.reason || item.info),
      keySource: ['pen', item.time || item.minute, item.player || item.name, raw].join('|')
    });
  }
  const unique = new Map();
  for (const event of events) {
    event.key = hash(event.type + '|' + event.keySource, 20);
    if (!unique.has(event.key)) unique.set(event.key, event);
  }
  return [...unique.values()];
}

function matchHeader(match) {
  return cleanText(match.home || match.home_team_name || 'المضيف') + ' — ' +
    cleanText(match.away || match.away_team_name || 'الضيف') + '\n🏆 ' +
    cleanText(match.league_name || match.competition || 'كرة القدم');
}

function simpleMatchAlert(match, kind) {
  const score = matchScore(match);
  const title = kind === 'start' ? '🔴 بداية المباراة' : kind === 'finish' ? '🏁 نهاية المباراة' : '⚽ تغيّرت النتيجة';
  return title + '\n\n' + matchHeader(match) + (score ? '\n📊 ' + score : '') +
    '\n\n🔗 ' + MATCH_PAGE + encodeURIComponent(match.id);
}

function eventAlert(match, event) {
  const titles = {
    goal: event.own ? '⚽ هدف عكسي!' : event.penalty ? '⚽🥅 غول من ضربة جزاء!' : '⚽ غوووووول!',
    red: '🟥 بطاقة حمراء', yellow: '🟨 بطاقة صفراء', sub: '🔁 تبديل',
    var: '🖥️ تدخل الفار', goal_cancelled: '⛔ هدف ملغى بعد الفار',
    missed_penalty: '❌ ضربة جزاء ضائعة', penalty: '🥅 ضربة جزاء'
  };
  const lines = [titles[event.type] || '📣 حدث في المباراة', '', matchHeader(match)];
  if (event.time) lines.push('⏱️ ' + event.time + "'");
  if (event.player) lines.push('👤 ' + event.player);
  if (event.playerIn || event.playerOut) lines.push('🔁 ' + (event.playerIn || '؟') + ' يدخل / ' + (event.playerOut || '؟') + ' يخرج');
  if (event.assist) lines.push('🎯 تمريرة حاسمة: ' + event.assist);
  if (event.team) lines.push('🏳️ ' + event.team);
  if (event.reason) lines.push('📌 ' + event.reason);
  const score = event.score || matchScore(match);
  if (score) lines.push('📊 ' + score);
  lines.push('', '🔗 ' + MATCH_PAGE + encodeURIComponent(match.id));
  return lines.join('\n');
}

async function telegramApi(config, method, payload) {
  return postJson(config.telegramBase + '/bot' + config.telegramToken + '/' + method, {
    chat_id: config.telegramChat, ...payload
  });
}

async function sendTelegramText(config, text) {
  const result = await telegramApi(config, 'sendMessage', { text: text.slice(0, 4000), disable_web_page_preview: false });
  if (result.ok) result.messageId = result.data?.result?.message_id;
  return result;
}

async function sendTelegramArticle(config, article) {
  const text = '📰 مقال جديد في كوروفا سبور\n\n' + article.title + '\n\n🔗 ' + article.url;
  if (article.image) {
    const photo = await telegramApi(config, 'sendPhoto', { photo: article.image, caption: text.slice(0, 1000) });
    if (photo.ok) {
      photo.messageId = photo.data?.result?.message_id;
      return photo;
    }
    if (photo.uncertain) return photo;
  }
  return sendTelegramText(config, text);
}

function socialNeedle(value) {
  return String(value || '').toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}:/?=.&#_-]+/gu, ' ')
    .replace(/\s+/g, ' ').trim();
}

async function facebookRecentPosts(context) {
  if (!context.facebookRecentPromise) {
    context.facebookRecentPromise = (async () => {
      const { config, summary } = context;
      const url = config.facebookBase + '/' + config.facebookVersion + '/' + encodeURIComponent(config.facebookId) +
        '/posts?fields=id,message,created_time&limit=100';
      try {
        const response = await fetch(url, {
          headers: { Authorization: 'Bearer ' + config.facebookToken, 'User-Agent': UA, Accept: 'application/json' },
          signal: AbortSignal.timeout(20000)
        });
        const text = await response.text();
        const data = JSON.parse(text);
        if (!response.ok || data.error) throw new Error(data.error?.message || 'HTTP ' + response.status);
        const posts = Array.isArray(data.data) ? data.data : [];
        summary.facebookRecent = { ok: true, checked: posts.length };
        return posts;
      } catch (error) {
        summary.facebookRecent = { ok: false, error: String(error?.message || error).slice(0, 180) };
        return [];
      }
    })();
  }
  return context.facebookRecentPromise;
}

async function facebookAlreadyPosted(context, needles) {
  const posts = await facebookRecentPosts(context);
  if (!posts.length) return false;
  const haystack = socialNeedle(posts.map(post => [post.message, post.caption, post.link].filter(Boolean).join(' ')).join('\n'));
  return needles.map(socialNeedle).filter(value => value.length >= 12).some(value => haystack.includes(value));
}

async function facebookArticle(config, article) {
  const message = article.title + '\n\n📖 اقرأ المقال كاملًا على كوروفا:\n' + article.url + '\n\n#كوروفا #كرة_القدم';
  const result = await postForm(config.facebookBase + '/' + config.facebookVersion + '/' + encodeURIComponent(config.facebookId) + '/feed', {
    access_token: config.facebookToken, message, link: article.url
  });
  if (result.ok) result.postId = result.data?.id || result.data?.post_id;
  if (result.ok && !result.postId) return { ok: false, error: 'Meta returned no post id' };
  return result;
}

export function lineupCaption(match, details) {
  const sides = lineupSides(details);
  return '📋 التشكيلة الرسمية\n\n' + matchHeader(match) +
    '\n🟢 ' + cleanText(match.home) + ': ' + (sides.homeFormation || 'تشكيلة رسمية') +
    '\n🟢 ' + cleanText(match.away) + ': ' + (sides.awayFormation || 'تشكيلة رسمية') +
    '\n\n🔗 ' + MATCH_PAGE + encodeURIComponent(match.id) + '\n\n#كوروفا #التشكيلة #كرة_القدم';
}

async function facebookLineup(config, match, details) {
  const png = await renderLineupCard(match, details);
  const form = new FormData();
  form.set('access_token', config.facebookToken);
  form.set('caption', lineupCaption(match, details));
  form.set('source', new Blob([png], { type: 'image/png' }), 'korova-lineup-' + match.id + '.png');
  try {
    const response = await fetch(config.facebookBase + '/' + config.facebookVersion + '/' + encodeURIComponent(config.facebookId) + '/photos', {
      method: 'POST', body: form, headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(60000)
    });
    const text = await response.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 300) }; }
    const postId = data.id || data.post_id;
    return { ok: response.ok && !data.error && !!postId, postId, data, error: data.error?.message || data.raw || (!postId ? 'Meta returned no post id' : '') };
  } catch (error) {
    return { ok: false, uncertain: true, error: String(error?.message || error) };
  }
}

function articleChannelState(state, channel) {
  if (!state.articles[channel]) state.articles[channel] = { initialized: false, sent: {} };
  if (!state.articles[channel].sent) state.articles[channel].sent = {};
  return state.articles[channel];
}

async function syncArticleChannel(channel, articles, context) {
  const { config, state, summary } = context;
  const configured = channel === 'telegram' ? !!config.telegramToken : !!(config.facebookId && config.facebookToken);
  summary.articles[channel] = { configured, sent: 0, pending: 0, failed: 0, uncertain: 0 };
  if (!configured) return false;
  const current = articleChannelState(state, channel);
  const sorted = [...articles].sort((a, b) => Date.parse(a.published || 0) - Date.parse(b.published || 0));
  let changed = false;
  const dry = config.mode === 'doctor';

  if (!current.initialized) {
    const newest = config.backfill ? sorted.at(-1)?.id : null;
    summary.articles[channel].bootstrap = true;
    summary.articles[channel].pending = newest ? 1 : 0;
    if (!dry) {
      for (const article of sorted) {
        if (article.id !== newest) current.sent[article.id] = { at: new Date().toISOString(), status: 'bootstrap' };
      }
      current.initialized = true;
      changed = true;
    } else {
      return false;
    }
  }

  const pending = sorted.filter(article => !current.sent[article.id]);
  summary.articles[channel].pending = pending.length;
  if (dry) return false;

  for (const article of pending.slice(0, MAX_ARTICLES_PER_CHANNEL)) {
    if (channel === 'facebook' && await facebookAlreadyPosted(context, [article.url, article.title])) {
      current.sent[article.id] = { at: new Date().toISOString(), status: 'external' };
      summary.articles[channel].pending--;
      summary.articles[channel].external = (summary.articles[channel].external || 0) + 1;
      changed = true;
      continue;
    }
    const result = channel === 'telegram' ? await sendTelegramArticle(config, article) : await facebookArticle(config, article);
    if (result.ok) {
      current.sent[article.id] = {
        at: new Date().toISOString(), status: 'sent',
        messageId: result.messageId || null, postId: result.postId || null
      };
      summary.articles[channel].sent++;
      summary.articles[channel].pending--;
      changed = true;
      continue;
    }
    if (result.uncertain) {
      current.sent[article.id] = { at: new Date().toISOString(), status: 'uncertain', error: String(result.error).slice(0, 180) };
      summary.articles[channel].uncertain++;
      summary.articles[channel].pending--;
      changed = true;
    } else {
      summary.articles[channel].failed++;
      summary.articles[channel].error = String(result.error || 'unknown').slice(0, 220);
    }
    break;
  }
  return changed;
}

function pendingAlert(item, key, text) {
  if (!item.pending) item.pending = [];
  if (!item.pending.some(alert => alert.key === key) && item.pending.length < 20) {
    item.pending.push({ key, text: text.slice(0, 3900) });
  }
}

async function syncMatchAlerts(matches, getDetails, context) {
  const { config, state, summary } = context;
  const dry = config.mode === 'doctor';
  const telegramReady = !!config.telegramToken;
  summary.matches = { found: matches.length, initialized: state.matches.initialized, sent: 0, pending: 0, failed: 0 };
  if (dry) return false;
  let changed = false;
  const items = state.matches.items;

  if (!state.matches.initialized) {
    for (const match of matches) {
      const status = matchStatus(match);
      let eventKeys = [];
      if (status === 'live') {
        const details = await getDetails(match.id).catch(() => null);
        if (details) eventKeys = extractEvents(details, match).map(event => event.key);
      }
      items[match.id] = {
        date: match.date || algeriaDate(), home: match.home, away: match.away,
        status, score: matchScore(match), eventKeys, pending: []
      };
    }
    state.matches.initialized = true;
    summary.matches.bootstrapped = matches.length;
    return true;
  }

  for (const match of matches) {
    const currentStatus = matchStatus(match);
    const currentScore = matchScore(match);
    const previous = items[match.id];
    if (!previous) {
      const item = {
        date: match.date || algeriaDate(), home: match.home, away: match.away,
        status: currentStatus, score: currentScore, eventKeys: [], pending: []
      };
      if (currentStatus === 'live') {
        const details = await getDetails(match.id).catch(() => null);
        if (details) item.eventKeys = extractEvents(details, match).map(event => event.key);
        if (telegramReady) pendingAlert(item, 'start:' + currentScore, simpleMatchAlert(match, 'start'));
      }
      items[match.id] = item;
      changed = true;
      continue;
    }

    const beforeUpdate = JSON.stringify(previous);
    const knownKeys = new Set(previous.eventKeys || []);
    let currentKeys = null;
    let events = [];
    const needDetails = currentStatus === 'live' || previous.status === 'live' || previous.score !== currentScore ||
      (currentStatus === 'finished' && previous.status !== 'finished');
    if (needDetails) {
      const details = await getDetails(match.id).catch(() => null);
      if (details) {
        events = extractEvents(details, match);
        currentKeys = events.map(event => event.key);
      }
    }
    const freshEvents = events.filter(event => !knownKeys.has(event.key));
    if (telegramReady && currentStatus === 'live' && previous.status !== 'live') {
      pendingAlert(previous, 'start:' + currentScore, simpleMatchAlert(match, 'start'));
    }
    if (telegramReady) {
      for (const event of freshEvents) pendingAlert(previous, 'event:' + event.key, eventAlert(match, event));
      const freshGoal = freshEvents.some(event => event.type === 'goal');
      if (!freshGoal && currentScore && previous.score && currentScore !== previous.score) {
        pendingAlert(previous, 'score:' + currentScore, simpleMatchAlert(match, 'score'));
      }
      if (currentStatus === 'finished' && previous.status !== 'finished') {
        pendingAlert(previous, 'finish:' + currentScore, simpleMatchAlert(match, 'finish'));
      }
    }
    previous.status = currentStatus;
    previous.score = currentScore;
    previous.date = match.date || previous.date;
    previous.home = match.home || previous.home;
    previous.away = match.away || previous.away;
    if (currentKeys) previous.eventKeys = currentKeys.slice(-40);
    if (JSON.stringify(previous) !== beforeUpdate) changed = true;
  }

  if (telegramReady) {
    outer: for (const match of matches) {
      const item = items[match.id];
      while (item?.pending?.length) {
        if (summary.matches.sent >= MAX_MATCH_ALERTS) break outer;
        const alert = item.pending[0];
        const result = await sendTelegramText(config, alert.text);
        if (result.ok) {
          item.pending.shift();
          summary.matches.sent++;
          changed = true;
          continue;
        }
        if (result.uncertain) {
          item.pending.shift();
          summary.matches.uncertain = (summary.matches.uncertain || 0) + 1;
          changed = true;
          continue;
        }
        summary.matches.failed++;
        summary.matches.error = String(result.error || 'unknown').slice(0, 220);
        break outer;
      }
    }
  }
  summary.matches.pending = Object.values(items).reduce((total, item) => total + (item.pending?.length || 0), 0);
  return changed;
}

async function syncLineups(matches, getDetails, context) {
  const { config, state, summary } = context;
  const configured = !!(config.facebookId && config.facebookToken);
  summary.lineups = { configured, eligible: 0, published: 0, failed: 0, waiting: 0 };
  if (!configured) return false;
  const dry = config.mode === 'doctor';
  let changed = false;

  for (const match of matches) {
    if (matchStatus(match) !== 'scheduled' || state.lineups[match.id]) continue;
    const gate = lineupReleaseGate(match);
    if (!gate.ok) continue;
    const details = await getDetails(match.id).catch(() => null);
    if (!details) continue;
    const sides = lineupSides(details);
    if (sides.home.length < 11 || sides.away.length < 11) {
      summary.lineups.waiting++;
      continue;
    }
    summary.lineups.eligible++;
    if (dry || summary.lineups.published >= MAX_LINEUPS_PER_RUN) continue;
    const matchUrl = MATCH_PAGE + encodeURIComponent(match.id);
    if (await facebookAlreadyPosted(context, [matchUrl, match.title, cleanText(match.home) + ' ضد ' + cleanText(match.away)])) {
      state.lineups[match.id] = { at: new Date().toISOString(), status: 'external' };
      summary.lineups.external = (summary.lineups.external || 0) + 1;
      changed = true;
      continue;
    }
    try {
      const result = await facebookLineup(config, match, details);
      if (result.ok) {
        state.lineups[match.id] = { at: new Date().toISOString(), status: 'sent', postId: result.postId };
        summary.lineups.published++;
        changed = true;
      } else if (result.uncertain) {
        state.lineups[match.id] = { at: new Date().toISOString(), status: 'uncertain', error: String(result.error).slice(0, 180) };
        summary.lineups.uncertain = (summary.lineups.uncertain || 0) + 1;
        changed = true;
      } else {
        summary.lineups.failed++;
        summary.lineups.error = String(result.error || 'unknown').slice(0, 220);
      }
    } catch (error) {
      summary.lineups.failed++;
      summary.lineups.error = String(error?.message || error).slice(0, 220);
    }
    if (summary.lineups.failed) break;
  }
  return changed;
}

function pruneState(state) {
  const before = JSON.stringify(state);
  const now = Date.now();
  for (const channel of Object.values(state.articles)) {
    const entries = Object.entries(channel.sent || {});
    const recent = entries.filter(([, value]) => now - Date.parse(value.at || 0) < 45 * DAY)
      .sort((a, b) => Date.parse(b[1].at || 0) - Date.parse(a[1].at || 0)).slice(0, 1000);
    channel.sent = Object.fromEntries(recent);
  }
  for (const [id, item] of Object.entries(state.matches.items)) {
    if (now - Date.parse((item.date || algeriaDate()) + 'T23:59:00+01:00') > 3 * DAY) delete state.matches.items[id];
  }
  for (const [id, item] of Object.entries(state.lineups)) {
    if (now - Date.parse(item.at || 0) > 45 * DAY) delete state.lineups[id];
  }
  return JSON.stringify(state) !== before;
}

export async function main(env = process.env) {
  const config = configFromEnv(env);
  const state = await loadState(config.statePath);
  const summary = {
    ok: true, mode: config.mode, requestedMode: config.requestedMode, liveEnabled: config.liveEnabled,
    backfill: config.backfill, at: new Date().toISOString(),
    credentials: {
      telegram: !!config.telegramToken,
      facebook: !!(config.facebookId && config.facebookToken)
    },
    articles: {}, matches: {}, lineups: {}, errors: []
  };
  const context = { config, state, summary };
  let changed = false;
  let articles = [];
  let matches = [];

  try {
    articles = parseBlogFeed(await getJson(config.feed));
    summary.blog = { ok: true, found: articles.length };
  } catch (error) {
    summary.blog = { ok: false, error: String(error.message || error).slice(0, 220) };
    summary.errors.push('blog: ' + summary.blog.error);
  }
  try {
    matches = await fetchMatches(config);
    summary.matchSource = { ok: true, found: matches.length };
  } catch (error) {
    summary.matchSource = { ok: false, error: String(error.message || error).slice(0, 220) };
    summary.errors.push('matches: ' + summary.matchSource.error);
  }

  const detailsCache = new Map();
  const getDetails = id => {
    if (!detailsCache.has(id)) {
      detailsCache.set(id, getJson(config.worker + '/?type=details&matchId=' + encodeURIComponent(id) + '&t=' + Date.now()));
    }
    return detailsCache.get(id);
  };

  if (articles.length) {
    for (const channel of ['telegram', 'facebook']) {
      try { changed = await syncArticleChannel(channel, articles, context) || changed; }
      catch (error) { summary.errors.push(channel + ' articles: ' + String(error.message || error).slice(0, 180)); }
    }
  }
  if (matches.length) {
    try { changed = await syncMatchAlerts(matches, getDetails, context) || changed; }
    catch (error) { summary.errors.push('match alerts: ' + String(error.message || error).slice(0, 180)); }
    try { changed = await syncLineups(matches, getDetails, context) || changed; }
    catch (error) { summary.errors.push('lineups: ' + String(error.message || error).slice(0, 180)); }
  }

  if (config.mode === 'run') changed = pruneState(state) || changed;
  if (changed && config.mode === 'run') await saveState(config.statePath, state);
  summary.stateSaved = changed && config.mode === 'run';
  summary.ok = summary.errors.length === 0 &&
    !Object.values(summary.articles).some(item => item.failed) &&
    !summary.matches.failed && !summary.lineups.failed;
  console.log(JSON.stringify(summary, null, 2));
  if (!summary.ok) process.exitCode = 1;
  return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error('KOROVA SOCIAL FAILED:', error?.stack || error);
    process.exitCode = 1;
  });
}
