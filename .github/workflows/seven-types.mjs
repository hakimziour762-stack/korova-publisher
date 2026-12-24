#!/usr/bin/env node
/**
 * KOROVA — seven editorial series, official-source first, no fixed word count.
 * One article per type per day; existing Beyond Football extras remain intact.
 */
import { writeFile } from 'node:fs/promises';
import { algeriaAfconKey, comparisonKey, comparisonTitleKey, editorialMarker } from "./editorial-topic-keys.mjs";
import { comparisonPool, comparisonPoolLabels, comparisonPoolPairs, comparisonSourceFits } from './seven-comparison-pool.mjs';
import { MEDIA_FEEDS, CLUB_INDEX, newsUrl, clubIndexEntries, clubCandidateTitle, rejectNewsShape, parseOfficialClubArticle } from './seven-news-sources.mjs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const CONTENT_TYPES = Object.freeze([
  { id: 'tactical_secrets', number: 1, label: 'أسرار التكتيك', series: 'KOROVA TACTICS', owner: 'seven-types', accent: '#e7aa20', brief: 'اشرح التنظيم وبناء اللعب والضغط والتحولات ونقاط القوة والثغرات. لا تستنتج أسلوبًا من لقطة منفردة؛ اربط الاستنتاج بمبدأ أو مشهد موثق.' },
  { id: 'historical_comparisons', number: 2, label: 'المقارنات التاريخية', series: 'KOROVA COMPARISONS', owner: 'seven-types', accent: '#8fc5ff', brief: 'قارن بالمعايير نفسها: الدور، الفترة، الأرقام، الألقاب، التأثير والمباريات الكبرى. افصل أفضل فترة عن الإجمالي ولا تجعلها تصويتًا.' },
  { id: 'transfer_analysis', number: 3, label: 'كواليس الانتقالات', series: 'KOROVA TRANSFER ROOM', owner: 'seven-types', accent: '#72d6a0', brief: 'ابدأ بحالة الخبر: رسمي أو مفاوضات أو تقرير إعلامي. حلل الدور والملاءمة والمنافسة والمخاطر، ولا تضف عقدًا أو رسمًا أو تأكيدًا غير منشور.' },
  { id: 'unforgettable_stories', number: 4, label: 'قصص لا تُنسى', series: 'KOROVA LEGENDS', owner: 'seven-types', accent: '#f0a36c', brief: 'ابنِ القصة بالسياق والرهان والظروف واللحظات المفصلية والقرارات والنهاية والأثر التاريخي. لا تسرد الأهداف وحدها ولا تضف ردود فعل غير موثقة.' },
  { id: 'algerian_memory', number: 5, label: 'ذاكرة الكرة الجزائرية', series: 'KOROVA DZ HISTORY', owner: 'seven-types', accent: '#69c788', brief: 'اربط الواقعة بهوية الكرة الجزائرية ومسار المنتخب أو النادي، مع سياقها ونتائجها وأثرها. ميّز الواقعة الرسمية عن القراءة التحريرية.' },
  { id: 'numbers_tell', number: 6, label: 'الأرقام تحكي', series: 'KOROVA DATA LAB', owner: 'seven-types-numbers-auto', accent: '#b69ae7', brief: 'الأرقام والأحداث من Worker الموقع فقط، مع تعريف المؤشر والعينة والمصدر والاستنتاج المنفصل عن الرقم.' },
  { id: 'future_talents', number: 7, label: 'مواهب المستقبل', series: 'KOROVA SCOUTING', owner: 'seven-types', accent: '#f1d36a', brief: 'العمر والنادي والمركز والدقائق والمهارات فقط إذا وردت بالمصدر. ناقش القوة والتطور والدور الممكن، ولا تقدم النجومية المستقبلية كحقيقة.' },
]);
export const AUTOMATED_TYPE_IDS = Object.freeze(CONTENT_TYPES.filter(x => x.owner === 'seven-types').map(x => x.id));
export const DAILY_TYPE_IDS = Object.freeze(CONTENT_TYPES.map(x => x.id));

