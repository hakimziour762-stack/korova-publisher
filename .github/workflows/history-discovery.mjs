#!/usr/bin/env node
/**
 * Discover new History subjects from official publishers' own sitemaps.
 * No search engine, encyclopedia, or model-generated fact is used here:
 * the sitemap supplies candidates and the normal article builder still has
 * to prove two usable official sources and three verified relevant images.
 */
import { entityKey } from "./history-articles.mjs";

const FIFA_INDEX = "https://inside.fifa.com/sitemaps/sitemapindex";
const UEFA_INDEX = "https://www.uefa.com/sitemap/news/index.xml";
const CAF_SEARCH = "https://www.cafonline.com/umbraco/api/Search/Search";
const CAF_PROBES = Object.freeze(["history", "legend", "anniversary", "classic", "coach", "manager", "tactician", "club", "club history", "remembering", "farewell", "air disaster", "plane crash", "stadium tragedy", "football war"]);
const CAF_ENTITY_PROBES = Object.freeze(["Mazembe", "Pirates", "Kaizer Chiefs", "FUS Rabat", "USM Alger", "Pyramids", "Raja", "Wydad", "Esperance", "Sundowns", "Simba", "Yanga", "Berkane", "Hossam Hassan", "Kwesi Appiah", "Lamine Ndiaye", "Mosimane"]);
const UEFA_SECTIONS = /(?:uefachampionsleague|uefaeuropaleague|uefanationsleague|uefasupercup|womenschampionsleague|womenseuro|uefaeuro|euro2020|euro2024)\.xml$/i;
const OFFICIAL_HOST = /^(?:inside\.fifa\.com|www\.inside\.fifa\.com|www\.uefa\.com|uefa\.com|www\.cafonline\.com|cafonline\.com)$/i;
const HISTORY_MARK = /history|historic|legend|classic|greatest|remember|anniversary|obituary|tribute|profile|vintage|retro|archive|rewind|throwback|golden[ -]generation|century|farewell|legacy|memory|memories|pioneer|icon|story|record|immortal|hero|tragedy|disaster|scandal/i;
const HISTORY_STRONG = /history|historic|legend|classic|greatest|remember|anniversary|obituary|tribute|vintage|retro|archive|rewind|throwback|golden[ -]generation|century|farewell|pioneer|immortal|tragedy|disaster|scandal/i;
const CURRENT_OR_ADMIN = /tickets?|fixtures?|matchday|squads?|line[ -]?ups?|qualification|qualifiers?|preliminary|draw(?:ing)?|president|infantino|council|disciplinary|volunteer|sustainability|financial|ranking|vote|voting|media[ -]release|calendar|workshop|partnership|sponsor|broadcast|fifa[ -]plus|refereeing|laws[ -]of[ -]the[ -]game/i;
const NOT_RETROSPECTIVE = /make(?:[ -][a-z0-9]+){0,3}[ -]history|making[ -]history|history[ -]making|history[ -]in[ -]the[ -]making|history[ -]beckons|history[ -]up[ -]for[ -]grabs|history[ -]on[ -]the[ -]line|close[ -]in[ -]on[ -]history|set[ -]to[ -]make[ -]history|crash[ -]out|crash[ -]course/i;
const HARD_EXCLUDE = /podcast|esports|fifae|eworld|gaming|prizes?|rankings?|high[ -]profile|friendly|inaugurat|set[ -]to[ -]play|will[ -](?:play|host)|preview|build[ -]up|kicks?[ -]off|countdown|one[ -]year[ -]to[ -]go|fifa[ -]forward|prepare|preparation|belgium[ -]test|squads?|fixtures?|matchday|qualification|qualifiers?|preliminary|days?[ -]to[ -]go|road[ -]to|campaign|key[ -]players|what['’]s[ -]next|first[ -]leg|semi[s]?|final[ -]four|progress/i;
// These describe packaging or intent, not the player, club or historical event.
const NON_IDENTITY = new Set(`beckons beckon savoured savor savored chapter written write writes rewriting video vault creates create created takes taking took place made make makes making seeks seek seeking eyes eye eyeing looks looking outlook pride scored scores opening favourites favorites target campaign immortal immortality historic historically pioneers pioneering tribute tributes report remarks quotes says discusses ahead former statement challenge talk walks walk`.split(/\s+/));
const PREVIEW_OR_COLLECTION = /video[ -]+vault|walk[ -]+the[ -]+talk|(?:eye(?:s|ing)?|seek(?:s|ing)?|look(?:s|ing)?|aim(?:s|ing)?|hop(?:e|es|ing))(?:(?:[ -]+(?:to|their|his|her|our|own|make|write|create|rewrite))){0,6}[ -]+history|can[ -]+(?:create|make)[ -]+(?:(?:our|their|own)[ -]+)*history|(?:immortality|a[ -]+new[ -]+chapter)[ -]+beckons/i;
const COACH_MARK = /coach|manager|tactician|coaching|dugout|trainer|technical[ -]director|head[ -]coach/i;
const COACH_TITLE_MARK = /coach|manager|tactician|dugout|trainer|technical[ -]director|head[ -]coach/i;
const COACH_DESCRIPTION_MARK = /\b(?:head[ -]coach|coach|manager|tactician|coaching[ -]career)\b/i;
const COACH_SUPPORT_MARK = /coach|manager|tactician|profile|career|appointed|appointment|replaces|part[ -]ways|contract|know[ -]the[ -]coach|from[ -]late[ -]start/i;
const PLAYER_MARK = /classic[ -]player|player|striker|goalkeeper|midfielder|defender|forward|winger|playmaker|captain|scorer|goal[ -]king|golden[ -]boot|ballon[ -]d|legend|icon|star|hero|farewell|retir|passes[ -]away|obituary/i;
const TOURNAMENT_MARK = /world[ -]?cup|champions[ -]?league|europa[ -]?league|european[ -]?cup|uefa[ -]?euro|\beuro[ -]?\d{2,4}\b|copa[ -]?america|africa[ -]?cup|afcon|tournament|championship|competition|confederations[ -]?cup|club[ -]?world[ -]?cup|olympic/i;
const CLUB_MARK = /club[ -]?facts|club[ -]?history|football[ -]?club|(?:^|[-/\s])fc(?:[-/\s]|$)|\bclubs?\b|real[ -]madrid|barcelona|liverpool|ajax|bayern|manchester[ -](?:united|city)|juventus|inter|milan|benfica|porto|celtic|arsenal|chelsea|tottenham|roma|lazio|napoli|sevilla|villarreal|atletico|dortmund|paris[ -]saint|river[ -]plate|boca|flamengo|palmeiras|santos|al[ -]ahly|zamalek|es[ -]setif|mouloudia|kabylie|sundowns|widad|raja|esperance|mazembe|horoya|simba|yanga|orlando|kaizer|chiefs|pirates/i;
const DATABASE_PAGE = /\/history\/(?:clubs?|teams?|players?|rankings?|h2h|video|winners|seasons)(?:\/|$)/i;
const CLUB_HISTORY_MARK = /club(?:['’]s)?[ -]history|history[ -]of[ -](?:the[ -])?club/i;
const SHORT_ENTITY_TOKENS = new Set(["fus", "usm", "tp"]);
const COLLECTIVE_PLAYER_EVENT = /(?:^|\b)(?:fifa[ -]+legends(?:[ -]+(?:bring|visit|meet|join|take|gather))|legends[ -]+in[ -]+[^:]{1,80}[ -]+discuss|legends[ -]+(?:gather|meet|visit|discuss))(?:\b|$)/i;
const STRONG_PLAYER_MARK = /goalkeeper|striker|midfielder|defender|forward|winger|playmaker|captain|scorer|greatest[ -]goal|goal[ -]scorer|retirement|retired|his[ -]career|her[ -]career|he[ -](?:scored|played|made|became)|she[ -](?:scored|played|made|became)/i;
const MATCH_STORY_MARK = /comeback|superclasico|agony|ecstasy|rebound|thriller|thrilling|match|final|beat|clash|showdown|against|derby|rivals|face|wins?|won|victory|defeat|draw|triumph|opening[ -]day|group[ -]stage|goals[ -]scored|v[ -]|\bvs\b/i;
const COMPILATION_MARK = /greatest[ -]goals\b|best[ -]goals\b|goals[ -]of[ -]the|top[ -]goals\b|goal[ -]compilation/i;
const CLUB_RETROSPECTIVE_MARK = /history|anniversary|century|legacy|origins|evolution|records?/i;
const PERSON_ACTION_MARK = /^[a-z0-9à-ÿ]+[ -](?:writes|makes|says|reveals|reflects|remembers|turns|returns|scores)\b/i;
const EXCEPTIONAL_MARK = /hillsborough|heysel|superga|calciopoli|football[ -]war|war[ -]football|air[ -](?:disaster|tragedy|crash)|plane[ -]crash|stadium[ -](?:disaster|tragedy)|(?:disaster|tragedy)[ -](?:victims?|deaths?)|flowers[ -]manchester/i;
const STOP_WORDS = new Set(`about after again against all also and are because been before being between both but can could did does down during each few for from further had has have having her here hers herself him himself his how into its itself just more most other our ours ourselves out over own same she should some such than that the their theirs them themselves then there these they this those through too under until very was were what when where which while who whom why with would you your yours yourself yourselves
football soccer fifa uefa caf world cup champion champions league final finals match matches team teams player players coach coaches history historic historical legend legendary classic greatest story stories record records profile profiles icon iconic hero heroes game games season seasons year years official news article articles read more video videos photo photos gallery galleries tournament tournaments competition competitions championship championships international national association associations fifas uefas inside http https com www newsid html live editor pick picks day days time times first second third best top new latest former former's world’s world’s
africa african europe european europa america american asia asian mens womens women men under senior fifa+ fifa-world-cup uefa-champions-league uefachampionsleague uefaeuropaleague uefaeuro uefaconferenceleague cafonline clubs club players coaches tournaments competitions classics classic legends legend teams team history historic story stories record records profile profiles icon iconic hero heroes tragedy tragedies disaster disasters scandal scandals farewell memory memories legacy pioneer pioneers pioneering greatest century tribute tributes obituary obituaries remember remembering anniversary vintage retro archive rewind throwback immortal fare thee well fond created writes write seeking making eyeing stage biggest holder holders bury fairytale spurs statement president infantino victims victim stadium pays conveys condolences condolence families family visit visits occurred stampede crashed carrying painful shocked darkest moment remains till tuesday april entire coast qualifier qualifying fans people lives deceased report receives homes home support safety overhaul plane motsepe release trag visited gianni celebrate chapter wednesday march become became returns return shot aims glory glories revive close plans proud state university moscow finalists living headline launches strategy conference knockouts finally took pharaohs rewriting ghanaian amid connecting eagerly alight anticipated fixtures calendar saturday secured winning place unaf ways part giants beautiful exclusive unveiled`.split(/\s+/).filter(Boolean));

function decodeXml(value) {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return String(value || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]+);/gi, (all, entity) => {
    if (named[entity.toLowerCase()]) return named[entity.toLowerCase()];
    const hex = entity[1]?.toLowerCase() === "x";
    const number = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (!Number.isFinite(number) || number < 0 || number > 0x10ffff) return all;
    try { return String.fromCodePoint(number); } catch { return all; }
  }).trim();
}

function canonicalUrl(value, officialOnly = true) {
  try {
    const url = new URL(decodeXml(value));
    if (officialOnly && !OFFICIAL_HOST.test(url.hostname)) return "";
    if (!/^https?:$/.test(url.protocol)) return "";
    url.protocol = "https:";
    if (url.hostname.toLowerCase() === "www.inside.fifa.com") url.hostname = "inside.fifa.com";
    if (url.hostname.toLowerCase() === "uefa.com") url.hostname = "www.uefa.com";
    if (url.hostname.toLowerCase() === "cafonline.com") url.hostname = "www.cafonline.com";
    url.hash = "";
    return url.href.replace(/\/$/, "");
  } catch { return ""; }
}

function publisherOf(url) {
  if (/fifa\.com/i.test(url)) return "FIFA";
  if (/cafonline\.com/i.test(url)) return "CAF";
  return "UEFA";
}

function lastPathPart(url) {
  try {
    const part = new URL(url).pathname.split("/").filter(Boolean).pop() || "";
    return decodeURIComponent(part).replace(/\.html?$/i, "");
  } catch { return ""; }
}

function slugTitle(url) {
  let value = lastPathPart(url)
    .replace(/^[a-z0-9-]+--/i, "")
    .replace(/-(?:\d{5,}|[a-z]\d{5,})$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  value = value.replace(/^(?:in profile|club facts|legendary moments|classic player)\s*[:\-]?\s*/i, "").trim();
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "Official football history";
}

function cleanTitle(value, url) {
  const title = decodeXml(value).replace(/\s+/g, " ").trim();
  const result = title || slugTitle(url);
  return result.replace(/^(?:live\s+)?(?:in profile|club facts|legendary moments|classic player)\s*[:\-]?\s*/i, "").trim().slice(0, 150);
}

function arabicTitle(entry) {
  if (!entry.arabicUrl) return "";
  try {
    const value = decodeURIComponent(lastPathPart(entry.arabicUrl)).replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
    if (!/[\u0600-\u06ff]/.test(value) || value.length < 4 || value.length > 105) return "";
    return value;
  } catch { return ""; }
}

function folded(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function tokensFromText(value) {
  return new Set(folded(value).replace(/[^a-z0-9]+/g, " ").split(/\s+/).filter(token => (token.length >= 4 || /^\d{4}$/.test(token) || SHORT_ENTITY_TOKENS.has(token)) && !STOP_WORDS.has(token) && !/^\d{5,}$/.test(token) && !/^[0-9a-f]{8,}$/.test(token) && !/^\d+(?:st|nd|rd|th)$/.test(token) && (!/^\d+$/.test(token) || /^(?:18|19|20)\d{2}$/.test(token))));
}
function urlTokensOf(entry) {
  return tokensFromText(entry.url);
}
function tokensOf(entry) {
  /* The URL supplies the stable entity anchor. CAF's official snippet can
     add a date/place for exceptional cross-source matching, but its verbs
     must not outrank the club/person in the URL. */
  const tokens = urlTokensOf(entry);
  if (entry.publisher === "CAF") for (const token of tokensFromText(entry.description || "")) tokens.add(token);
  return tokens;
}

export function typeOf(entry) {
  const titleText = folded(`${entry.url} ${entry.englishTitle} ${entry.title}`);
  const text = folded(`${titleText} ${entry.description || ""}`);
  if (EXCEPTIONAL_MARK.test(text)) return "قصة";
  if (/\/history\/clubs?\//i.test(titleText)) return "نادي";
  if (/\/history\/teams?\//i.test(titleText)) return "قصة";
  if (/\/history\/players?\//i.test(titleText)) return "لاعب";
  if (COLLECTIVE_PLAYER_EVENT.test(titleText)) return "قصة";
  const descriptionText = folded(entry.description || "");
  if (COACH_TITLE_MARK.test(titleText) || (COACH_DESCRIPTION_MARK.test(descriptionText) && !/coaches[ -](?:conference|symposium)|players[ -]and[ -]coaches/i.test(descriptionText))) return "مدرب";
  if (COMPILATION_MARK.test(titleText)) return "قصة";
  if (STRONG_PLAYER_MARK.test(text) || /^[^:]{2,60}:\s*(?:i|my|me|we)\b/i.test(entry.title || "")) return "لاعب";
  if (/team[ -]profile|tournament[ -]profile|everything[ -]you[ -]need[ -]to[ -]know/i.test(titleText)) return "قصة";
  if (PERSON_ACTION_MARK.test(entry.title || "")) return "لاعب";
  if (/farewell|bid[s]?\b/i.test(titleText) && CLUB_MARK.test(titleText) && !/history|anniversary|century|legacy/i.test(titleText)) return "قصة";
  if (CLUB_MARK.test(titleText) && CLUB_RETROSPECTIVE_MARK.test(titleText) && !/against|comeback|superclasico|agony|ecstasy|rebound|thriller|thrilling|beat|clash|showdown|derby|rivals|wins?|won|victory|defeat|draw|triumph|celebration[ -]match|match[ -]at|match[ -]report|\bvs\b/i.test(titleText)) return "نادي";
  if (MATCH_STORY_MARK.test(titleText) && !CLUB_HISTORY_MARK.test(titleText) && !/years[ -]of/i.test(titleText)) return "قصة";
  if (CLUB_HISTORY_MARK.test(titleText)) return "نادي";
  if (CLUB_MARK.test(titleText) && !TOURNAMENT_MARK.test(titleText)) return "نادي";
  if (PLAYER_MARK.test(text)) return "لاعب";
  if (TOURNAMENT_MARK.test(text)) return "بطولة";
  if (CLUB_MARK.test(text)) return "نادي";
  return "قصة";
}

function isExceptional(entry) {
  return EXCEPTIONAL_MARK.test(folded(`${entry.url} ${entry.englishTitle} ${entry.title} ${entry.description || ""}`));
}

export function scoreOf(entry) {
  const text = folded(`${entry.url} ${entry.englishTitle} ${entry.title} ${entry.keywords}`);
  if (!HISTORY_MARK.test(text) || NOT_RETROSPECTIVE.test(text) || PREVIEW_OR_COLLECTION.test(text) || HARD_EXCLUDE.test(text)) return 0;
  if (/president|infantino|partnership|member[ -]associations|unodc/i.test(text) && !/tribute|anniversary|remember|obituary|disaster|tragedy/i.test(text)) return 0;
  if (CURRENT_OR_ADMIN.test(text) && !HISTORY_STRONG.test(text)) return 0;
  let score = 0;
  if (/history|historic/i.test(text)) score += 4;
  if (/legend|classic|greatest|icon|profile/i.test(text)) score += 3;
  if (/remember|anniversary|obituary|tribute|vintage|retro|archive|rewind|throwback|farewell|pioneer|immortal|tragedy|disaster|scandal/i.test(text)) score += 5;
  if (/story|memory|memories|legacy|record|golden[ -]generation|century/i.test(text)) score += 2;
  if (CURRENT_OR_ADMIN.test(text)) score -= 3;
  if (isExceptional(entry)) score += 5;
  return Math.max(0, score);
}

function categoryMatches(entry, category) {
  const type = typeOf(entry);
  if (category.id === "exceptional") return type === "قصة" && isExceptional(entry);
  if (category.id === "strange") return type === "قصة" && !isExceptional(entry);
  if (category.id === "clubs") return type === "نادي";
  if (category.id === "tournaments") return type === "بطولة";
  if (category.id === "players") return type === "لاعب";
  if (category.id === "coaches") return type === "مدرب";
  return false;
}

export function parseDiscoverySitemap(xml) {
  const entries = [];
  for (const match of String(xml || "").matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)) {
    const block = match[1];
    const url = canonicalUrl(block.match(/<loc\b[^>]*>([\s\S]*?)<\/loc>/i)?.[1] || "");
    if (!url) continue;
    /* Keep one canonical FIFA language copy; the Arabic alternate is metadata
       for a stable Arabic label, not a second independent fact source. */
    if (/inside\.fifa\.com\/(?:ar|de|es|fr|it|pt|ja|ko|nl|ru|zh|hi|th|sk|tr|vi|id|fa|he)(?:\/|$)/i.test(url)) continue;
    const attrs = [...block.matchAll(/<xhtml:link\b[^>]*>/gi)].map(x => x[0]);
    const arabic = attrs.find(tag => /hreflang\s*=\s*["']ar["']/i.test(tag));
    const arabicUrl = arabic ? canonicalUrl(arabic.match(/href\s*=\s*["']([^"']+)["']/i)?.[1] || "") : "";
    const title = cleanTitle(block.match(/<news:title\b[^>]*>([\s\S]*?)<\/news:title>/i)?.[1] || "", url);
    const entry = {
      url,
      title,
      englishTitle: title,
      arabicUrl,
      keywords: decodeXml(block.match(/<news:keywords\b[^>]*>([\s\S]*?)<\/news:keywords>/i)?.[1] || ""),
      description: "",
      lastmod: decodeXml(block.match(/<lastmod\b[^>]*>([\s\S]*?)<\/lastmod>/i)?.[1] || block.match(/<news:publication_date\b[^>]*>([\s\S]*?)<\/news:publication_date>/i)?.[1] || ""),
      publisher: publisherOf(url),
      score: 0,
      tokens: new Set(),
    };
    entry.score = scoreOf(entry);
    entry.tokens = tokensOf(entry);
    entries.push(entry);
  }
  return entries;
}

export function parseCafSearch(text) {
  let data;
  try { data = JSON.parse(text); } catch { return []; }
  const entries = [];
  for (const wrapper of data?.items || []) {
    const item = wrapper?.item || wrapper;
    if (!item?.url) continue;
    let url;
    try { url = canonicalUrl(new URL(item.url, "https://www.cafonline.com").href); } catch { continue; }
    if (!url) continue;
    const title = cleanTitle(item.title || item.shortTitle || "", url);
    const entry = {
      url, title, englishTitle: title, arabicUrl: "",
      keywords: Array.isArray(item.tags) ? item.tags.join(" ") : "",
      description: decodeXml(String(item.description || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").slice(0, 2500),
      lastmod: String(item.date || ""), publisher: "CAF", score: 0, tokens: new Set(),
    };
    entry.score = scoreOf(entry);
    entry.tokens = tokensOf(entry);
    entries.push(entry);
  }
  return entries;
}

function sitemapLocations(xml, kind) {
  const rx = kind === "fifa" ? /\/sitemaps\/articles\/\d+$/i : UEFA_SECTIONS;
  return [...String(xml || "").matchAll(/<sitemap\b[^>]*>[\s\S]*?<loc\b[^>]*>([\s\S]*?)<\/loc>[\s\S]*?<\/sitemap>/gi)]
    .map(match => canonicalUrl(match[1])).filter(url => url && rx.test(url));
}

async function defaultFetchText(url, options = {}) {
  const response = await fetch(url, {
    headers: { "User-Agent": "KorovaHistoryDiscovery/1.0", Accept: "application/json,application/xml,text/xml,text/html;q=0.9" },
    signal: AbortSignal.timeout(options.timeoutMs || 45_000),
  });
  const text = await response.text();
  if (!response.ok) {
    const error = new Error(`DISCOVERY_HTTP_${response.status}: ${url}`);
    error.status = response.status;
    throw error;
  }
  return text;
}

async function mapLimit(values, limit, worker) {
  const output = new Array(values.length);
  let cursor = 0;
  async function run() {
    while (cursor < values.length) {
      const index = cursor++;
      try { output[index] = await worker(values[index]); }
      catch (error) { output[index] = { error }; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, values.length) }, run));
  return output;
}

export async function loadEntries(options) {
  const fetchText = options.fetchText || defaultFetchText;
  const indexes = await mapLimit([FIFA_INDEX, UEFA_INDEX], 2, async url => ({ url, text: await fetchText(url) }));
  const maps = [];
  const errors = [];
  for (const result of indexes) {
    if (result?.error) { errors.push(String(result.error.message || result.error)); continue; }
    const kind = /fifa\.com/i.test(result.url) ? "fifa" : "uefa";
    const found = sitemapLocations(result.text, kind);
    /* A changed index must not silently become an empty discovery source. */
    if (kind === "fifa" && !found.length) maps.push(...[0, 1, 2, 3].map(i => `https://inside.fifa.com/sitemaps/articles/${i}`));
    else maps.push(...found);
  }
  /* UEFA keeps the deep competition/club archive in the main sitemap,
     while its news sitemap only exposes the latest news items. */
  maps.push("https://www.uefa.com/sitemap.xml");
  const uniqueMaps = [...new Set(maps)];
  if (!uniqueMaps.length) throw new Error(`DISCOVERY_INDEX_UNAVAILABLE: ${errors.join(" | ") || "لا فهارس رسمية"}`);
  const documents = await mapLimit(uniqueMaps, 4, async url => ({ url, text: await fetchText(url) }));
  const entries = [], seen = new Set();
  for (const document of documents) {
    if (document?.error) { errors.push(String(document.error.message || document.error)); continue; }
    for (const entry of parseDiscoverySitemap(document.text)) {
      if (seen.has(entry.url)) continue;
      seen.add(entry.url);
      entries.push(entry);
    }
  }
  const cafUrl = (probe, pageNumber) => `${CAF_SEARCH}?culture=en-GB&itemsPerPage=60&pageNumber=${pageNumber}&searchTerm=${encodeURIComponent(probe)}&contextIds=-1`;
  const cafUrls = [
    ...CAF_PROBES.flatMap(probe => [1, 2].map(pageNumber => cafUrl(probe, pageNumber))),
    ...CAF_ENTITY_PROBES.map(probe => cafUrl(probe, 1)),
  ];
  const cafDocuments = await mapLimit(cafUrls, 4, async url => ({ url, text: await fetchText(url) }));
  for (const document of cafDocuments) {
    if (document?.error) { errors.push(String(document.error.message || document.error)); continue; }
    for (const entry of parseCafSearch(document.text)) {
      if (seen.has(entry.url)) continue;
      seen.add(entry.url);
      entries.push(entry);
    }
  }
  if (!entries.length) throw new Error(`DISCOVERY_EMPTY: ${errors.join(" | ") || "لا مواد رسمية قابلة للاكتشاف"}`);
  return { entries, errors };
}

export function metadataFromHtml(html) {
  const meta = {};
  for (const match of String(html || "").matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = {};
    for (const attr of match[0].matchAll(/([:\w-]+)\s*=\s*["']([^"']*)["']/g)) attrs[attr[1].toLowerCase()] = decodeXml(attr[2]);
    const key = String(attrs.property || attrs.name || "").toLowerCase();
    if (key === "og:title") meta.title = attrs.content || "";
    if (key === "description" || key === "og:description") meta.description = attrs.content || meta.description || "";
  }
  const decoded = decodeXml(html);
  const tagBlock = decoded.match(/"semanticTags"\s*:\s*\[([^\]]{0,3000})\]/i)?.[1] || "";
  meta.tags = [...tagBlock.matchAll(/"((?:\\.|[^"\\])*)"/g)].map(match => match[1].replace(/\\"/g, '"')).filter(Boolean).slice(0, 30);
  return meta;
}

export async function enrichForCategory(entries, category, options, cache) {
  const fetchText = options.metadataFetchText || options.fetchText || defaultFetchText;
  if (!cache.metadata) cache.metadata = new Map();
  const candidates = entries.filter(entry => {
    if (entry.publisher !== "FIFA" || entry.score < 3 || DATABASE_PAGE.test(new URL(entry.url).pathname)) return false;
    const text = folded(`${entry.url} ${entry.title} ${entry.keywords}`);
    if (HARD_EXCLUDE.test(text) || NOT_RETROSPECTIVE.test(text)) return false;
    if (category.id === "clubs") return CLUB_MARK.test(text);
    if (category.id === "coaches") return COACH_MARK.test(text) || /in[ -]profile|legend|tactician|manager/i.test(text);
    if (category.id === "players") return PLAYER_MARK.test(text) || HISTORY_MARK.test(text) || /farewell|retir|obituary|remember/i.test(text);
    if (category.id === "tournaments") return TOURNAMENT_MARK.test(text) || /history|historic|classic|greatest|record/i.test(text);
    return HISTORY_MARK.test(text);
  }).sort((a, b) => (b.score - a.score) || (a.lastmod || "").localeCompare(b.lastmod || "") || a.url.localeCompare(b.url))
    .slice(0, Number(options.metadataLimit || (["players", "tournaments"].includes(category.id) ? 64 : (["clubs", "coaches"].includes(category.id) ? 16 : 12))));
  await mapLimit(candidates, 4, async entry => {
    if (cache.metadata.has(entry.url)) return cache.metadata.get(entry.url);
    const promise = (async () => {
      try {
        const result = await fetchText(entry.url);
        const html = typeof result === "string" ? result : String(result?.html || "");
        const metadata = metadataFromHtml(html);
        if (metadata.title) {
          entry.title = cleanTitle(metadata.title, entry.url);
          entry.englishTitle = entry.title;
        }
        if (metadata.description) entry.description = metadata.description.replace(/\s+/g, " ").slice(0, 2500);
        /* Semantic tags describe the whole FIFA CMS page (including unrelated
           programmes such as FIFA Forward); never let them veto the article's
           own historical URL/title or become entity evidence. */
        if (metadata.tags?.length) entry.semanticTags = metadata.tags;
        entry.score = scoreOf(entry);
        entry.tokens = tokensOf(entry);
      } catch { /* A metadata failure leaves the conservative URL heuristic intact. */ }
    })();
    cache.metadata.set(entry.url, promise);
    return promise;
  });
}

function anchorList(seed, frequency) {
  const sort = (tokens, respectCap = true) => tokens.filter(token => {
    const count = frequency.get(token) || 0;
    return count > 0 && !NON_IDENTITY.has(token) && (!respectCap || count <= Math.max(80, Math.floor(frequency.total * 0.04)));
  }).sort((a, b) => {
    const yearA = /^\d{4}$/.test(a) ? 1 : 0, yearB = /^\d{4}$/.test(b) ? 1 : 0;
    // A token seen only in this headline cannot tie it to a second source.
    // Prefer repeatable non-year anchors without weakening the match gates.
    const singleA = frequency.get(a) < 2 ? 1 : 0, singleB = frequency.get(b) < 2 ? 1 : 0;
    return (singleA - singleB) || (yearA - yearB) || (frequency.get(a) - frequency.get(b)) || (b.length - a.length) || a.localeCompare(b);
  });
  const urlAnchors = sort([...urlTokensOf(seed)], false).filter(token => frequency.get(token) >= 2);
  const urlSet = new Set(urlAnchors);
  const supplemental = isExceptional(seed) ? sort([...seed.tokens].filter(token => !urlSet.has(token))) : [];
  return [...urlAnchors, ...supplemental].slice(0, 5);
}

function regexFor(anchors) {
  const safe = anchors.slice(0, 5).map(token => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return safe.length ? new RegExp(`(?:^|[^a-z0-9])(?:${safe.join("|")})(?=$|[^a-z0-9])`, "i") : undefined;
}

function archivedSupportingPage(entry) {
  const time = Date.parse(entry.lastmod || "");
  return Number.isFinite(time) && Date.now() - time >= 120 * 86_400_000;
}

export function relatedEntries(seed, entries, frequency) {
  const anchors = anchorList(seed, frequency);
  const identities = anchors.filter(anchor => !/^\d{4}$/.test(anchor));
  if (!identities.length) return { anchors: [], related: [] };
  const primary = identities[0];
  const related = [];
  const seedType = typeOf(seed);
  const exceptional = isExceptional(seed);
  for (const entry of entries) {
    if (entry.url === seed.url || PREVIEW_OR_COLLECTION.test(`${entry.url} ${entry.title}`) || DATABASE_PAGE.test(new URL(entry.url).pathname) || NOT_RETROSPECTIVE.test(folded(`${entry.url} ${entry.title}`)) || HARD_EXCLUDE.test(folded(`${entry.url} ${entry.title} ${entry.keywords}`))) continue;
    const matchingTokens = exceptional ? entry.tokens : urlTokensOf(entry);
    const shared = anchors.filter(anchor => matchingTokens.has(anchor));
    const sharedIdentities = identities.filter(anchor => matchingTokens.has(anchor));
    if (!sharedIdentities.length) continue;
    const corroboratingYear = shared.some(anchor => /^\d{4}$/.test(anchor));
    /* A same-publisher archive item with two independent entity anchors can
       corroborate a retrospective even when its own headline is short. A
       single club/name mention or a zero-history match report cannot. */
    const archiveCorroboration = entry.publisher === seed.publisher && archivedSupportingPage(entry) && shared.length >= 2 &&
      (seedType === "مدرب" ? COACH_SUPPORT_MARK.test(folded(`${entry.url} ${entry.title}`)) : entry.score > 0);
    if (entry.score < 3 && !archiveCorroboration) continue;
    /* A disaster may be described with different words by two official
       publishers. A shared place/date plus the same exceptional context is
       stronger than rejecting the cross-source corroboration outright. */
    const exceptionalPair = exceptional && isExceptional(entry) && shared.some(token => !/^\d{4}$/.test(token) && !["plane", "crash", "crashed", "stadium", "victims", "disaster", "tragedy"].includes(token));
    if (exceptional && !isExceptional(entry) && shared.length < 2) continue;
    if (!shared.includes(primary) && !exceptionalPair) continue;
    const required = entry.publisher !== seed.publisher && !exceptionalPair
      ? 2
      : (anchors.length > 1 ? 2 : 1);
    if (sharedIdentities.length + Number(corroboratingYear) < required && !exceptionalPair) continue;
    related.push({ entry, shared: shared.length + (exceptionalPair ? 1 : 0), score: entry.score });
  }
  related.sort((a, b) => (b.shared - a.shared) || (b.score - a.score) || a.entry.url.localeCompare(b.entry.url));
  return { anchors, related: [seed, ...related.map(x => x.entry)].slice(0, 6) };
}

function sourceDefinition(entry, include) {
  return {
    publisher: entry.publisher,
    title: entry.title || slugTitle(entry.url),
    url: entry.url,
    factInclude: include,
  };
}

function uniqueName(entry) {
  const arabic = arabicTitle(entry);
  return arabic || entry.title || slugTitle(entry.url);
}

function conciseName(entry) {
  const full = uniqueName(entry);
  const title = String(entry.title || full).replace(/\s+/g, " ").trim();
  const descriptor = `${title} ${entry.url}`;
  if (isExceptional(entry) && /\bzambia\b/i.test(descriptor) && /(?:air|plane)[ -]+(?:disaster|crash)/i.test(descriptor)) return "كارثة طائرة منتخب زامبيا";
  const year = title.match(/\b(?:18|19|20)\d{2}\b/)?.[0] || "";
  if (isExceptional(entry) && year) {
    const place = title.match(/\b(zambia|hillsborough|heysel|superga|munich|olembe|olemb[eé]|guinea)\b/i);
    if (place) return `${place[1].charAt(0).toUpperCase() + place[1].slice(1)} ${year}`;
  }
  const colon = title.match(/^([^:]{3,70}):\s*(.+)$/);
  if (colon) {
    const left = colon[1].trim();
    if (!/^(?:caf|fifa|uefa|totalenergies|exclusive[ -]interview|statement|remembering)\b/i.test(left) && left.length <= 48) return left;
    const right = colon[2].split(/\s+[–—]\s+/)[0].trim();
    if (right && right.length <= 48 && !/^(?:the|a|an)\b/i.test(right)) return right;
  }
  const coach = title.match(/\bcoach\s+([A-Z][\wÀ-ÿ'’-]*(?:\s+[A-Z][\wÀ-ÿ'’-]*){0,3})\s*$/);
  if (coach) return coach[1].trim();
  const cleanEntity = value => value.trim().replace(/['’]+$/, "").replace(/\s+(?:a|the)\s+legend$/i, "").trim();
  const action = title.match(/^(.+?)\s+(?:writes|makes|says|reveals|reflects|remembers|turns|returns|scores|bids?)\b/i);
  if (action && cleanEntity(action[1]).length > 2 && cleanEntity(action[1]).length <= 48) return cleanEntity(action[1]);
  const club = title.match(/^(.+?)(?:['’](?:s)?)\s+(?:history|legacy|career|anniversary)\b/i);
  if (club && cleanEntity(club[1]).length > 3 && !/^(?:the|a|an)$/i.test(cleanEntity(club[1]))) return cleanEntity(club[1]);
  const remembering = title.match(/^remembering\s+([^:–—]+)/i);
  if (remembering) return cleanEntity(remembering[1]);
  const legendary = title.match(/\blegendary\s+([A-Z][\wÀ-ÿ'’-]+)/);
  if (legendary && !/^(?:coach|player|team|club)$/i.test(legendary[1])) return legendary[1];
  return full;
}

function knownEntityHaystacks(topics) {
  return (topics || []).map(topic => folded([
    topic?.name, ...(topic?.aliases || []),
    ...(topic?.officialSources || []).flatMap(source => [source?.title, source?.url]),
  ].filter(Boolean).join(" ")));
}

function hasStandaloneToken(text, token) {
  if (!text || !token) return false;
  const safe = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9])${safe}(?:[^a-z0-9]|$)`, "i").test(text);
}

/**
 * Return source-backed candidates only. The returned topics are deliberately
 * not accepted articles yet: buildDailyArticle performs the independent fact
 * and image gates for every one of them.
 */
export async function discoverOfficialTopics({ category, cache = {}, excludeKeys = new Set(), excludeNames = new Set(), excludeTerms = new Set(), knownNames = new Set(), knownSources = new Set(), knownTopics = [], limit = 16, ...options } = {}) {
  if (!category?.id) throw new Error("DISCOVERY_CATEGORY_REQUIRED");
  if (!cache.entriesPromise) cache.entriesPromise = loadEntries(options);
  const { entries } = await cache.entriesPromise;
  await enrichForCategory(entries, category, options, cache);
  const frequency = new Map();
  for (const entry of entries) for (const token of entry.tokens) frequency.set(token, (frequency.get(token) || 0) + 1);
  frequency.total = entries.length;
  const registeredSources = new Set([...knownSources].map(value => canonicalUrl(value, false)).filter(Boolean));
  const seeds = entries.filter(entry => {
    const genericPage = /\/history(?:\/(?:clubs?|players?|teams?|video|winners|rankings|h2h|seasons|finals|classics?|legends?))?$/i.test(new URL(entry.url).pathname) || /^(?:history|clubs?|players?|teams?|video|winners|rankings|h2h|seasons|finals|classics?|legends?)$/i.test(entry.title);
    return entry.score >= 3 && !COLLECTIVE_PLAYER_EVENT.test(`${entry.url} ${entry.title}`) && !genericPage && !DATABASE_PAGE.test(new URL(entry.url).pathname) && categoryMatches(entry, category) && !registeredSources.has(entry.url) && !excludeKeys.has(entry.url);
  }).sort((a, b) => (b.score - a.score) || (a.lastmod || "").localeCompare(b.lastmod || "") || a.url.localeCompare(b.url));
  const topics = [], seenNames = new Set(), seenFamilies = new Set(), seenAnchors = new Set();
  const knownEntities = knownEntityHaystacks(knownTopics);
  for (const seed of seeds) {
    if (topics.length >= limit) break;
    const { anchors, related } = relatedEntries(seed, entries, frequency);
    if (related.length < 2 || !anchors.length) continue;
    /* The primary URL anchor identifies the entity even when a new headline
       differs from the old one. Do not rediscover an already registered or
       published subject under a fresh title. */
    if (anchors.some(anchor => !/^\d{4}$/.test(anchor) && excludeTerms.has(anchor)) || knownEntities.some(text => hasStandaloneToken(text, anchors[0]))) continue;
    const family = anchors.slice(0, 2).join("|");
    const identityAnchors = anchors.filter(anchor => !/^\d{4}$/.test(anchor));
    if (seenFamilies.has(family) || identityAnchors.some(anchor => seenAnchors.has(anchor))) continue;
    const officialTitle = uniqueName(seed);
    const name = conciseName(seed);
    const nameKey = entityKey(name);
    if (!nameKey || seenNames.has(nameKey) || excludeNames.has(nameKey) || knownNames.has(nameKey) || knownNames.has(entityKey(officialTitle))) continue;
    const include = regexFor(anchors.filter(anchor => !/^\d{4}$/.test(anchor)));
    if (!include) continue;
    const type = typeOf(seed);
    const topic = {
      name,
      type,
      englishName: officialTitle,
      officialTitle,
      discoveryKey: seed.url,
      discovered: true,
      exceptional: isExceptional(seed),
      imageInclude: include,
      officialSources: related.map(entry => sourceDefinition(entry, include)),
      discoveryAnchors: anchors.slice(0, 5),
    };
    seenFamilies.add(family);
    identityAnchors.forEach(anchor => seenAnchors.add(anchor));
    seenNames.add(nameKey);
    topics.push(topic);
  }
  return topics;
}

export const DISCOVERY_INDEX_URLS = Object.freeze([FIFA_INDEX, UEFA_INDEX]);