const FTC = 'https://www.fifatrainingcentre.com';
const CAF = 'https://www.cafonline.com';
export const CURATED_TOPICS = {
  tactical_secrets: [
    { id: 'high-press', title: 'أسرار التكتيك: كيف يعمل الضغط العالي الجماعي؟', topic: 'الضغط العالي وتوقيته ومحفزاته', sources: [
      { title: 'FIFA Training Centre — High pressing the goal kick', url: `${FTC}/en/game/tournaments/fu17wwc/2025/part-2-high-pressing-the-goal-kick.php` },
      { title: 'FIFA Training Centre — The press', url: `${FTC}/en/game/tournaments/olympic-football-tournament/woft/the-press.php` },
    ] },
    { id: 'counter-press', title: 'أسرار التكتيك: كيف تستعيد الكرة فور فقدانها؟', topic: 'الضغط العكسي والتحول الدفاعي', sources: [
      { title: 'FIFA Training Centre — Regaining possession high up the pitch', url: `${FTC}/en/game/game-analysis/transition-to-defending/regaining-possession-high-up-the-pitch.php` },
      { title: 'FIFA Training Centre — Roger Schmidt, part 2', url: `${FTC}/en/practice/training-perspectives/on-the-training-ground-with/roger-schmidt/part-2.php` },
    ] },
    { id: 'pressing-switching', title: 'أسرار التكتيك: كيف يخلق الضغط فرصة من تبديل اللعب؟', topic: 'الضغط وتبديل اللعب والتمركز', sources: [
      { title: 'FIFA Training Centre — Pressing and switching play', url: `${FTC}/en/practice/talent-coach-programme/press-and-regain/3v3-plus-3-possession-game-pressing-and-switching-play.php` },
      { title: 'FIFA Training Centre — Roger Schmidt, part 2', url: `${FTC}/en/practice/training-perspectives/on-the-training-ground-with/roger-schmidt/part-2.php` },
    ] },
    { id:'corners-zonal-vs-player', title:'دفاع الركنيات: متى تحمي المساحة ومتى تتبع اللاعب؟', topic:'مقارنة تنظيم الرقابة الفردية ودفاع المنطقة في الركنيات وفق تحليل FIFA، مع بيان حدود كل اختيار', sources:[{title:'FIFA Training Centre — Defending corners: zonal or player-to-player?',url:`${FTC}/en/game/game-analysis/set-plays/corners/defending-corners-zonal-or-player-to-player.php`}] },
  ],
  historical_comparisons: [
    { id: 'zidane-iniesta-fifa', title: 'زيدان وإنييستا في المونديال: مقارنة بالأدوار واللحظات الحاسمة', topic: 'زيدان وإنييستا في كأس العالم وفق سجلات FIFA', sources: [
      { title: 'FIFA — Maestros’ golden greeting, Zidane', url: 'https://inside.fifa.com/tournaments/mens/worldcup/2006germany/news/maestros-golden-greeting-2880569' },
      { title: 'FIFA — Last glimpse of legends, Iniesta', url: 'https://inside.fifa.com/tournaments/mens/worldcup/2018russia/news/last-glimpse-of-legends-at-russia-2018' },
    ] },
    { id: 'pele-maradona-fifa', title: 'بيليه ومارادونا: مقارنة تاريخية في المسيرة والتأثير', topic: 'بيليه ومارادونا وفق سجلات FIFA', sources: [
      { title: 'FIFA — Behind the World Cup record, Pele', url: 'https://inside.fifa.com/tournaments/mens/worldcup/1958sweden/news/behind-the-world-cup-record-pele' },
      { title: 'FIFA — A tribute to Diego Maradona', url: 'https://inside.fifa.com/news/a-tribute-to-diego-maradona' },
    ] },
    { id: 'messi-mbappe-2022-fifa', title: 'ميسي ومبابي في نهائي 2022: مقارنة بالأرقام والتأثير', topic: 'ميسي ومبابي في النهائي والمونديال نفسهما', sources: [
      { title: 'FIFA — Triumphant Argentina conclude unprecedented World Cup', url: 'https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/triumphant-argentina-conclude-unprecedented-fifa-world-cup' },
      { title: 'FIFA — President reflects on the 2022 final', url: 'https://inside.fifa.com/organisation/president/news/fifa-president-reflects-on-unique-and-perfect-fifa-world-cup-2022-tm-in-qatar' },
    ] },
  ],
  unforgettable_stories: [
    { id: 'brazil-germany-2014', title: 'البرازيل وألمانيا 2014: ما الذي جعل النتيجة صدمة تاريخية؟', topic: 'نصف نهائي مونديال 2014 وسياقه وقراراته ولحظاته المفصلية', sources: [
      { title: 'FIFA — One year on, Germany’s seventh heaven', url: 'https://inside.fifa.com/tournaments/mens/worldcup/2014brazil/news/one-year-on-germany-s-seventh-heaven-2662009' },
      { title: 'FIFA — Ten standout World Cup matches', url: 'https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/ten-standout-world-cup-matches-from-the-past-decade' },
    ] },
    { id: 'argentina-france-2022', title: 'الأرجنتين وفرنسا 2022: قصة نهائي تبدلت فيه كل الحسابات', topic: 'نهائي مونديال 2022 وسياقه ولحظاته الحاسمة', sources: [
      { title: 'FIFA — Triumphant Argentina conclude unprecedented World Cup', url: 'https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/triumphant-argentina-conclude-unprecedented-fifa-world-cup' },
      { title: 'FIFA — President reflects on the 2022 final', url: 'https://inside.fifa.com/organisation/president/news/fifa-president-reflects-on-unique-and-perfect-fifa-world-cup-2022-tm-in-qatar' },
    ] },
    { id: 'uruguay-brazil-1950', title: 'ماراكانازو 1950: كيف صمت الملعب الذي كان ينتظر التتويج؟', topic: 'الأوروغواي والبرازيل في المباراة الحاسمة لمونديال 1950', sources: [
      { title: 'FIFA — AUF celebrates its anniversary and the Maracanazo', url: 'https://inside.fifa.com/en/news/auf-celebrates-120th-anniversary-3069452' },
      { title: 'FIFA — Uruguay and the World Cup story', url: 'https://inside.fifa.com/news/world-first-for-uruguay-2053846' },
    ] },
    { id:'senegal-france-2002-diouf', title:'السنغال وفرنسا: كيف انقلب افتتاح المونديال على حامل اللقب؟', topic:'مباراة السنغال وفرنسا في افتتاح كأس العالم 2002 وفق شهادة الحاج ضيوف المنشورة في FIFA؛ فرّق بين شهادته ووقائع المواجهة', sources:[{title:'FIFA — Diouf recalls Senegal-France 2002',url:'https://inside.fifa.com/news/diouf-interview-senegal-france-2002-fifa-world-cup'}] },
  ],
  algerian_memory: [
    { id: 'algeria-1982', title: 'الجزائر وألمانيا 1982: قصة انتصار غيّر ذاكرة المونديال', topic: 'فوز الجزائر على ألمانيا الغربية في أول مشاركة وسياق التأهل', sources: [
      { title: 'FIFA — Belloumi on Algeria’s great footballing history', url: 'https://inside.fifa.com/news/belloumi-algeria-have-a-great-footballing-history-2847178' },
      { title: 'FIFA — Algeria’s historic achievements and the 1982 win', url: 'https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/6-years-ago-algeria-made-a-historic-achievement-in-the-fifa-world-cup-67-3075901' },
    ] },
    { id: 'algeria-2014', title: 'الجزائر وألمانيا 2014: تفاصيل بلوغ تاريخي وليلة استثنائية', topic: 'الجزائر في مونديال 2014 ومواجهة ألمانيا والأسلوب عالي الإيقاع', sources: [
      { title: 'FIFA — Sweet 16 for history-making Algeria', url: 'https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/6-years-ago-algeria-made-a-historic-achievement-in-the-fifa-world-cup-67-3075901' },
      { title: 'FIFA — Germans reign as Brazil thrills the world', url: 'https://inside.fifa.com/tournaments/mens/worldcup/2014brazil/news/germans-reign-as-brazil-thrills-the-world-2404806' },
    ] },
    { id: 'algeria-2019', title: 'تتويج الجزائر 2019: كيف اكتمل مشوار بطل إفريقيا؟', topic: 'مسار الجزائر وتتويجها بكأس أمم إفريقيا 2019', sources: [
      { title: 'CAF — A year ago, Algeria ruled the continent', url: `${CAF}/caf-africa-cup-of-nations/news/a-year-ago-algeria-ruled-the-continent` },
      { title: 'CAF — Africa Cup of Nations winners and records', url: `${CAF}/afcon2025/news/all-you-need-to-know-about-the-totalenergies-caf-africa-cup-of-nations-morocco-2025/` },
    ] },
    { id:'algeria-first-worldcup-qualification', title:'ليلة التأهل الأول: طريق الجزائر إلى مونديال إسبانيا', topic:'مشوار التصفيات قبل كأس العالم 1982 ودور لخضر بلومي أمام نيجيريا، لا إعادة سرد مباراة ألمانيا في النهائيات', sources:[{title:'FIFA — Belloumi recalls Algeria’s first World Cup qualification',url:'https://inside.fifa.com/news/belloumi-algeria-have-a-great-footballing-history-2847178'}] },
  ],
};
const TRANSFER_RX = /\b(?:transfer|new deal|new contract|signs?|signing|signed|joins?|joined|bid|offer|loan|clause|move|linked|interest|window|fee|agent|free agent)\b/i;
const TALENT_RX = /wonderkid|teenager|teenage|youngsters?|starlet|prospect|academy|under[- ]?21|u[- ]?21|breakthrough|young talents?/i;
// Reject keyword collisions before the model can invent an editorial angle.
const TRANSFER_WRONG_CONTEXT = /football manager|football life|video game|efootball|fantasy football|(?:playoffs?|play[- ]offs?|qualifiers?)\b|promot(?:ion|ed) bid|joining (?:the )?(?:squad|camp)|rights bid/i;
const TRANSFER_CONCRETE = /\b(?:transfer(?:s|red)?|signs?|signing|signed|loan(?:ed)?|release clause|new contract|new deal|contract extension|free agent)\b|\b(?:joins?|joined)\s+(?:[A-Z]|(?:the )?club)|\b(?:bid|offer|talks?|linked)\b.{0,65}\b(?:sign(?:ing)?|striker|midfielder|defender|forward|goalkeeper|winger|player|left.back|right.back)\b/i;
const HISTORY_PREVIEW = /(?:countdown|days? to go|months? to go|look(?:s|ing)? ahead|in search of|will (?:host|face|play)|approach(?:es|ing)|(?:pre.?view|prepare[s]? for)|everything you need to know)/i;
const COMPARISON_OFF_PITCH = /muscular dystrophy|walk the talk|fan (?:meet|visit)|human rights|charity|humanitarian|disability|campaign ambassador|meet and greet/i;
function comparisonLens(entry) {
  const text = archiveText(entry);
  return new Set([...(entryContexts(entry)), ...(/career|record|statistics?|professional goals|goalscorer|appearances/i.test(text) ? ['career-record'] : []), ...(/award|golden boot|ballon d|the best in/i.test(text) ? ['individual-award'] : [])]);
}
export function isMatchGoalAccountingWrong(seed, text) {
  if (seed.id !== 'messi-mbappe-2022-fifa') return false;
  const value = normalizeDigits(text).normalize('NFKD').replace(/\p{M}/gu,'').replace(/[اأإآ]/g,'ا');
  return /ثلاثي[ةه]\s+(?:ليونيل\s+)?ميسي|(?:سجل|احرز|احرزت)\s+(?:ليونيل\s+)?ميسي\s+(?:ثلاث[ةه]?|3)\s*(?:اهداف|هدف)|مبابي\s+(?:سجل\s+)?(?:4|اربعة|اربع)\s*(?:اهداف|هدف)|(?:سجل|احرز)\s+(?:كيليان\s+)?مبابي\s+(?:4|اربعة|اربع)\s*(?:اهداف|هدف)/i.test(value);
}
const NEWS_EXCLUDE = {
  transfer_analysis: /streaming|broadcast|television|tv rights|legal action|manager|head coach|sacked|move (?:clear|top|up)|win at|victory|defeat|draw/i,
  future_talents: /under threat|manager|head coach|sacked|young boys|as a youngster|retired|legend|former/i,
};
const NEWS_RULES = {
  transfer_analysis: { regex: TRANSFER_RX, maxAgeMs: 72 * 3600000, minSourceWords: 220 },
  future_talents: { regex: TALENT_RX, maxAgeMs: 7 * 86400000, minSourceWords: 220 },
};
export function classifyTransferReport(item, { official = false } = {}) {
  const text = `${item?.title || ''} ${item?.description || ''}`;
  if (/\b(?:talks?|negotiations?|negotiating|discussions?|in discussions)\b/i.test(text)) return 'مفاوضات';
  if (official && /\b(?:signs?|signed|joins?|joined|completes?|confirmed|contract)\b/i.test(text)) return 'رسمي';
  return 'تقرير إعلامي';
}
const OFFICIAL_HOSTS = /(?:^|\.)(?:fifa\.com|fifatrainingcentre\.com|uefa\.com|cafonline\.com|faf\.dz)$/i;
const ARCHIVE_TYPES = new Set(['tactical_secrets', 'historical_comparisons', 'unforgettable_stories', 'algerian_memory']);
const TRAINING_INDEXES = [
  `${FTC}/en/`,
  `${FTC}/en/game/the-game.php`,
  `${FTC}/en/game/game-analysis/landing-page-corners.php`,
  `${FTC}/en/game/game-analysis/landing-page-core-principles.php`,
  `${FTC}/en/game/game-analysis/set-plays/set-play-routines/set-play-routines-home.php`,
  `${FTC}/en/game/tournament-observations.php`,
  `${FTC}/en/practice/elite.php`,
  `${FTC}/en/practice/talent_development.php`,
  `${FTC}/en/resources/game-library/index.php`,
];
const FIFA_SITEMAP_INDEX = 'https://inside.fifa.com/sitemaps/sitemapindex';
const CAF_NEWS_API = 'https://www.cafonline.com/umbraco/api/Article/News';
const COMPARISON_PAIRS = [
  ['zidane', 'iniesta'], ['pele', 'maradona'], ['messi', 'mbappe'],
  ['cristiano ronaldo', 'messi'], ['xavi', 'iniesta'], ['ronaldinho', 'zidane'],
  ['neymar', 'mbappe'], ['salah', 'mane'], ['guardiola', 'klopp'],
  ['ancelotti', 'guardiola'], ['mourinho', 'guardiola'], ['ronaldinho', 'neymar'],
];
const ENTITY_LABELS = { zidane: 'زيدان', iniesta: 'إنييستا', pele: 'بيليه', maradona: 'مارادونا', messi: 'ميسي', mbappe: 'مبابي', 'cristiano ronaldo': 'كريستيانو رونالدو', xavi: 'تشافي', ronaldinho: 'رونالدينيو', neymar: 'نيمار', salah: 'صلاح', mane: 'ماني', guardiola: 'غوارديولا', klopp: 'كلوب', ancelotti: 'أنشيلوتي', mourinho: 'مورينيو' };
const COMPARISON_CURATED_KEYS = new Map([
  ['zidane-iniesta-fifa', comparisonKey('zidane','iniesta')],
  ['pele-maradona-fifa', comparisonKey('pele','maradona')],
  ['messi-mbappe-2022-fifa', comparisonKey('messi','mbappe')],
]);
function seedTopicKey(typeId, seed) {
  if (typeId === 'historical_comparisons') return seed.editorialKey || COMPARISON_CURATED_KEYS.get(seed.id) || comparisonTitleKey(seed.title, COMPARISON_PAIRS, ENTITY_LABELS);
  if (typeId === 'algerian_memory' || typeId === 'unforgettable_stories') return algeriaAfconKey(seed.title) || algeriaAfconKey(seed.topic);
  return '';
}
function existingEditorialTopics(posts) {
  const result = new Set();
  for (const post of posts) {
    const previous = editorialMarker(post);
    const content = String(post.content || '');
    const marker = content.match(/KOROVA_CONTENT_KEY:historical_comparisons:([a-z0-9-]+);/)?.[1];
    const comparison = previous.startsWith('comparison:') ? previous : COMPARISON_CURATED_KEYS.get(marker) ||
      ((marker || post.labels?.includes('المقارنات التاريخية')) ? comparisonTitleKey(post.title, [...COMPARISON_PAIRS, ...comparisonPoolPairs], { ...ENTITY_LABELS, ...comparisonPoolLabels }) : '');
    const afcon = previous.startsWith('algeria-afcon:') ? previous : algeriaAfconKey(post.title);
    if (comparison) result.add(comparison);
    if (afcon) result.add(afcon);
  }
  return result;
}
const TACTICAL_RX = /press|possession|build|transition|attack|defen[cs]e|midfield|compact|counter|passing|receiving|movement|space|width|depth|line|block|goal.kick|set.play|corner|scanning|switch|intercept|tackle|position|formation|outplaying|combination|playmaker|number.9/i;
const STORY_CUE_RX = /history|historic|classic|remember|recall|retro|story|greatest|best|legend|icon|anniversary|years?.ago|on.this.day|throwback|magic|miracle|shock|upset|comeback|heartbreak|glory|heroes|memorable|unforgettable|debut|first|final|title|champion/i;
const NON_SPORT_ARCHIVE_RX = /sustainability|benchmarks?|global engagement|broadcast reach|social impact|inclusive|inclusion|brand campaign|legacy programme|commercial|host delegation|host city|infrastructure|human rights|fundraising|sponsors?|women[’']?s|womens|fu17wwc|fwcwwc/i;
const STORY_CONTEXT_RX = /worldcup|world.cup|africa.cup|afcon|champions.league|olympic/i;
const ALGERIAN_RX = /algeria|algerian|madjer|belloumi|belmadi|mahrez|slimani|bougherra|halilhodzic/i;
const ARCHIVE_EXCLUDE_RX = /where.to.watch|tickets?|broadcast|volunteer|referee|draw|squad|fixture|schedule|stadium|fan.park|festival|trophy.tour|newsletter|sign.up|privacy|terms.of.service|landing.page|home\.php|index\.php/i;

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const hash = value => createHash('sha256').update(String(value)).digest('hex').slice(0, 20);
const cleanText = value => String(value ?? '').replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
const wordCount = value => cleanText(value).split(/\s+/).filter(Boolean).length;
const norm = value => cleanText(value).normalize('NFKD').replace(/\p{M}+/gu, '').replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const titleKey = value => norm(value).replace(/\s+/g, '');
const typeOf = id => CONTENT_TYPES.find(x => x.id === id);
const quotaError = error => /429|quota|rate\s*limit/i.test(String(error?.message || error));
const normalizeDigits = value => String(value ?? '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
function numberSet(value) {
  let text = normalizeDigits(value);
  for (let guard = 0; guard < 4; guard++) {
    const compact = text.replace(/(\d)[,\u066C\u202F\u00A0](?=\d{3}(?:\D|$))/g, '$1');
    if (compact === text) break;
    text = compact;
  }
  return new Set((text.match(/\d+(?:[.,]\d+)?/g) || []).map(n => n.replace(',', '.')));
}
const WORD_NUMBERS = Object.freeze({
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  ten: '10', eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16',
  seventeen: '17', eighteen: '18', nineteen: '19', twenty: '20', thirty: '30', forty: '40', fifty: '50',
  sixty: '60', seventy: '70', eighty: '80', ninety: '90', hundred: '100', dozen: '12',
  first: '1', second: '2', third: '3', fourth: '4', fifth: '5', sixth: '6', seventh: '7', eighth: '8',
  ninth: '9', tenth: '10', eleventh: '11', twelfth: '12', once: '1', twice: '2', brace: '2',
});
function sourceNumberSet(value) {
  const nums = numberSet(value);
  const lower = String(value ?? '').toLowerCase();
  for (const match of lower.matchAll(/\b([a-z]+)\b/g)) {
    const mapped = WORD_NUMBERS[match[1]];
    if (mapped) nums.add(mapped);
  }
  if (/\bhat[- ]trick\b/.test(lower)) nums.add('3');
  return nums;
}
function words(value) { return norm(value).split(/\s+/).filter(Boolean); }
function copiedPhrase(source, generated, length = 12) {
  const a = words(source), b = words(generated), phrases = new Set();
  for (let i = 0; i <= a.length - length; i++) phrases.add(a.slice(i, i + length).join(' '));
  for (let i = 0; i <= b.length - length; i++) if (phrases.has(b.slice(i, i + length).join(' '))) return true;
  return false;
}
function blocks(value) {
  const output = [];
  for (const raw of String(value || '').replace(/\r/g, '').split('\n')) {
    const line = raw.trim(); if (!line) continue;
    const heading = line.match(/^(#{2,3})\s+(.+)$/);
    if (heading) output.push({ kind: 'heading', text: heading[2] });
    else output.push({ kind: 'p', text: line });
  }
  return output;
}
export function validateGroundedText(text, sourceRaw) {
  const value = String(text || '').trim(), structure = blocks(value);
  const headings = structure.filter(x => x.kind === 'heading').length;
  const paragraphs = structure.filter(x => x.kind === 'p' && x.text.length >= 70).length;
  if (!value) return { ok: false, reason: 'النص فارغ' };
  if (/<[a-z][^>]*>|```|https?:\/\//i.test(value)) return { ok: false, reason: 'HTML أو رابط أو كتلة كود في النص' };
  if (headings < 3 || paragraphs < 5) return { ok: false, reason: 'البنية تحتاج ثلاثة عناوين وخمس فقرات مفيدة على الأقل' };
  const allowed = sourceNumberSet(sourceRaw);
  const unknown = [...numberSet(value)].filter(n => !allowed.has(n));
  if (unknown.length) return { ok: false, reason: `أرقام خارج المصدر: ${unknown.slice(0, 6).join('، ')}` };
  if (copiedPhrase(sourceRaw, value)) return { ok: false, reason: 'مقطع منسوخ من المصدر' };
  return { ok: true, words: wordCount(value), headings, paragraphs };
}
async function fetchJson(url, options = {}) {
  const response = await fetch(url, { method: options.method || 'GET', headers: { 'User-Agent': 'KorovaContentTypes/2.0', ...(options.headers || {}) }, body: options.body, signal: AbortSignal.timeout(options.timeoutMs || 180000) });
  const text = await response.text();
  if (!response.ok) { const error = new Error(`HTTP ${response.status}: ${new URL(url).hostname}`); error.status = response.status; throw error; }
  try { return text ? JSON.parse(text) : {}; } catch { throw new Error(`JSON غير صالح: ${new URL(url).hostname}`); }
}
const X = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Guardian يحجب بعض عناوين الـdatacenter (403)؛ Open Platform API لا يُحجب، فيُستخدم كبديل.
async function guardianApiFallback(url) {
  const key = process.env.GUARDIAN_API_KEY || 'test';
  const isFeed = /\/rss/i.test(url);
  const endpoint = isFeed
    ? `https://content.guardianapis.com/football?order-by=newest&page-size=20&show-fields=headline,bodyText&api-key=${key}`
    : `https://content.guardianapis.com/${encodeURI(url.replace(/^https?:\/\/www\.theguardian\.com\//i, '').replace(/[?#].*$/, ''))}?show-fields=headline,bodyText,thumbnail&api-key=${key}`;
  const response = await fetch(endpoint, { headers: { 'User-Agent': 'KorovaContentTypes/2.0' }, signal: AbortSignal.timeout(35000) });
  if (!response.ok) throw new Error(`Guardian API HTTP ${response.status}${!process.env.GUARDIAN_API_KEY ? ' (GUARDIAN_API_KEY غير مضبوط)' : ''}`);
  const data = await response.json();
  if (isFeed) {
    const items = ((data?.response?.results) || []).map(r => `<item><title>${X(r.webTitle)}</title><link>${X(r.webUrl)}</link><pubDate>${new Date(r.webPublicationDate).toUTCString()}</pubDate><description>${X(String(r.fields?.bodyText || '').slice(0, 1500))}</description></item>`).join('');
    return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Guardian Football (API)</title>${items}</channel></rss>`;
  }
  const content = data?.response?.content;
  if (!content) throw new Error('Guardian API: content not found');
  const thumb = content.fields?.thumbnail ? `<meta property="og:image" content="${X(content.fields.thumbnail)}"/>` : '';
  return `${thumb}<article><h1>${X(content.webTitle)}</h1><p>${X(String(content.fields?.bodyText || '').replace(/\n{2,}/g, '</p><p>'))}</p></article>`;
}
async function fetchText(url, fetchImpl = fetch) {
  try {
    const response = await fetchImpl(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36 Korova/2.0', Accept: 'text/html,application/rss+xml,application/xml,text/xml,application/json', 'Accept-Language': 'en,ar;q=0.8' }, signal: AbortSignal.timeout(35000) });
    const text = await response.text();
    if (!response.ok) { const error = new Error(`HTTP ${response.status}: ${new URL(url).hostname}`); error.status = response.status; throw error; }
    return text;
  } catch (error) {
    if (/theguardian\.com/i.test(String(url))) return guardianApiFallback(url);
    throw error;
  }
}
function textFetcher(options = {}) { return options.fetchText || (url => fetchText(url, options.fetchImpl)); }
async function callGemini({ system, user, env = process.env, timeoutMs = 110000 }) {
  if (!env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY ناقص.');
  const configured = String(env.CONTENT_AI_MODEL || env.HISTORY_AI_MODEL || '').replace(/^models\//, '').trim();
  const model = /^gemini/i.test(configured) ? configured : 'gemini-3.8-flash';
  const data = await fetchJson(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', timeoutMs, headers: { 'x-goog-api-key': env.GEMINI_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { temperature: 0.45, maxOutputTokens: 3600 } }) });
  return (data?.candidates?.[0]?.content?.parts || []).map(x => x.text || '').join('\n');
}
export async function generateAiText({ system, user, env = process.env }) {
  const provider = String(env.CONTENT_AI_PROVIDER || env.HISTORY_AI_PROVIDER || (env.NVIDIA_API_KEY ? 'nvidia' : 'gemini')).toLowerCase();
  if (provider === 'nvidia') {
    if (!env.NVIDIA_API_KEY) throw new Error('NVIDIA_API_KEY ناقص.');
    const primary = env.CONTENT_AI_MODEL || env.HISTORY_AI_MODEL || 'nvidia/nemotron-3-ultra-550b-a55b';
    const callNvidia = async (model, maxTokens, timeoutMs) => {
      const payload = { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.45, max_tokens: maxTokens, stream: false };
      // Match rai-auto33-draft-bridge.js: disable verbose hidden reasoning so NIM responds within timeout.
      if (/nemotron|qwen3|deepseek-r1/i.test(String(model))) payload.chat_template_kwargs = { enable_thinking: false };
      const data = await fetchJson('https://integrate.api.nvidia.com/v1/chat/completions', { method: 'POST', timeoutMs, headers: { Authorization: `Bearer ${env.NVIDIA_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const content = data?.choices?.[0]?.message?.content;
      return Array.isArray(content) ? content.map(x => x.text || '').join('\n') : String(content || '');
    };
    const isTransient = err => /timeout|aborted|502|503|504|524/i.test(String(err?.message || err)) || [502, 503, 504, 524].includes(err?.status);
    try {
      return await callNvidia(primary, 3600, 120000);
    } catch (err) {
      if (!isTransient(err)) throw err;
      const fallbackModel = String(env.CONTENT_AI_FALLBACK_MODEL || 'nvidia/nemotron-3-super-120b-a12b').trim();
      if (fallbackModel && fallbackModel !== primary) {
        try { return await callNvidia(fallbackModel, 3200, 95000); } catch { /* try next fallback */ }
      }
      if (env.GEMINI_API_KEY) {
        try { return await callGemini({ system, user, env, timeoutMs: 95000 }); } catch { /* preserve primary error */ }
      }
      throw err;
    }
  }
  if (provider === 'gemini') return callGemini({ system, user, env, timeoutMs: 120000 });
  throw new Error('CONTENT_AI_PROVIDER يجب أن يكون nvidia أو gemini.');
}
function decodeXml(value) {
  return String(value ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (all, entity) => {
    const table = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
    if (table[entity.toLowerCase()]) return table[entity.toLowerCase()];
    const hex = entity[1]?.toLowerCase() === 'x', number = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    return Number.isFinite(number) ? String.fromCodePoint(number) : all;
  });
}
function tag(block, name) { const match = String(block).match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i')); return match ? decodeXml(match[1]).trim() : ''; }
export function parseRss(xml, feedUrl = '') {
  return (String(xml || '').match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || []).map(block => ({ title: cleanText(tag(block, 'title')), url: tag(block, 'link') || tag(block, 'guid'), published: tag(block, 'pubDate') || tag(block, 'date'), description: cleanText(tag(block, 'description')), feedUrl })).filter(x => x.title && x.url && Number.isFinite(Date.parse(x.published)));
}
export function selectNewsCandidate(entries, typeId, now = new Date(), usedKeys = new Set()) {
  const rule = NEWS_RULES[typeId]; if (!rule) return null;
  const timestamp = now instanceof Date ? now.getTime() : new Date(now).getTime();
  return (entries || []).filter(item => {
    const age = timestamp - Date.parse(item.published), url=newsUrl(item.url);
    if (!url || !Number.isFinite(age) || age < 0 || age > rule.maxAgeMs || rejectNewsShape.test(item.title) || /\/(?:live|live-blog)\/|paper-talk/i.test(url)) return false;
    if (usedKeys.has(`${typeId}:${hash(item.url)}`) || usedKeys.has(`${typeId}:${hash(url)}`)) return false;
    if (item.clubIndex) return item.clubIndex===typeId&&url.startsWith('https://www.liverpoolfc.com/news/')&&clubCandidateTitle(item.title,typeId);
    if (url.startsWith('https://www.liverpoolfc.com/') || !rule.regex.test(item.title) || NEWS_EXCLUDE[typeId].test(item.title)) return false;
    return typeId !== 'transfer_analysis' || (!TRANSFER_WRONG_CONTEXT.test(`${item.title} ${item.url}`) && TRANSFER_CONCRETE.test(`${item.title} ${item.description || ''}`));
  }).sort((a, b) => Date.parse(b.published) - Date.parse(a.published))[0] || null;
}
export function articleText(html) {
  const source = String(html || '').replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ');
  const extract = scope => [...scope.matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(m => cleanText(decodeXml(m[2]))).filter(text => text.length >= 40 && !/cookie|newsletter|sign up|subscribe|advertisement|all rights reserved|download the app|follow us on/i.test(text)).join('\n');
  const preferred = source.match(/<article\b[^>]*>[\s\S]*?<\/article>/i)?.[0] || source.match(/<main\b[^>]*>[\s\S]*?<\/main>/i)?.[0] || '';
  const first = extract(preferred); if (wordCount(first) >= 120) return first.slice(0, 12000);
  return extract(source).slice(0, 12000);
}
export function extractOgImage(html, pageUrl) {
  const src = String(html || '');
  const patterns = [
    /<meta\b[^>]*\b(?:property|name)\s*=\s*["'](?:og:image|og:image:secure_url|twitter:image|twitter:image:src)["'][^>]*\bcontent\s*=\s*["']([^"']+)["']/i,
    /<meta\b[^>]*\bcontent\s*=\s*["']([^"']+)["'][^>]*\b(?:property|name)\s*=\s*["'](?:og:image|og:image:secure_url|twitter:image|twitter:image:src)["']/i,
  ];
  for (const rx of patterns) {
    const m = src.match(rx);
    if (!m) continue;
    const raw = decodeXml(m[1]).trim();
    if (!raw || raw.startsWith('data:')) continue;
    try {
      const resolved = new URL(raw, pageUrl);
      if (resolved.protocol !== 'https:' || resolved.username || resolved.password) continue;
      if (/(?:favicon|sprite|pixel|1x1|blank|placeholder|default[-_]?og|\/icons?\/)/i.test(resolved.pathname)) continue;
      return resolved.href;
    } catch { /* ignore invalid image URL */ }
  }
  return '';
}

export async function officialSource(reference, options = {}) {
  const url = new URL(reference.url);
  if (!OFFICIAL_HOSTS.test(url.hostname) || url.protocol !== 'https:') throw new Error(`UNAPPROVED_SOURCE:${url.hostname}`);
  const html = await textFetcher(options)(reference.url);
  let text = articleText(html);
  if (url.hostname==='www.fifatrainingcentre.com'&&/<div\b[^>]*class="article-content"/i.test(html)) {
    const clean=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
    const start=clean.search(/<div\b[^>]*class="article-content"/i);
    const region=clean.slice(start);
    let depth=0,end=0;
    for(const match of region.matchAll(/<\/?div\b[^>]*>/gi)) {
      depth+=match[0][1]==='/'?-1:1;
      if(depth===0){end=match.index+match[0].length;break;}
    }
    text=end?articleText(`<article>${region.slice(0,end)}</article>`):'';
  }
  if (wordCount(text) < 120) throw new Error(`OFFICIAL_SOURCE_TOO_SHORT:${reference.title}`);
  const heading = cleanText(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
  const image = extractOgImage(html, reference.url);
  return { title: heading || reference.title, url: reference.url, text, role: 'مصدر رسمي أو تقني', ...(image ? { image } : {}) };
}
async function mapLimit(items, limit, worker) {
  const results = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) { const index = next++; if (index >= items.length) return; results[index] = await worker(items[index], index); }
  }));
  return results;
}
function cachedArchive(options, key, loader) {
  const cache = options.archiveCache;
  if (!cache) return loader();
  if (!cache[key]) cache[key] = loader().catch(error => { delete cache[key]; throw error; });
  return cache[key];
}
function titleFromUrl(value) {
  try {
    const url = new URL(value), parts = url.pathname.split('/').filter(Boolean);
    const slug = decodeURIComponent(parts.at(-1) || '').replace(/\.php$/i, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
    return slug || url.hostname;
  } catch { return String(value); }
}
function archiveEntry(url, extra = {}) { return { url, title: extra.title || titleFromUrl(url), description: extra.description || '', date: extra.date || '' }; }
function archiveText(entry) { return `${entry.title} ${entry.description} ${entry.url}`.replace(/[-_]+/g, ' '); }
function dedupeEntries(entries) { const map = new Map(); for (const entry of entries.flat()) if (entry?.url && !map.has(entry.url)) map.set(entry.url, entry); return [...map.values()]; }
async function loadTrainingArchive(options) {
  const fetcher = textFetcher(options);
  const pages = await mapLimit(TRAINING_INDEXES, 3, async url => { try { return await fetcher(url); } catch { return ''; } });
  const excluded = new Set(TRAINING_INDEXES);
  const entries = [];
  for (const html of pages) for (const match of String(html).matchAll(/href=["']([^"']+)["']/gi)) {
    try {
      const url = new URL(decodeXml(match[1]), FTC); url.hash = ''; url.search = '';
      if (url.protocol !== 'https:' || !/(?:^|\.)fifatrainingcentre\.com$/i.test(url.hostname) || !url.pathname.startsWith('/en/') || !url.pathname.endsWith('.php') || excluded.has(url.href)) continue;
      if (/edit-account|code-of-conduct|terms-of-service|privacy-policy|faq|contact|sign-up|newsletter|learning-hub|upcoming-on-demand/i.test(url.pathname)) continue;
      entries.push(archiveEntry(url.href));
    } catch { /* Ignore malformed navigation links. */ }
  }
  return dedupeEntries(entries);
}
async function loadFifaArchive(options) {
  const fetcher = textFetcher(options);
  const index = await fetcher(FIFA_SITEMAP_INDEX);
  const maps = [...String(index).matchAll(/<loc>(.*?)<\/loc>/gi)].map(x => decodeXml(x[1])).filter(url => /\/sitemaps\/articles\/\d+$/.test(url));
  if (!maps.length) throw new Error('FIFA_ARTICLE_SITEMAPS_MISSING');
  const pages = await mapLimit(maps, 3, async url => {
    try {
      const xml = await fetcher(url);
      if (!/<urlset\b/i.test(xml) || !/<\/urlset>/i.test(xml)) return null;
      return xml;
    } catch (error) { if (quotaError(error)) throw error; return null; }
  });
  const entries = [];
  for (const xml of pages.filter(Boolean)) for (const match of String(xml).matchAll(/<loc>(.*?)<\/loc>/gi)) {
    const url = decodeXml(match[1]);
    if (/^https:\/\/inside\.fifa\.com\//i.test(url) && !/\/(?:ar|es|fr|de|pt|it|ja|ko|id)\//i.test(url)) entries.push(archiveEntry(url));
  }
  if (!entries.length) throw new Error('FIFA_ARTICLE_ARCHIVE_EMPTY_OR_UNREADABLE');
  const unreadable = pages.filter(x => x === null).length;
  return { entries: dedupeEntries(entries), errors: unreadable ? [`fifa: FIFA_ARTICLE_SITEMAP_INCOMPLETE:${unreadable}/${pages.length}`] : [] };
}

async function loadCafArchive(options) {
  const fetcher = textFetcher(options);
  const getPage = async page => {
    const query = new URLSearchParams({ contextId: '1249', itemsPerPage: '100', pageNumber: String(page), culture: 'en-GB' });
    const raw = await fetcher(`${CAF_NEWS_API}?${query}`), data = JSON.parse(raw);
    return { data, entries: (data.items || []).filter(item => item?.url).map(item => archiveEntry(new URL(item.url, 'https://www.cafonline.com').href, item)) };
  };
  const first = await getPage(1), total = Math.max(1, Number(first.data.totalPagesCount) || 1);
  const rest = await mapLimit(Array.from({ length: total - 1 }, (_, i) => i + 2), 6, async page => { try { return (await getPage(page)).entries; } catch { return []; } });
  return dedupeEntries([first.entries, ...rest]);
}
async function loadArchiveEntries(typeId, options) {
  const jobs = [];
  if (typeId === 'tactical_secrets') jobs.push(['training', () => loadTrainingArchive(options)]);
  if (typeId !== 'tactical_secrets') jobs.push(['fifa', () => loadFifaArchive(options)]);
  if (typeId === 'unforgettable_stories' || typeId === 'algerian_memory') jobs.push(['caf', () => loadCafArchive(options)]);
  const settled = await Promise.allSettled(jobs.map(([key, loader]) => cachedArchive(options, key, loader)));
  const entries = [], errors = [];
  settled.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      if (Array.isArray(result.value)) entries.push(...result.value);
      else { entries.push(...result.value.entries); errors.push(...result.value.errors); }
    } else {
      if (quotaError(result.reason)) throw result.reason;
      errors.push(`${jobs[index][0]}: ${String(result.reason?.message || result.reason).slice(0, 120)}`);
    }
  });
  return { entries: dedupeEntries(entries), errors };
}
function entityMatcher(entity) { return new RegExp(`(?:^|\\s)${entity}(?:\\s|$)`, 'i'); }
function entityEntries(entries, entity, role = 'player') {
  const matcher = entityMatcher(entity);
  return entries.filter(entry => {
    if (!matcher.test(archiveText(entry).toLowerCase().replace(/[^a-z0-9]+/g, ' '))) return false;
    const text = archiveText(entry), slug = titleFromUrl(entry.url).toLowerCase();
    if (!slug.startsWith(entity) && !new RegExp(`tribute to ${entity}`).test(slug)) return false;
    if (/week.in.quotes|was.my.hero|inspired|backs|draw|fans|vote|quiz/i.test(text)) return false;
    if (role === 'player' && /coach|manager|appointed|sacked|players.believe|training|tactics/i.test(text)) return false;
    return true;
  }).map(entry => {
    const text = archiveText(entry);
    let score = 2;
    if (/record|history|tribute|greatest|best|career|legacy|legend|classic|golden|profile|maestro|king|memorable|world.cup|worldcup|champions.league|winner|winning|goals|farewell/i.test(text)) score += 4;
    return { entry, score };
  }).sort((a, b) => b.score - a.score).map(x => x.entry);
}
function entryContexts(entry) {
  const text = archiveText(entry), contexts = new Set();
  if (/club.world.cup/i.test(text)) contexts.add('club-world-cup');
  else if (/world.cup|worldcup/i.test(text)) contexts.add('world-cup');
  if (/champions.league/i.test(text)) contexts.add('champions-league');
  if (/africa.cup|afcon/i.test(text)) contexts.add('afcon');
  if (/olympic/i.test(text)) contexts.add('olympics');
  return contexts;
}
function historicalEnough(entry, now) {
  const text = archiveText(entry), timestamp = Date.parse(entry.date);
  if (STORY_CUE_RX.test(text)) return true;
  if (Number.isFinite(timestamp)) return now.getTime() - timestamp > 45 * 86400000;
  return !/(?:2026|2027)/.test(text);
}
function archiveTopics(typeId, entries, options) {
  if (typeId === 'historical_comparisons') {
    const topics = [];
    for (const [left, right] of COMPARISON_PAIRS) {
      const role = ['guardiola', 'klopp', 'ancelotti', 'mourinho'].includes(left) ? 'coach' : 'player';
      const aEntries = entityEntries(entries, left, role), bEntries = entityEntries(entries, right, role), combinations = [];
      for (const a of aEntries) for (const b of bEntries) {
        if (a.url === b.url) continue;
        if (COMPARISON_OFF_PITCH.test(archiveText(a)) || COMPARISON_OFF_PITCH.test(archiveText(b))) continue;
        const aContexts = comparisonLens(a), bContexts = comparisonLens(b), shared = [...aContexts].filter(x => bContexts.has(x));
        if (!shared.length) continue;
        combinations.push({ a, b, score: shared.length ? 5 : 0 });
      }
      combinations.sort((a, b) => b.score - a.score);
      for (const { a, b } of combinations) topics.push({ id: `archive-${hash(`${a.url}|${b.url}`)}`, editorialKey: comparisonKey(left, right), title: `${ENTITY_LABELS[left]} و${ENTITY_LABELS[right]}: مقارنة من مصدرين رسميين جديدين`, topic: `مقارنة بين ${ENTITY_LABELS[left]} و${ENTITY_LABELS[right]} انطلاقًا من: ${a.title} / ${b.title}`, dynamicTitle: true, sources: [{ title: a.title, url: a.url }, { title: b.title, url: b.url }] });
    }
    return topics;
  }
  const now = options.now instanceof Date ? options.now : new Date();
  let candidates = entries.filter(entry => {
    const text = archiveText(entry);
    if (typeId === 'tactical_secrets') return /fifatrainingcentre\.com/.test(entry.url) && /\/(?:game|practice)\//.test(new URL(entry.url).pathname) && TACTICAL_RX.test(text) && !ARCHIVE_EXCLUDE_RX.test(text) && !NON_SPORT_ARCHIVE_RX.test(text);
    if (!historicalEnough(entry, now) || ARCHIVE_EXCLUDE_RX.test(text) || HISTORY_PREVIEW.test(text) || NON_SPORT_ARCHIVE_RX.test(text)) return false;
    if (typeId === 'algerian_memory') {
      if (!ALGERIAN_RX.test(text) || /beach.soccer|futsal/i.test(text)) return false;
      const nationalContext = /algeria|algerian/i.test(text);
      return (nationalContext || /history|historic|legend|career|greatest|tribute|anniversary/i.test(text)) && /match|qualif|defeat|win|won|title|goal|career|champion|classic|final|historic|history/i.test(text);
    }
    return STORY_CONTEXT_RX.test(text) && STORY_CUE_RX.test(text);
  });
  candidates = candidates.map(entry => { const text = archiveText(entry); let score = STORY_CUE_RX.test(text) ? 2 : 0; if (/record|greatest|classic|historic|legend|tribute|anniversary|comeback|miracle|title|champion/i.test(text)) score += 3; if (typeId === 'algerian_memory' && /algeria|algerian/i.test(text) && /history|historic|title|champion|1982|1990|2014|2019/i.test(text)) score += 4; return { entry, score }; }).sort((a, b) => b.score - a.score).map(x => x.entry);
  return candidates.map(entry => {
    const prefix = typeId === 'tactical_secrets' ? 'أسرار التكتيك' : typeId === 'algerian_memory' ? 'ذاكرة الكرة الجزائرية' : 'قصة كروية موثقة';
    return { id: `archive-${hash(entry.url)}`, title: `${prefix}: ${entry.title}`, topic: `انطلاقًا من المادة الرسمية: ${entry.title}`, dynamicTitle: true, sources: [{ title: entry.title, url: entry.url }] };
  });
}
function seenSingleSourceTopic(typeId, topic, usedKeys) {
  if (topic.sources.length !== 1) return false;
  const url = topic.sources[0].url;
  return usedKeys.has(`${typeId}:archive-${hash(url)}`) || (CURATED_TOPICS[typeId] || []).some(seed => seed.sources.length===1&&seed.sources[0].url===url&&usedKeys.has(`${typeId}:${seed.id}`));
}
const DEFAULT_MAX_AI_CANDIDATES = 3;
async function buildFromOfficialArchive(typeId, options, usedKeys, usedTitles, errors, archiveStats) {
  const archive = await loadArchiveEntries(typeId, options); errors.push(...archive.errors);
  const topics = archiveTopics(typeId, archive.entries, options);
  archiveStats.candidates = topics.length;
  const maxAi = Number.isInteger(options.maxAiCandidates) && options.maxAiCandidates > 0 ? options.maxAiCandidates : DEFAULT_MAX_AI_CANDIDATES;
  let aiTried = 0;
  for (const topic of topics) {
    if (aiTried >= maxAi) break;
    const key = `${typeId}:${topic.id}`;
    if (usedKeys.has(key) || seenSingleSourceTopic(typeId,topic,usedKeys) || options.usedEditorialTopics?.has(seedTopicKey(typeId, topic))) { archiveStats.duplicates++; continue; }
    try {
      const sources = [];
      for (const reference of topic.sources) sources.push(await officialSource(reference, options));
      aiTried++;
      const article = await buildGrounded(typeId, topic, sources, options);
      if (usedTitles.has(titleKey(article.title))) { archiveStats.duplicates++; continue; }
      return article;
    } catch (error) { if (quotaError(error)) throw error; errors.push(`${topic.id}: ${String(error.message || error).slice(0, 120)}`); }
  }
  return null;
}
function groundedPrompt(type, article, sources, feedback = '') {
  const packet = sources.map((source, index) => `المصدر ${index + 1} (${source.role}): ${source.title}\n${source.text}`).join('\n\n');
  return {
    system: 'أنت محرر ومحلل رياضي عربي في KOROVA. الوقائع من المصدر، والتحليل استنتاجك المنفصل، والصياغة أصلية. لا تختلق واقعة أو اسمًا أو رقمًا أو اقتباسًا أو حالة نفسية. لا تنسخ، ولا تكمل نقص المصدر بمعرفة عامة.',
    user: `السلسلة: ${type.series}\nالنوع: ${type.label}\nالعنوان المرجعي: ${article.title}\nالموضوع: ${article.topic}\nحالة المادة: ${article.status || 'وقائع موثقة'}\n\n${type.brief}\n\nاكتب مقالًا عربيًا أصليًا بالطول الذي تقتضيه الفكرة، دون حشو ودون هدف عددي للكلمات. استخدم مقدمة تحريرية، و4 إلى 7 عناوين فرعية مفيدة، وأدلة وأرقامًا عند توفرها، وخلاصة تضيف استنتاجًا حقيقيًا. ${article.dynamicTitle ? 'ابدأ بسطر TITLE: متبوعًا بعنوان عربي خاص وواضح، ثم ابدأ المقال.' : 'لا تكتب العنوان الرئيسي.'} استعمل ## و### وخمس فقرات مفيدة على الأقل، بلا روابط أو HTML أو شرح تعليمات. كل رقم يجب أن يظهر في المصدر (لا تكتب أرقام المراكز/القمصان مثل «رقم 9» أو «رقم 10» ولا قوائم مرقّمة 1. 2. 3. إلا إذا ورد الرقم صراحة في المصدر)، وكل تحليل يجب أن يبدو كاستنتاج لا كواقعة إضافية.\n\nالوقائع المسموح بها فقط:\n${packet}${feedback ? `\n\nرُفضت المسودة السابقة: ${feedback}. صحح السبب دون حشو.` : ''}`,
  };
}
const PROMPT_LEAK_RX = /(?:^|[.،؛]\s*)(?:قارن\s|لا\s+تنسب|لا\s+تدّ?ع|لا\s+تضف|افصل\s+الأهداف|اذكر\s+الطرفين|تجنب\s|ابدأ\s+بحالة)/;
function buildCleanDescription(type, seed, title, text) {
  const rawSeed = String(seed.description || '').trim();
  const hasEnglishSlug = /انطلاقًا من المادة الرسمية|(?:\b[a-z]{3,}\s+[a-z]{3,})/i.test(rawSeed);
  if (rawSeed && !hasEnglishSlug && !PROMPT_LEAK_RX.test(rawSeed)) return rawSeed.slice(0, 180);
  const rawTopic = String(seed.topic || '').replace(new RegExp(`^${type.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[:：-]?\\s*`), '').trim();
  const cleanTopic = PROMPT_LEAK_RX.test(rawTopic) ? rawTopic.split(/[.؟!\n]/)[0].trim() : rawTopic;
  if (cleanTopic && !PROMPT_LEAK_RX.test(cleanTopic) && !/انطلاقًا من المادة الرسمية|(?:\b[a-z]{3,}\s+[a-z]{3,})/i.test(cleanTopic)) {
    return `${type.label}: ${cleanTopic}، بمصادر واضحة وتحليل مستقل.`.slice(0, 175);
  }
  const cleanTitle = String(title || '').replace(new RegExp(`^${type.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[:：-]?\\s*`), '').trim();
  if (cleanTitle && /[\u0600-\u06ff]/.test(cleanTitle)) {
    return `${type.label}: ${cleanTitle} — قراءة تحليلية تستند إلى المصادر الرسمية وتفصل الوقائع عن الاستنتاج.`.slice(0, 175);
  }
  if (text) {
    const firstPara = String(text).replace(/\r/g, '').split('\n')
      .map(l => l.trim())
      .find(l => l && !l.startsWith('#') && !/^TITLE:/i.test(l) && l.length >= 35);
    if (firstPara) {
      const plain = firstPara.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\s+/g, ' ').trim();
      return plain.length <= 165 ? plain : `${plain.slice(0, 160).replace(/\s+\S*$/, '')}…`;
    }
  }
  return `${type.label}: قراءة تحليلية تستند إلى المصادر الرسمية وتفصل الوقائع عن الاستنتاج.`.slice(0, 175);
}
function renderCover(type, article) {
  if (article.image) {
    return `<figure class="kbf-cover"><img src="${esc(article.image)}" alt="${esc(article.title)}" loading="eager" referrerpolicy="no-referrer"/></figure>`;
  }
  return `<figure class="kbf-cover kbf-cover-svg" aria-hidden="true"><svg viewBox="0 0 1200 340" xmlns="http://www.w3.org/2000/svg" role="img" style="display:block;width:100%;height:auto"><defs><linearGradient id="kg-${esc(type.id)}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0d1b2a"/><stop offset="60%" stop-color="#10253a"/><stop offset="100%" stop-color="#09121d"/></linearGradient></defs><rect width="1200" height="340" fill="url(#kg-${esc(type.id)})"/><g stroke="${esc(type.accent)}" stroke-opacity="0.18" fill="none" stroke-width="2"><rect x="36" y="28" width="1128" height="284" rx="14"/><line x1="600" y1="28" x2="600" y2="312"/><circle cx="600" cy="170" r="68"/><circle cx="600" cy="170" r="4" fill="${esc(type.accent)}" fill-opacity="0.35"/><rect x="36" y="96" width="120" height="148"/><rect x="1044" y="96" width="120" height="148"/></g><rect x="0" y="0" width="8" height="340" fill="${esc(type.accent)}"/><text x="600" y="152" text-anchor="middle" fill="${esc(type.accent)}" font-size="22" font-weight="800" font-family="Cairo,Tahoma,Arial,sans-serif" letter-spacing="2">${esc(type.series)}</text><text x="600" y="202" text-anchor="middle" fill="#f1f5f9" font-size="38" font-weight="800" font-family="Cairo,Tahoma,Arial,sans-serif">${esc(type.label)}</text></svg></figure>`;
}
function renderArticle(article) {
  const type = typeOf(article.typeId), content = [];
  for (const raw of String(article.text || '').replace(/\r/g, '').split('\n')) {
    const line = raw.trim(); if (!line) continue;
    const heading = line.match(/^(#{2,3})\s+(.+)$/);
    if (heading) content.push(`<h${heading[1].length}>${esc(heading[2])}</h${heading[1].length}>`);
    else content.push(`<p>${esc(line).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</p>`);
  }
  const sources = article.sources.map((source, index) => `<tr><td>${index + 1}</td><td>${esc(source.role || 'مصدر وقائع')}</td><td><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.title)}</a></td></tr>`).join('');
  const status = article.status ? `<span class="kbf-status">${esc(article.status)}</span>` : '';
  const cover = renderCover(type, article);
  return `<style>@import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800&display=swap');.kbf{direction:rtl;text-align:right;max-width:880px;margin:0 auto;padding:24px;background:#0b1118;color:#e5edf5;border-radius:18px;font-family:'Cairo','Segoe UI',Tahoma,Arial,sans-serif;font-weight:400;line-height:1.9;letter-spacing:0}.kbf *{box-sizing:border-box}.kbf .kbf-tag{display:inline-block;color:#0b1118;background:${type.accent};padding:5px 12px;border-radius:999px;font-weight:800;font-size:13px}.kbf .kbf-status{display:inline-block;margin-right:8px;padding:4px 10px;border:1px solid ${type.accent};color:${type.accent};border-radius:999px;font-size:12px;font-weight:600}.kbf h1{color:#fff;line-height:1.55;font-size:28px;font-weight:800}.kbf .kbf-lead{color:#b8c5d2;border-right:3px solid ${type.accent};padding-right:14px;font-weight:500}.kbf .kbf-cover{margin:18px 0 22px;border-radius:14px;overflow:hidden;border:1px solid #233242;background:#09121d}.kbf .kbf-cover img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover}.kbf h2{color:${type.accent};font-size:23px;margin-top:28px;font-weight:800;line-height:1.6}.kbf h3{color:#9fc5ef;font-weight:700;line-height:1.6}.kbf p{font-size:17px}.kbf strong{font-weight:700}.kbf table{width:100%;border-collapse:collapse;font-size:13px}.kbf td{padding:7px;border-bottom:1px solid #2b3642;vertical-align:top}.kbf a{color:#8fc5ff;overflow-wrap:anywhere}.kbf .kbf-sources{margin-top:28px;padding-top:16px;border-top:1px solid #2b3642;color:#aebdca}@media(max-width:600px){.kbf{padding:16px}.kbf h1{font-size:23px}.kbf table{font-size:12px}}</style><article class="kbf" dir="rtl"><span class="kbf-tag">${esc(type.series)}</span>${status}<h1>${esc(article.title)}</h1><p class="kbf-lead">${esc(article.description)}</p>${cover}${content.join('')}<footer class="kbf-sources"><strong>المراجع والمصادر</strong><table><tbody>${sources}<tr><td>—</td><td>التحليل والصياغة</td><td>KOROVA، مع فصل الاستنتاج عن الواقعة</td></tr></tbody></table><p>تاريخ المراجعة: ${esc(article.reviewedAt)} · لا إضافة رقمية خارج المصادر.</p></footer></article>`;
}
async function buildGrounded(typeId, seed, sources, options) {
  const type = typeOf(typeId);
  const base = { typeId, label: type.label, key: `${typeId}:${seed.id}`, editorialKey: seedTopicKey(typeId, seed), title: seed.title, topic: seed.topic, dynamicTitle: Boolean(seed.dynamicTitle), status: seed.status || (typeId === 'transfer_analysis' ? 'تقرير إعلامي' : ''), description: String(seed.description || `${type.label}: ${seed.topic}، بمصادر واضحة وتحليل مستقل.`).slice(0, 150), sources, reviewedAt: (options.now instanceof Date ? options.now : new Date()).toISOString().slice(0, 10) };
  const packet = sources.map(x => x.text).join('\n');
  const generate = options.generateText || (prompt => generateAiText({ ...prompt, env: options.env || process.env }));
  let feedback = '', reason = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const raw = await generate({ ...groundedPrompt(type, base, sources, feedback), typeId, attempt });
    let text = String(raw || '').replace(/^\s*```(?:markdown|text)?\s*/i, '').replace(/\s*```\s*$/, '').trim(), title = base.title;
    if (base.dynamicTitle) {
      const match = text.match(/^TITLE:\s*(.+)$/m); title = match?.[1]?.trim() || '';
      text = text.replace(/^TITLE:\s*.+(?:\r?\n|$)/m, '').trim();
      const allowedTitleNumbers = sourceNumberSet(packet);
      const unsupportedTitleNumbers = [...numberSet(title)].filter(number => !allowedTitleNumbers.has(number));
      if (!match || title.length < 15 || title.length > 110 || !/[\u0600-\u06ff]/.test(title) || /[<>{}\[\]\\/]/.test(title) || unsupportedTitleNumbers.length) { reason = 'العنوان العربي المولد غير صالح أو يتضمن رقمًا خارج المصدر'; feedback = reason; continue; }
    }
    if (typeId === 'transfer_analysis' && base.status !== 'رسمي' && /رسميا|إعلان رسمي|بيان رسمي يعلن|أعلن النادي تعاقده/.test(title.normalize('NFKD').replace(/\p{M}/gu,''))) {
      feedback = reason = 'عنوان انتقال غير مؤكد: قدّم حالة التقرير ولا تصفه رسميًا.'; continue;
    }
    if (isMatchGoalAccountingWrong(seed, `${title}\n${text}`)) { feedback = reason = 'أهداف اللعب منفصلة عن ركلات الترجيح: ميسي هدفان ومبابي ثلاثة في النهائي.'; continue; }
    if (seed.subjects && !seed.subjects.every(subject => norm(text).includes(norm(subject)))) {
      feedback = reason = 'اذكر الطرفين في المتن واشرح المقارنة بينهما بالمعيار نفسه'; continue;
    }
    const check = validateGroundedText(text, packet);
    const editorialKey = base.editorialKey || seedTopicKey(typeId, { title });
    if (editorialKey && options.usedEditorialTopics?.has(editorialKey)) { reason = 'EDITORIAL_TOPIC_ALREADY_USED'; continue; }
    if (check.ok) {
      const description = buildCleanDescription(type, seed, title, text);
      const image = (sources.find(s => s && s.image)?.image) || '';
      const output = { ...base, title, text, description, ...(image ? { image } : {}), editorialKey };
      return { ...output, words: check.words, html: renderArticle(output) };
    }
    reason = check.reason; feedback = reason;
  }
  throw new Error(`WRITER_REJECTED:${reason}`);
}
// Read each public profile at most once per comparison round, including failures.
// A broken profile cannot block other pairs, nor can a changed title reopen a pair.
async function buildComparisonPool(options, usedKeys, usedTitles, errors) {
  const cache = new Map();
  const maxAi = Number.isInteger(options.maxAiCandidates) && options.maxAiCandidates > 0 ? options.maxAiCandidates : DEFAULT_MAX_AI_CANDIDATES;
  let aiTried = 0;
  for (const seed of comparisonPool) {
    if (aiTried >= maxAi) break;
    if (usedKeys.has(`historical_comparisons:${seed.id}`) || usedTitles.has(titleKey(seed.title)) || options.usedEditorialTopics?.has(seed.editorialKey)) continue;
    try {
      const sources = [];
      for (const reference of seed.sources) {
        if (!cache.has(reference.url)) cache.set(reference.url, officialSource(reference, options));
        const source = await cache.get(reference.url);
        if (!comparisonSourceFits(source, reference, seed)) throw new Error(`COMPARISON_PROFILE_MISMATCH:${reference.subject}`);
        sources.push(source);
      }
      aiTried++;
      return await buildGrounded('historical_comparisons', seed, sources, options);
    } catch (error) {
      if (quotaError(error)) throw error;
      errors.push(`${seed.id}: ${String(error.message || error).slice(0, 130)}`);
    }
  }
  return null;
}
async function buildCurated(typeId, options, usedKeys, usedTitles) {
  const errors = [];
  for (const topic of CURATED_TOPICS[typeId] || []) {
    const key = `${typeId}:${topic.id}`;
    if (usedKeys.has(key) || seenSingleSourceTopic(typeId,topic,usedKeys) || usedTitles.has(titleKey(topic.title)) || options.usedEditorialTopics?.has(seedTopicKey(typeId, topic))) continue;
    try {
      const sources = [];
      for (const reference of topic.sources) sources.push(await officialSource(reference, options));
      return await buildGrounded(typeId, topic, sources, options);
    } catch (error) { if (quotaError(error)) throw error; errors.push(`${topic.id}: ${String(error.message || error).slice(0, 150)}`); }
  }
  if (typeId === 'historical_comparisons') {
    const comparison = await buildComparisonPool(options, usedKeys, usedTitles, errors);
    if (comparison) return comparison;
  }
  if (ARCHIVE_TYPES.has(typeId)) {
    const archive = { candidates: 0, duplicates: 0 };
    const article = await buildFromOfficialArchive(typeId, options, usedKeys, usedTitles, errors, archive);
    if (article) return article;
    // Nothing new after a successful archive read is an editorial skip, not a
    // provider or writer failure. Never infer this from a nested error message.
    if (!errors.length) throw Object.assign(new Error('No fresh eligible archive topic'), { code: 'ARCHIVE_EXHAUSTED', archive });
    throw Object.assign(new Error(`ARCHIVE_BUILD_FAILED:${errors.join(' | ')}`), { code: 'ARCHIVE_BUILD_FAILED', archive });
  }
  throw new Error(`NO_ELIGIBLE_CONTENT:${errors.join(' | ') || 'all curated and archive topics used'}`);
}

async function buildNews(typeId, options, usedKeys, usedTitles) {
  const fetcher = textFetcher(options), entries = [], errors = [];
  const discovery = await Promise.allSettled([...MEDIA_FEEDS.map(feed=>cachedArchive(options,`news:${feed}`,async()=>{
    const xml=await fetcher(feed);
    if(!/<(?:rss|rdf:RDF)\b/i.test(xml))throw new Error(`NEWS_FEED_UNREADABLE:${new URL(feed).hostname}`);
    return parseRss(xml,feed);
  })),(async()=>{
    const items=clubIndexEntries(await fetcher(CLUB_INDEX[typeId]),typeId);
    if(!items.length)throw new Error('CLUB_INDEX_UNREADABLE');
    return items;
  })()]);
  discovery.forEach(result=>{if(result.status==='fulfilled')entries.push(...result.value);else if(quotaError(result.reason))throw result.reason;else errors.push(String(result.reason?.message||result.reason).slice(0,105));});
  const candidates=[], seen=new Set(), remaining = new Set(entries);
  while (remaining.size) {
    const candidate=selectNewsCandidate([...remaining],typeId,options.now||new Date(),usedKeys);
    if(!candidate)break;
    remaining.delete(candidate);
    const url=newsUrl(candidate.url);
    if(!seen.has(url)){seen.add(url);candidates.push({...candidate,url});}
  }
  const prefix=typeId==='transfer_analysis'?'كواليس الانتقالات':'مواهب المستقبل';
  const now=options.now||new Date(), ageLimit=NEWS_RULES[typeId].maxAgeMs;
  const detailErrors=[];
  const maxAi = Number.isInteger(options.maxAiCandidates) && options.maxAiCandidates > 0 ? options.maxAiCandidates : DEFAULT_MAX_AI_CANDIDATES;
  let aiTried = 0;
  for (const candidate of candidates) {
    if (aiTried >= maxAi) break;
    const title=`${prefix}: ${candidate.title}`.slice(0,110);
    if (usedTitles.has(titleKey(title))) continue;
    try {
      const html=await fetcher(candidate.url);
      const official=candidate.clubIndex ? parseOfficialClubArticle(html,candidate,typeId,now,ageLimit,articleText) : null;
      if(candidate.clubIndex&&!official) continue;
      const text=official?.text || articleText(html);
      if (wordCount(text) < (official&&typeId==='future_talents'?160:NEWS_RULES[typeId].minSourceWords)) continue;
      const reportTitle=official?.title || candidate.title;
      const image=extractOgImage(html, candidate.url);
      const source={title:reportTitle,url:candidate.url,text,role:official?.role||'تقرير إعلامي',...(image?{image}:{})};
      const status=typeId==='transfer_analysis'?(official?'رسمي':classifyTransferReport(candidate)):(official?'تقرير رسمي للنادي':'تقرير إعلامي');
      aiTried++;
      const article=await buildGrounded(typeId,{id:hash(candidate.url),title,topic:reportTitle,dynamicTitle:true,status,description:`${prefix}: قراءة تستند إلى النص المنشور وتفصل الوقائع عن الاستنتاج.`},[source],options);
      if (!usedTitles.has(titleKey(article.title))) return article;
    } catch (error) { if (quotaError(error)) throw error; detailErrors.push(String(error.message || error).slice(0, 105)); }
  }
  const hasReadableMedia=discovery.slice(0,MEDIA_FEEDS.length).some(x=>x.status==='fulfilled');
  if(detailErrors.length||(!hasReadableMedia&&errors.length))throw new Error(`NEWS_DISCOVERY_OR_BUILD_FAILED:${[...detailErrors,...errors].join(' | ')}`);
  throw new Error('NO_ELIGIBLE_CONTENT:no fresh matching report');
}

export async function buildTypeArticle(typeId, options = {}, usedKeys = new Set(), usedTitles = new Set()) {
  if (!AUTOMATED_TYPE_IDS.includes(typeId)) throw new Error(`TYPE_NOT_HANDLED_HERE:${typeId}`);
  return CURATED_TOPICS[typeId] ? buildCurated(typeId, options, usedKeys, usedTitles) : buildNews(typeId, options, usedKeys, usedTitles);
}
export function contentKeys(posts) { const keys = new Set(); for (const post of posts || []) for (const match of String(post.content || '').matchAll(/KOROVA_CONTENT_KEY:([a-z_]+:[A-Za-z0-9_-]+);/g)) keys.add(match[1]); return keys; }
export function postTypeIds(post) {
  const content = String(post?.content || ''), labels = new Set(post?.labels || []);
  const marker = content.match(/<!--\s*KOROVA_CONTENT_TYPE:([a-z_]+);/)?.[1];
  // A team's ordinary tag or a History label does not complete a Seven Types slot.
  if (DAILY_TYPE_IDS.includes(marker)) return [marker];
  return CONTENT_TYPES.filter(type => labels.has(type.label)).map(type => type.id);
}
function dayKey(value) { const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value)), get = type => parts.find(x => x.type === type)?.value || ''; return `${get('year')}-${get('month')}-${get('day')}`; }
function requiredGoogle(env) { const missing = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN'].filter(x => !String(env[x] || '').trim()); if (missing.length) throw new Error(`GOOGLE_OAUTH_ENV_MISSING:${missing.join(',')}`); }
export async function listAllBloggerPosts(fetchPage) {
  const posts = [];
  for (const status of ['LIVE', 'DRAFT']) {
    let pageToken = ''; const seenTokens = new Set();
    while (true) {
      if (pageToken && seenTokens.has(pageToken)) throw new Error(`BLOGGER_PAGE_TOKEN_LOOP:${status}`);
      if (pageToken) seenTokens.add(pageToken);
      const data = await fetchPage(status, pageToken);
      posts.push(...(data.items || [])); pageToken = data.nextPageToken || '';
      if (!pageToken) break;
    }
  }
  return posts;
}
async function makeBlogger(env) {
  requiredGoogle(env);
  const token = await fetchJson('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: env.GOOGLE_REFRESH_TOKEN, grant_type: 'refresh_token' }).toString() });
  if (!token.access_token) throw new Error('GOOGLE_TOKEN_MISSING');
  const blogId = String(env.CONTENT_BLOG_ID || env.HISTORY_BLOG_ID || env.KH_NEWS_BLOG_ID || env.BLOG_ID || '5853455550669758392'), base = `https://www.googleapis.com/blogger/v3/blogs/${encodeURIComponent(blogId)}/posts`, headers = { Authorization: `Bearer ${token.access_token}` };
  return {
    async listPosts() {
      return listAllBloggerPosts(async (status, pageToken) => {
        const query = new URLSearchParams({ status, maxResults: '100', fetchBodies: 'true' });
        if (pageToken) query.set('pageToken', pageToken);
        return fetchJson(`${base}?${query}`, { headers });
      });
    },
    async publish(article) {
      const topic = article.editorialKey ? `<!-- KOROVA_EDITORIAL_TOPIC:${article.editorialKey}; -->\n` : "";
      const content = `<!-- KOROVA_CONTENT_TYPE:${article.typeId};KOROVA_CONTENT_KEY:${article.key}; -->\n${topic}${article.html}`;
      const data = await fetchJson(`${base}?isDraft=false`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'blogger#post', title: article.title, content, labels: [...new Set([article.label, 'مقالات', 'KOROVA أصلي', 'كرة القدم'])].slice(0, 8) }) });
      if (!data.id || !data.url) throw new Error('BLOGGER_CONFIRMATION_MISSING'); return data;
    },
  };
}
async function writeSummary(path, result) {
  if (!path) return;
  const lines = ['\n## KOROVA – الأنواع السبعة\n'];
  if (result.reason === 'published') lines.push(`- **النوع:** ${result.label}`, `- **العنوان:** ${result.title}`, `- **[فتح التدوينة](${result.url})**`, `- **وصف SEO للنسخ اليدوي:** ${result.description}`);
  else if (result.reason === 'preview') lines.push(`معاينة بلا نشر: **${result.label} — ${result.title}**`);
  else if (result.reason === 'delegated_preview') lines.push(`- **${result.label}:** ${result.title}.`);
  else if (result.reason === 'completed') {
    lines.push(`اكتملت الدورة: **${result.published} مقالات جديدة**؛ الحد اليومي لكل صنف مستقل.`);
    const status = { published: 'نُشر', preview: 'معاينة بلا نشر', already_covered: 'منشور اليوم', numbers_live_disabled: 'نشر الأرقام تحكي غير مفعّل', no_eligible_content: 'لا موضوع مؤهل', no_eligible_match: 'لا مباراة مؤهلة', daily_limit: 'الحد اليومي', already_published: 'سبق النشر', numbers_failed: 'تعذّر تشغيل الأرقام تحكي', build_or_source_failed: 'تعذّر التحقق من المادة أو توليدها' };
    for (const item of result.results) lines.push(`- **${item.label}:** ${status[item.reason] || item.reason}${item.url ? ` — [فتح المقال](${item.url})` : ''}${item.archive ? ` — مرشحو الأرشيف: ${item.archive.candidates}؛ المكرر: ${item.archive.duplicates}` : ''}`);
    if (Array.isArray(result.errors) && result.errors.length) {
      lines.push('', '### تفاصيل الأخطاء');
      for (const err of result.errors) lines.push(`- \`${String(err).replace(/[`\r\n]+/g, ' ').slice(0, 380)}\``);
    }
  }
  else lines.push('لا يوجد موضوع صالح جديد لهذا الصنف.');
  const { appendFile } = await import('node:fs/promises'); await appendFile(path, lines.join('\n') + '\n');
}
export async function runSevenTypes(options = {}) {
  const env = options.env || process.env, now = options.now instanceof Date ? options.now : new Date(), publish = options.publish === true;
  const blogger = options.blogger || (publish ? await makeBlogger(env) : null), posts = options.posts || (blogger ? await blogger.listPosts() : []);
  const keys = contentKeys(posts), titles = new Set(posts.map(x => titleKey(x.title || '')).filter(Boolean)), today = dayKey(now);
  const covered = new Set(posts.filter(x => x.published && (!x.status || String(x.status).toUpperCase() === 'LIVE') && Number.isFinite(Date.parse(x.published)) && dayKey(x.published) === today).flatMap(postTypeIds));
  const requested = String(options.typeId || env.CONTENT_TYPE || 'auto').trim();
  if (requested !== 'auto' && !DAILY_TYPE_IDS.includes(requested)) throw new Error('INVALID_CONTENT_TYPE');
  const order = requested === 'auto' ? [...DAILY_TYPE_IDS] : [requested], results = [], errors = [];
  const usedEditorialTopics = existingEditorialTopics(posts);
  const buildOptions = { ...options, env, now, usedEditorialTopics, archiveCache: options.archiveCache || {} };
  for (const typeId of order) {
    const type = typeOf(typeId);
    if (covered.has(typeId)) { results.push({ ok: true, published: 0, reason: 'already_covered', typeId, label: type.label }); continue; }
    if (typeId === 'numbers_tell') {
      if (publish && String(env.SEVEN_NUMBERS_LIVE).trim().toLowerCase() !== 'true') {
        results.push({ ok: true, published: 0, reason: 'numbers_live_disabled', typeId, label: type.label }); continue;
      }
      try {
        const runNumbers = options.runNumbersImpl || (await import('./seven-types-numbers-auto.mjs')).runBeyondFootballAuto;
        const output = await runNumbers({ env, now, preview: !publish, summaryPath: null, ...(!publish?{posts}:{}) });
        if (!output || output.ok === false) throw new Error(output?.reason || 'INVALID_NUMBERS_RESULT');
        if (!publish && output.reason === 'preview') {
          if (!output.html) throw new Error('INVALID_NUMBERS_PREVIEW');
          const file = 'seven-types-preview-numbers_tell.html';
          await (options.writeFileImpl || writeFile)(file, output.html, 'utf8');
          results.push({ ok: true, published: 0, reason: 'preview', typeId, label: type.label, title: output.title, file });
        } else if (publish && output.reason === 'published' && output.url) {
          results.push({ ok: true, published: 1, reason: 'published', typeId, label: type.label, title: output.title, url: output.url }); covered.add(typeId);
        } else if (['daily_limit','no_eligible_match','already_published'].includes(output.reason)) {
          results.push({ ok: true, published: 0, reason: output.reason, typeId, label: type.label });
        } else throw new Error('INVALID_NUMBERS_RESULT');
      } catch (error) {
        errors.push(`${typeId}: ${String(error.message || error).slice(0, 180)}`);
        results.push({ ok: false, published: 0, reason: 'numbers_failed', typeId, label: type.label });
      }
      continue;
    }
    let article;
    try {
      const build = options.buildArticleImpl || buildTypeArticle;
      article = await build(typeId, buildOptions, keys, titles);
      if (!article?.html || !article.title || !article.text || article.typeId !== typeId) throw new Error('INVALID_BUILT_ARTICLE');
      if (article.editorialKey && usedEditorialTopics.has(article.editorialKey)) throw new Error('NO_ELIGIBLE_CONTENT:editorial topic already used');
    } catch (error) {
      if (quotaError(error)) throw error;
      const message = String(error.message || error).slice(0, 360);
      const skipped = error?.code === 'ARCHIVE_EXHAUSTED' || /^NO_ELIGIBLE_CONTENT:(?:no fresh matching report|all curated and archive topics used|editorial topic already used)$/.test(message);
      if (!skipped) errors.push(`${typeId}: ${message}`);
      results.push({ ok: skipped, published: 0, reason: skipped ? 'no_eligible_content' : 'build_or_source_failed', typeId, label: type.label, ...(error?.archive ? { archive: error.archive } : {}) });
      continue;
    }
    if (publish) {
      const posted = await blogger.publish(article), result = { ok: true, published: 1, reason: 'published', typeId, label: article.label, title: posted.title || article.title, url: posted.url, description: article.description, words: article.words };
      results.push(result); covered.add(typeId); keys.add(article.key); titles.add(titleKey(article.title)); if (article.editorialKey) usedEditorialTopics.add(article.editorialKey); await writeSummary(options.summaryPath, result); continue;
    }
    const file = `seven-types-preview-${typeId}.html`;
    await (options.writeFileImpl || writeFile)(file, `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>${esc(article.title)}</title><body style="margin:0;background:#070b10">${article.html}</body></html>`, 'utf8');
    const result = { ok: true, published: 0, reason: 'preview', typeId, label: article.label, title: article.title, file, words: article.words };
    results.push(result); covered.add(typeId); await writeSummary(options.summaryPath, result);
  }
  const result = { ok: errors.length === 0, published: results.filter(x => x.reason === 'published').length, reason: 'completed', results, errors };
  await writeSummary(options.summaryPath, result); return result;
}
async function main() {
  const args = process.argv.slice(2), index = args.indexOf('--type');
  const result = await runSevenTypes({ publish: args.includes('--publish'), typeId: index >= 0 ? args[index + 1] : 'auto', summaryPath: process.env.GITHUB_STEP_SUMMARY });
  console.log(JSON.stringify(result, null, 2));
  if (result.ok) return;
  /* فشل صنف واحد لا يعني فشل الدورة كلها: الأحمر فقط حين لم يُنتج أي صنف شيئًا. */
  const results = Array.isArray(result.results) ? result.results : [];
  const failed = results.filter(x => x.ok === false);
  const produced = results.filter(x => x.ok === true || x.reason === 'published').length;
  const hard = failed.length > 0 && produced === 0;
  const message = 'published=' + result.published + ' produced=' + produced + ' failed=' + failed.map(x => x.typeId + ':' + x.reason).join(',') + ' errors=' + (result.errors || []).join(' | ').slice(0, 700);
  console.log((hard ? '::error title=seven-types::' : '::warning title=seven-types-partial::') + message);
  if (hard) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => { console.error(JSON.stringify({ ok: false, error: String(error.message || error) }, null, 2)); process.exitCode = 1; });
