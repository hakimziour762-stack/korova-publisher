#!/usr/bin/env node
/**
 * KOROVA — seven editorial series, official-source first, no fixed word count.
 * One article per type per day; existing Beyond Football extras remain intact.
 */
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const CONTENT_TYPES = Object.freeze([
  { id: 'tactical_secrets', number: 1, label: 'أسرار التكتيك', series: 'KOROVA TACTICS', owner: 'seven-types', accent: '#e7aa20', brief: 'اشرح التنظيم وبناء اللعب والضغط والتحولات ونقاط القوة والثغرات. لا تستنتج أسلوبًا من لقطة منفردة؛ اربط الاستنتاج بمبدأ أو مشهد موثق.' },
  { id: 'historical_comparisons', number: 2, label: 'المقارنات التاريخية', series: 'KOROVA COMPARISONS', owner: 'seven-types', accent: '#8fc5ff', brief: 'قارن بالمعايير نفسها: الدور، الفترة، الأرقام، الألقاب، التأثير والمباريات الكبرى. افصل أفضل فترة عن الإجمالي ولا تجعلها تصويتًا.' },
  { id: 'transfer_analysis', number: 3, label: 'كواليس الانتقالات', series: 'KOROVA TRANSFER ROOM', owner: 'seven-types', accent: '#72d6a0', brief: 'ابدأ بحالة الخبر: رسمي أو مفاوضات أو تقرير إعلامي. حلل الدور والملاءمة والمنافسة والمخاطر، ولا تضف عقدًا أو رسمًا أو تأكيدًا غير منشور. لا تفترض سعرًا أو مدة تفاوض أو سبب قرار نادٍ، ولا تستدعِ صفقات أو أندية أو مدنًا من خارج المصدر.' },
  { id: 'unforgettable_stories', number: 4, label: 'قصص لا تُنسى', series: 'KOROVA LEGENDS', owner: 'seven-types', accent: '#f0a36c', brief: 'ابنِ القصة بالسياق والرهان والظروف واللحظات المفصلية والقرارات والنهاية والأثر التاريخي. لا تسرد الأهداف وحدها ولا تضف ردود فعل غير موثقة.' },
  { id: 'algerian_memory', number: 5, label: 'ذاكرة الكرة الجزائرية', series: 'KOROVA DZ HISTORY', owner: 'seven-types', accent: '#69c788', brief: 'اربط الواقعة بهوية الكرة الجزائرية ومسار المنتخب أو النادي، مع سياقها ونتائجها وأثرها. ميّز الواقعة الرسمية عن القراءة التحريرية.' },
  { id: 'numbers_tell', number: 6, label: 'الأرقام تحكي', series: 'KOROVA DATA LAB', owner: 'beyond-football-auto', accent: '#b69ae7', brief: 'الأرقام والأحداث من Worker الموقع فقط، مع تعريف المؤشر والعينة والمصدر والاستنتاج المنفصل عن الرقم.' },
  { id: 'future_talents', number: 7, label: 'مواهب المستقبل', series: 'KOROVA SCOUTING', owner: 'seven-types', accent: '#f1d36a', brief: 'العمر والنادي والمركز والدقائق والمهارات فقط إذا وردت بالمصدر. ناقش القوة والتطور والدور الممكن، ولا تقدم النجومية المستقبلية كحقيقة.' },
]);
export const AUTOMATED_TYPE_IDS = Object.freeze(CONTENT_TYPES.filter(x => x.owner === 'seven-types').map(x => x.id));
export const DAILY_TYPE_IDS = Object.freeze(CONTENT_TYPES.map(x => x.id));

const FTC = 'https://www.fifatrainingcentre.com';
const CAF = 'https://www.cafonline.com';
export const TACTICAL_COMPETITIONS = Object.freeze({
  'world-cup': { label: 'كأس العالم', priority: 115, currentBonus: 25 },
  euro: { label: 'كأس أمم أوروبا', priority: 112, currentBonus: 26 },
  'copa-america': { label: 'كوبا أمريكا', priority: 112, currentBonus: 24 },
  afcon: { label: 'كأس أمم إفريقيا', priority: 112, currentBonus: 22 },
  ucl: { label: 'دوري أبطال أوروبا', priority: 125 },
  'premier-league': { label: 'الدوري الإنجليزي', priority: 115 },
  'la-liga': { label: 'الدوري الإسباني', priority: 115 },
  'serie-a': { label: 'الدوري الإيطالي', priority: 115 },
  bundesliga: { label: 'الدوري الألماني', priority: 115 },
  'ligue-1': { label: 'الدوري الفرنسي', priority: 115 },
  uel: { label: 'الدوري الأوروبي', priority: 105 },
  'nations-league': { label: 'دوري الأمم الأوروبية', priority: 104 },
  'saudi-pro-league': { label: 'الدوري السعودي', priority: 95 },
  'club-world-cup': { label: 'كأس العالم للأندية', priority: 92 },
  libertadores: { label: 'كوبا ليبرتادوريس', priority: 90 },
  uecl: { label: 'دوري المؤتمر الأوروبي', priority: 88 },
  'caf-champions-league': { label: 'دوري أبطال إفريقيا', priority: 86 },
  chan: { label: 'بطولة أمم إفريقيا للمحليين', priority: 84 },
  'global-tactics': { label: 'المكتبة التكتيكية', priority: 20 },
});
const TACTICAL_ENTITIES = [
  ['algeria', 'الجزائر', ['algeria', 'algerian', 'les fennecs'], 30],
  ['argentina', 'الأرجنتين', ['argentina', 'argentinian'], 24], ['brazil', 'البرازيل', ['brazil', 'brasil', 'brazilian'], 24],
  ['france', 'فرنسا', ['france', 'french'], 24], ['spain', 'إسبانيا', ['spain', 'spanish', 'espana'], 24],
  ['england', 'إنجلترا', ['england', 'english'], 24], ['germany', 'ألمانيا', ['germany', 'german', 'deutschland'], 24],
  ['italy', 'إيطاليا', ['italy', 'italian', 'italia'], 24], ['portugal', 'البرتغال', ['portugal', 'portuguese'], 24],
  ['netherlands', 'هولندا', ['netherlands', 'holland', 'dutch'], 24], ['uruguay', 'الأوروغواي', ['uruguay', 'uruguayan'], 22],
  ['morocco', 'المغرب', ['morocco', 'moroccan', 'maroc'], 22], ['senegal', 'السنغال', ['senegal', 'senegalese'], 22],
  ['egypt', 'مصر', ['egypt', 'egyptian'], 22], ['nigeria', 'نيجيريا', ['nigeria', 'nigerian'], 22],
  ['real-madrid', 'ريال مدريد', ['real madrid', 'realmadrid'], 24], ['barcelona', 'برشلونة', ['barcelona', 'barca', 'fc barcelona'], 24],
  ['atletico-madrid', 'أتلتيكو مدريد', ['atletico madrid', 'atletico de madrid', 'atleti'], 24],
  ['man-city', 'مانشستر سيتي', ['manchester city', 'man city', 'mancity'], 24], ['liverpool', 'ليفربول', ['liverpool'], 24],
  ['arsenal', 'أرسنال', ['arsenal'], 24], ['man-united', 'مانشستر يونايتد', ['manchester united', 'man united', 'man utd'], 24],
  ['chelsea', 'تشيلسي', ['chelsea'], 24], ['tottenham', 'توتنهام', ['tottenham', 'spurs'], 22],
  ['inter', 'إنتر', ['inter milan', 'internazionale', 'inter'], 24], ['milan', 'ميلان', ['ac milan', 'milan'], 24],
  ['juventus', 'يوفنتوس', ['juventus', 'juve'], 24], ['napoli', 'نابولي', ['napoli', 'naples'], 24], ['roma', 'روما', ['as roma', 'roma'], 22],
  ['bayern', 'بايرن ميونخ', ['bayern munich', 'bayern munchen', 'bayern'], 24], ['dortmund', 'دورتموند', ['borussia dortmund', 'dortmund', 'bvb'], 24],
  ['leverkusen', 'ليفركوزن', ['bayer leverkusen', 'leverkusen'], 24], ['psg', 'باريس سان جيرمان', ['paris saint germain', 'psg', 'paris sg'], 24],
  ['al-hilal', 'الهلال', ['al hilal', 'alhilal'], 22], ['al-nassr', 'النصر', ['al nassr', 'alnassr'], 22],
  ['al-ittihad', 'الاتحاد', ['al ittihad', 'alittihad'], 22], ['al-ahli', 'الأهلي', ['al ahli', 'alahli'], 22],
].map(([id, label, aliases, weight]) => ({ id, label, aliases, weight }));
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
  ],
};
const FEEDS = ['https://www.theguardian.com/football/rss', 'https://feeds.bbci.co.uk/sport/football/rss.xml'];
const TRANSFER_RX = /\b(?:transfer|signs?|signing|signed|joins?|joined|bid|offer|loan|clause|move|linked|interest|window|fee|agent|free agent)\b/i;
const TALENT_RX = /wonderkid|teenager|teenage|youngsters?|starlet|prospect|academy|under[- ]?21|u[- ]?21|breakthrough|young talents?/i;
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
const ALGERIAN_LABELS = new Set(['مولودية الجزائر', 'شبيبة القبائل', 'وفاق سطيف', 'شباب قسنطينة', 'رابح ماجر', 'لخضر بلومي', 'جمال بلماضي']);
const OFFICIAL_HOSTS = /(?:^|\.)(?:fifa\.com|fifatrainingcentre\.com|uefa\.com|cafonline\.com|faf\.dz|premierleague\.com|laliga\.com|bundesliga\.com|legaseriea\.it|ligue1\.com|spl\.com\.sa|conmebol\.com|copaamerica\.com|rfef\.es|dfb\.de)$/i;
const ARCHIVE_TYPES = new Set(['tactical_secrets', 'historical_comparisons', 'unforgettable_stories', 'algerian_memory']);
const TRAINING_INDEXES = [
  `${FTC}/en/`,
  `${FTC}/en/game/the-game.php`,
  `${FTC}/en/game/tournament-observations.php`,
  `${FTC}/en/practice/elite.php`,
  `${FTC}/en/practice/talent_development.php`,
  `${FTC}/en/resources/game-library/index.php`,
  `${FTC}/en/fifa-world-cup-2026/tournament-page--fifa-world-cup-2026.php`,
];
const TACTICAL_INDEXES = [
  { url: 'https://www.uefa.com/uefachampionsleague/news/', competition: 'ucl', include: /^\/uefachampionsleague\/news\//i },
  { url: 'https://www.uefa.com/uefaeuropaleague/news/', competition: 'uel', include: /^\/uefaeuropaleague\/news\//i },
  { url: 'https://www.uefa.com/uefaconferenceleague/news/', competition: 'uecl', include: /^\/uefaconferenceleague\/news\//i },
  { url: 'https://www.uefa.com/uefanationsleague/news/', competition: 'nations-league', include: /^\/uefanationsleague\/news\//i },
  { url: 'https://www.uefa.com/uefaeuro/news/', competition: 'euro', include: /^\/uefaeuro\/news\//i },
  { url: 'https://www.laliga.com/en-GB/news', competition: 'la-liga', include: /^\/en-GB\/(?:news|match|beyondstats)\//i },
  { url: 'https://www.laliga.com/en-GB/laliga-easports/results', competition: 'la-liga', include: /^\/en-GB\/match\//i },
  { url: 'https://www.bundesliga.com/en/bundesliga/news', competition: 'bundesliga', include: /^\/en\/bundesliga\/news\//i },
  { url: 'https://en.legaseriea.it/serie-a', competition: 'serie-a', include: /^\/serie-a\/(?:news|match)\//i },
  { url: 'https://en.legaseriea.it/serie-a/news', competition: 'serie-a', include: /^\/serie-a\/(?:news|match)\//i },
  { url: 'https://www.spl.com.sa/en/news', competition: 'saudi-pro-league', include: /^\/en\/news\//i },
  { url: 'https://www.conmebol.com/noticias/', include: /^\/(?:noticias|es)\//i, exclude: /^\/noticias-argentina\/?$/i },
  { url: 'https://copaamerica.com/en/copa-america-2024/matches', competition: 'copa-america', include: /^\/en\/copa-america-2024\/matches\/match-/i },
];
const TACTICAL_SITEMAPS = [
  { url: 'https://www.premierleague.com/en/sitemap/news.xml', competition: 'premier-league', include: /^\/en\/news\/\d+\//i },
  { url: 'https://ligue1.com/api/sitemap/sitemap-articles-l1-en', competition: 'ligue-1', include: /^\/en\/articles\/l1_article_/i },
];
const TACTICAL_REFERENCE_ENTRIES = [
  { url: 'https://www.uefa.com/uefachampionsleague/news/02a6-20d7f1dee946-a9e92820d7fc-1000--read-the-official-2025-26-technical-reports/', title: 'Read the official 2025/26 UEFA Champions League technical reports', competition: 'ucl', date: '2026-06-12T00:00:00Z' },
  { url: 'https://www.uefa.com/uefaeuropaleague/news/02a5-20997d1f4081-9b506d718627-1000--europa-league-performance-insights-how-unai-emery-s-tactical/', title: 'Europa League Performance Insights: Unai Emery tactical adjustments', competition: 'uel', date: '2026-05-11T00:00:00Z' },
  { url: 'https://www.uefa.com/uefanationsleague/news/029a-1def9aef1ac0-b45c673cf084-1000--uefa-nations-league-insights-ruthless-spain-and-france-att/', title: 'UEFA Nations League tactical insights: Spain and France attacking', competition: 'nations-league', date: '2025-06-08T00:00:00Z' },
  { url: 'https://www.uefa.com/uefaeuro/history/news/0291-1bde164db7c4-e4b2f7db6f83-1000--euro-2024-technical-report/', title: 'EURO 2024 technical report: tactical and technical trends', competition: 'euro', date: '2024-09-16T00:00:00Z' },
  { url: 'https://www.uefa.com/uefaconferenceleague/news/0297-1d46baea6f17-70fa2976b38e-1000--uefa-conference-league-tactical-analysis-how-real-betis-sw/', title: 'UEFA Conference League tactical analysis: Real Betis collective structure', competition: 'uecl', date: '2025-03-14T00:00:00Z' },
  { url: 'https://www.premierleague.com/en/news/4625340/analysis-where-chelsea-v-man-city-will-be-won-and-lost', title: 'Analysis: Where Chelsea v Man City will be won and lost', competition: 'premier-league', date: '2026-04-11T00:00:00Z' },
  { url: 'https://rfef.es/en/noticias/match-report-an-ode-to-football-as-spain-reach-the-grand-final', title: 'MATCH REPORT | Spain 5-4 France: Nations League semi-final', competition: 'nations-league', date: '2025-06-05T00:00:00Z' },
  { url: 'https://rfef.es/en/noticias/match-report-glorious-spain-reach-nations-league-final-four', title: 'MATCH REPORT | Spain 3-3 Netherlands: Nations League quarter-final', competition: 'nations-league', date: '2025-03-23T00:00:00Z' },
  { url: 'https://rfef.es/en/noticias/match-report-spain-reach-immortality', title: 'MATCH REPORT | Spain 2-1 England: EURO 2024 final', competition: 'euro', date: '2024-07-14T00:00:00Z' },
  { url: 'https://rfef.es/en/noticias/match-report-spain-give-themselves-a-shot-at-glory-2-1', title: 'MATCH REPORT | Spain 2-1 France: EURO 2024 semi-final', competition: 'euro', date: '2024-07-09T00:00:00Z' },
  { url: 'https://www.dfb.de/news/detail/traum-geplatzt-dfb-team-unterliegt-spanien-262938', title: 'MATCH REPORT | Spain 2-1 Germany: EURO 2024 quarter-final', competition: 'euro', date: '2024-07-05T00:00:00Z' },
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
const TACTICAL_RX = /analy|tactic|technical|press|possession|build|transition|attack|defen[cs]e|midfield|compact|counter|passing|receiving|movement|space|width|depth|line|block|goal.kick|set.play|set.piece|corner|scanning|switch|intercept|tackle|position|formation|outplaying|combination|playmaker|number.9|expected.goals|\bxg\b|match.report|statistics|shape|system|review|derby|clash|t[áa]ctic|an[áa]lisis|presi[óo]n|posesi[óo]n|transici|defensa|ataque|formaci[óo]n/i;
const TACTICAL_MATCH_RX = /\/(?:match-report|match-sheet|match|matches|partido)\//i;
const TACTICAL_EXCLUDE_RX = /match-report-hub|tournament-page--|video-highlights|watch-matchday|highlights|fantasy|\bfpl\b|mercato|transfer|injur/i;
const STORY_CUE_RX = /history|historic|classic|remember|recall|retro|story|greatest|best|legend|icon|anniversary|years?.ago|on.this.day|throwback|magic|miracle|shock|upset|comeback|heartbreak|glory|heroes|memorable|unforgettable|debut|first|final|title|champion/i;
const STORY_CONTEXT_RX = /worldcup|world.cup|africa.cup|afcon|champions.league|olympic/i;
const ALGERIAN_RX = /algeria|algerian|madjer|belloumi|belmadi|mahrez|slimani|bougherra|halilhodzic/i;
const ARCHIVE_EXCLUDE_RX = /where.to.watch|tickets?|broadcast|volunteer|referee|tournament draw|final draw|qualifying draw|group draw|draw ceremony|draw for the|draw made|draw takes place|squad|fixture|schedule|stadium|fan.park|festival|trophy.tour|newsletter|sign.up|privacy|terms.of.service|landing.page|home\.php|index\.php/i;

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
const GROUNDED_NAME_GUARDS = [
  [/أولد ترافورد|old trafford/i, /old trafford/i, 'أولد ترافورد'],
  [/جوديسون بارك|goodison park/i, /goodison park/i, 'جوديسون بارك'],
  [/هيل ديكنسون|hill dickinson/i, /hill dickinson/i, 'هيل ديكنسون'],
  [/غلاسكو|glasgow/i, /glasgow/i, 'غلاسكو'],
  [/ماراكانا|maracan/i, /maracan/i, 'ماراكانا'],
  [/ويمبلي|wembley/i, /wembley/i, 'ويمبلي'],
  [/كامب نو|camp nou/i, /camp nou/i, 'كامب نو'],
  [/برنابيو|bernab/i, /bernab/i, 'سانتياغو برنابيو'],
  [/أنفيلد|آنفيلد|anfield/i, /anfield/i, 'أنفيلد'],
  [/سان سيرو|san siro/i, /san siro/i, 'سان سيرو'],
  [/ريال مدريد|real madrid/i, /real madrid/i, 'ريال مدريد'],
  [/برشلونة|barcelona/i, /barcelona/i, 'برشلونة'],
  [/مانشستر سيتي|manchester city/i, /manchester city|man city/i, 'مانشستر سيتي'],
  [/مانشستر يونايتد|manchester united/i, /manchester united|man united/i, 'مانشستر يونايتد'],
  [/إيفرتون|everton/i, /everton/i, 'إيفرتون'],
  [/نيوكاسل|newcastle/i, /newcastle/i, 'نيوكاسل'],
  [/رينجرز|rangers/i, /rangers/i, 'رينجرز'],
];
function unsupportedGroundedNames(text, sourceRaw) {
  return GROUNDED_NAME_GUARDS.filter(([mention, inSource]) => mention.test(text) && !mention.test(sourceRaw) && !inSource.test(sourceRaw)).map(([, , label]) => label);
}
export function validateGroundedText(text, sourceRaw) {
  const value = String(text || '').trim(), structure = blocks(value);
  const headings = structure.filter(x => x.kind === 'heading').length;
  const paragraphs = structure.filter(x => x.kind === 'p' && x.text.length >= 70).length;
  if (!value) return { ok: false, reason: 'النص فارغ' };
  if (/<[a-z][^>]*>|```|https?:\/\//i.test(value)) return { ok: false, reason: 'HTML أو رابط أو كتلة كود في النص' };
  if (headings < 3 || paragraphs < 5) return { ok: false, reason: 'البنية تحتاج ثلاثة عناوين وخمس فقرات مفيدة على الأقل' };
  const unknown = [...numberSet(value)].filter(n => !numberSet(sourceRaw).has(n));
  if (unknown.length) return { ok: false, reason: `أرقام خارج المصدر: ${unknown.slice(0, 6).join('، ')}` };
  const unsupportedNames = unsupportedGroundedNames(value, sourceRaw);
  if (unsupportedNames.length) return { ok: false, reason: `أسماء خارج المصدر: ${unsupportedNames.slice(0, 5).join('، ')}` };
  if (copiedPhrase(sourceRaw, value)) return { ok: false, reason: 'مقطع منسوخ من المصدر' };
  return { ok: true, words: wordCount(value), headings, paragraphs };
}
async function fetchJson(url, options = {}) {
  const response = await fetch(url, { method: options.method || 'GET', headers: { 'User-Agent': 'KorovaContentTypes/2.0', ...(options.headers || {}) }, body: options.body, signal: AbortSignal.timeout(options.timeoutMs || 180000) });
  const text = await response.text();
  if (!response.ok) { const error = new Error(`HTTP ${response.status}: ${new URL(url).hostname}`); error.status = response.status; throw error; }
  try { return text ? JSON.parse(text) : {}; } catch { throw new Error(`JSON غير صالح: ${new URL(url).hostname}`); }
}
async function fetchText(url, fetchImpl = fetch) {
  const response = await fetchImpl(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36 Korova/2.0', Accept: 'text/html,application/rss+xml,application/xml,text/xml,application/json', 'Accept-Language': 'en,ar;q=0.8' }, signal: AbortSignal.timeout(35000) });
  const text = await response.text();
  if (!response.ok) { const error = new Error(`HTTP ${response.status}: ${new URL(url).hostname}`); error.status = response.status; throw error; }
  return text;
}
function textFetcher(options = {}) { return options.fetchText || (url => fetchText(url, options.fetchImpl)); }
export async function generateAiText({ system, user, env = process.env }) {
  const provider = String(env.CONTENT_AI_PROVIDER || env.HISTORY_AI_PROVIDER || (env.NVIDIA_API_KEY ? 'nvidia' : 'gemini')).toLowerCase();
  if (provider === 'nvidia') {
    if (!env.NVIDIA_API_KEY) throw new Error('NVIDIA_API_KEY ناقص.');
    const model = env.CONTENT_AI_MODEL || env.HISTORY_AI_MODEL || 'nvidia/nemotron-3-ultra-550b-a55b';
    const data = await fetchJson('https://integrate.api.nvidia.com/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${env.NVIDIA_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.45, max_tokens: 6500 }) });
    const content = data?.choices?.[0]?.message?.content;
    return Array.isArray(content) ? content.map(x => x.text || '').join('\n') : String(content || '');
  }
  if (provider === 'gemini') {
    if (!env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY ناقص.');
    const model = String(env.CONTENT_AI_MODEL || env.HISTORY_AI_MODEL || 'gemini-3.8-flash').replace(/^models\//, '');
    const data = await fetchJson(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': env.GEMINI_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { temperature: 0.45, maxOutputTokens: 6500 } }) });
    return (data?.candidates?.[0]?.content?.parts || []).map(x => x.text || '').join('\n');
  }
  throw new Error('CONTENT_AI_PROVIDER يجب أن يكون nvidia أو gemini.');
}
function decodeXml(value) {
  return String(value ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]+);/gi, (all, entity) => {
    const table = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', trade: '™', reg: '®', copy: '©', hellip: '…', ndash: '–', mdash: '—', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', oacute: 'ó', aacute: 'á', iacute: 'í', uacute: 'ú', ouml: 'ö', uuml: 'ü', auml: 'ä', szlig: 'ß', laquo: '«', raquo: '»', times: '×', divide: '÷', deg: '°', middot: '·' };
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
    const age = timestamp - Date.parse(item.published);
    if (age < 0 || age > rule.maxAgeMs || !rule.regex.test(item.title) || NEWS_EXCLUDE[typeId].test(item.title)) return false;
    if (!/^https:\/\/(?:www\.theguardian\.com|www\.bbc\.com|www\.bbc\.co\.uk)\//i.test(item.url)) return false;
    return !usedKeys.has(`${typeId}:${hash(item.url)}`);
  }).sort((a, b) => Date.parse(b.published) - Date.parse(a.published))[0] || null;
}
export function articleText(html) {
  const source = String(html || '').replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ');
  const extract = scope => [...scope.matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(m => cleanText(decodeXml(m[2]))).filter(text => text.length >= 40 && !/cookie|newsletter|sign up|subscribe|advertisement|all rights reserved|download the app|follow us on|lp-|data-reverse|var\(--|style=|@media|_img,_|recaptcha|training centre community area|email address:|first name:|last name:|member association|community & content preferences|personal details|you have successfully updated|close window|join the global football|exclusive live content|tailored navigation|expert discussions|interactive e-learning|we[’']ve sent you an e-mail|register now to unlock/i.test(text)).join('\n');
  const preferred = source.match(/<article\b[^>]*>[\s\S]*?<\/article>/i)?.[0] || source.match(/<main\b[^>]*>[\s\S]*?<\/main>/i)?.[0] || '';
  const first = extract(preferred); if (wordCount(first) >= 120) return first.slice(0, 30000);
  const matchCenter = decodeXml(cleanText(preferred));
  if (wordCount(matchCenter) >= 120 && /formation used|match statistics|key stats|expected goals|match info|possession/i.test(matchCenter)) return matchCenter.slice(0, 30000);
  return extract(source).slice(0, 30000);
}
export function articleImages(html, pageUrl, fallbackAlt = '') {
  const source = String(html || ''), candidates = [];
  const attributes = tag => { const result = {}; for (const match of String(tag).matchAll(/([:\w-]+)\s*=\s*(["'])([\s\S]*?)\2/g)) result[match[1].toLowerCase()] = decodeXml(match[3]); return result; };
  const imageKey = value => { try { const url = new URL(value); return `${url.origin}${url.pathname}`.toLowerCase(); } catch { return value; } };
  const add = (raw, alt = '') => {
    try {
      const url = new URL(String(raw || '').trim(), pageUrl); if (url.protocol !== 'https:') return;
      url.hash = ''; const text = `${url.pathname} ${alt}`;
      if (/(?:^|[\/_\-.])(?:logos?|icons?|favicons?|sprites?|placeholders?|defaults?|generic|avatars?)(?:[\/_\-.]|$)/i.test(text) || /variant64x64|[?&](?:width|w|height|h)=64(?:\D|$)/i.test(url.href) || /\.svg(?:$|\?)/i.test(url.href)) return;
      candidates.push({ url: url.href, alt: cleanText(alt), key: imageKey(url.href) });
    } catch { /* Ignore invalid or relative-less image URLs. */ }
  };
  for (const match of source.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = attributes(match[0]), kind = String(attrs.property || attrs.name || '').toLowerCase();
    if (kind === 'og:image' || kind === 'twitter:image' || kind === 'twitter:image:src') add(attrs.content, attrs['og:image:alt'] || attrs['twitter:image:alt'] || '');
  }
  const preferred = source.match(/<article\b[^>]*>[\s\S]*?<\/article>/i)?.[0] || source.match(/<main\b[^>]*>[\s\S]*?<\/main>/i)?.[0] || source;
  for (const match of preferred.matchAll(/<img\b[^>]*>/gi)) { const attrs = attributes(match[0]); add(attrs.src || attrs['data-src'], attrs.alt || attrs.title || ''); }
  const unique = new Map();
  for (const candidate of candidates) {
    if (!unique.has(candidate.key)) unique.set(candidate.key, { url: candidate.url, alt: candidate.alt });
    else if (!unique.get(candidate.key).alt && candidate.alt) unique.get(candidate.key).alt = candidate.alt;
  }
  return [...unique.values()].slice(0, 4).map(image => ({ ...image, alt: image.alt || fallbackAlt }));
}
function isoDateParts(year, month, day) {
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return Number(year) >= 2000 && date.getUTCFullYear() === Number(year) && date.getUTCMonth() === Number(month) - 1 && date.getUTCDate() === Number(day) ? date.toISOString().slice(0, 10) : '';
}
function inferSourceDate(html, text, pageUrl) {
  const meta = String(html).match(/<meta[^>]+(?:article:published_time|datepublished|publishdate)[^>]*content=["']([^"']+)["']/i)?.[1] || String(html).match(/<time[^>]+datetime=["']([^"']+)["']/i)?.[1] || '';
  if (meta && Number.isFinite(Date.parse(meta))) return new Date(meta).toISOString().slice(0, 10);
  const iso = String(text).match(/\b20\d{2}-\d{2}-\d{2}\b/)?.[0]; if (iso) { const [year, month, day] = iso.split('-').map(Number); return isoDateParts(year, month, day); }
  const numeric = String(text).match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](20\d{2})\b/);
  if (numeric) {
    const a = Number(numeric[1]), b = Number(numeric[2]), year = Number(numeric[3]), host = new URL(pageUrl).hostname;
    const candidates = /copaamerica\.com/.test(host) ? [[b, a], [a, b]] : [[a, b], [b, a]];
    const prefix = text.slice(Math.max(0, numeric.index - 24), numeric.index).toLowerCase(), weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const expected = weekdays.findIndex(day => prefix.includes(day));
    if (expected >= 0) candidates.sort((x, y) => Math.abs(new Date(Date.UTC(year, x[0] - 1, x[1])).getUTCDay() - expected) - Math.abs(new Date(Date.UTC(year, y[0] - 1, y[1])).getUTCDay() - expected));
    for (const [month, day] of candidates) { const valid = isoDateParts(year, month, day); if (valid) return valid; }
  }
  const months = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  const named = String(text).match(new RegExp(`\\b(${Object.keys(months).join('|')})\\s+(\\d{1,2})(?:,\\s*(20\\d{2}))?`, 'i'));
  if (named) {
    const year = Number(named[3] || String(pageUrl).match(/20\d{2}/)?.[0]);
    if (year) return isoDateParts(year, months[named[1].toLowerCase()], Number(named[2]));
  }
  return '';
}
export async function officialSource(reference, options = {}) {
  const url = new URL(reference.url);
  if (!OFFICIAL_HOSTS.test(url.hostname) || url.protocol !== 'https:') throw new Error(`UNAPPROVED_SOURCE:${url.hostname}`);
  const html = await textFetcher(options)(reference.url);
  const text = articleText(html);
  if (wordCount(text) < 120) throw new Error(`OFFICIAL_SOURCE_TOO_SHORT:${reference.title}`);
  const heading = cleanText(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || ''), title = heading || reference.title;
  return { title, url: reference.url, text, date: inferSourceDate(html, text, reference.url), role: 'مصدر رسمي أو تقني', images: articleImages(html, reference.url, title) };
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
    const slug = decodeURIComponent(parts.at(-1) || '').replace(/\.php$/i, '').replace(/[-_]+/g, ' ').replace(/^l1 article \d+\s*/i, '').replace(/\s+/g, ' ').trim();
    return slug || url.hostname;
  } catch { return String(value); }
}
function archiveEntry(url, extra = {}) { return { url, title: extra.title || titleFromUrl(url), description: extra.description || '', date: extra.date || '', competition: extra.competition || '' }; }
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
async function loadTacticalIndexes(options) {
  const fetcher = textFetcher(options);
  const pages = await mapLimit(TACTICAL_INDEXES, 4, async config => {
    try { return { config, html: await fetcher(config.url) }; } catch { return { config, html: '' }; }
  });
  const entries = [];
  for (const { config, html } of pages) {
    const indexPath = new URL(config.url).pathname.replace(/\/$/, '');
    for (const match of String(html).matchAll(/<a\b[^>]*?href\s*=\s*(?:\"([^\"]+)\"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi)) {
      try {
        const raw = decodeXml(match[1] || match[2] || match[3] || ''), url = new URL(raw, config.url);
        url.hash = ''; url.search = '';
        if (url.protocol !== 'https:' || !OFFICIAL_HOSTS.test(url.hostname) || !config.include.test(url.pathname)) continue;
        if (url.pathname.replace(/\/$/, '') === indexPath || config.exclude?.test(url.pathname) || /\.(?:pdf|jpg|jpeg|png|webp|svg)$/i.test(url.pathname)) continue;
        const anchorTitle = decodeXml(cleanText(match[4])).slice(0, 220), genericTitle = /^(?:view|read|watch|more|details|live|open|click)(?:\s+(?:more|details|here|now|article|match))*\.?$/i;
        entries.push(archiveEntry(url.href, { title: anchorTitle.length >= 8 && !genericTitle.test(anchorTitle) ? anchorTitle : titleFromUrl(url.href), competition: config.competition }));
      } catch { /* Ignore malformed or non-editorial links. */ }
    }
  }
  return dedupeEntries(entries);
}
async function loadTacticalSitemaps(options) {
  const fetcher = textFetcher(options);
  const pages = await mapLimit(TACTICAL_SITEMAPS, 2, async config => {
    try { return { config, xml: await fetcher(config.url) }; } catch { return { config, xml: '' }; }
  });
  const entries = [];
  for (const { config, xml } of pages) for (const block of String(xml).matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)) {
    const url = decodeXml(block[1].match(/<loc>([\s\S]*?)<\/loc>/i)?.[1] || '').trim();
    try {
      const parsed = new URL(url); if (parsed.protocol !== 'https:' || !OFFICIAL_HOSTS.test(parsed.hostname) || !config.include.test(parsed.pathname)) continue;
      const date = decodeXml(block[1].match(/<lastmod>([\s\S]*?)<\/lastmod>/i)?.[1] || '').trim();
      entries.push(archiveEntry(parsed.href, { competition: config.competition, date }));
    } catch { /* Ignore invalid sitemap URLs. */ }
  }
  return dedupeEntries(entries);
}
async function loadFifaArchive(options) {
  const fetcher = textFetcher(options);
  const index = await fetcher(FIFA_SITEMAP_INDEX);
  const maps = [...String(index).matchAll(/<loc>(.*?)<\/loc>/gi)].map(x => decodeXml(x[1])).filter(url => /\/sitemaps\/articles\/\d+$/.test(url));
  if (!maps.length) throw new Error('FIFA_ARTICLE_SITEMAPS_MISSING');
  const pages = await mapLimit(maps, 3, async url => { try { return await fetcher(url); } catch { return ''; } });
  const entries = [];
  for (const xml of pages) for (const match of String(xml).matchAll(/<loc>(.*?)<\/loc>/gi)) {
    const url = decodeXml(match[1]);
    if (/^https:\/\/inside\.fifa\.com\//i.test(url) && !/\/(?:ar|es|fr|de|pt|it|ja|ko|id)\//i.test(url)) entries.push(archiveEntry(url));
  }
  return dedupeEntries(entries);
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
  if (typeId === 'tactical_secrets') jobs.push(
    ['tactical-references', async () => TACTICAL_REFERENCE_ENTRIES.map(entry => archiveEntry(entry.url, entry))],
    ['training', () => loadTrainingArchive(options)],
    ['tactical-indexes', () => loadTacticalIndexes(options)],
    ['tactical-sitemaps', () => loadTacticalSitemaps(options)],
    ['caf', () => loadCafArchive(options)],
  );
  if (typeId !== 'tactical_secrets') jobs.push(['fifa', () => loadFifaArchive(options)]);
  if (typeId === 'unforgettable_stories' || typeId === 'algerian_memory') jobs.push(['caf', () => loadCafArchive(options)]);
  const settled = await Promise.allSettled(jobs.map(([key, loader]) => cachedArchive(options, key, loader)));
  const entries = [], errors = [];
  settled.forEach((result, index) => { if (result.status === 'fulfilled') entries.push(...result.value); else errors.push(`${jobs[index][0]}: ${String(result.reason?.message || result.reason).slice(0, 120)}`); });
  return { entries: dedupeEntries(entries), errors };
}
export async function discoverTacticalEntries(options = {}) { return loadArchiveEntries('tactical_secrets', options); }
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
function competitionForEntry(entry) {
  const url = String(entry.url || ''), host = new URL(url).hostname, text = url.toLowerCase(), path = new URL(url).pathname.toLowerCase();
  if (/cafonline\.com/.test(host)) {
    if (/african.nations.championship|\bchan\b/.test(path)) return 'chan';
    if (/caf.champions.league/.test(path)) return 'caf-champions-league';
    if (/^\/(?:afcon|caf-africa-cup-of-nations)/.test(path)) return 'afcon';
  }
  if (/copaamerica\.com/.test(host)) return 'copa-america';
  if (/conmebol\.com/.test(host)) {
    if (/libertadores/.test(text)) return 'libertadores';
    if (/copa.america|copaam[ée]rica/.test(text)) return 'copa-america';
  }
  if (/african.nations.championship|\bchan\b/.test(text)) return 'chan';
  if (/caf.champions.league/.test(text)) return 'caf-champions-league';
  if (/uefanationsleague|nations.league/.test(text)) return 'nations-league';
  if (/uefaconferenceleague|conference.league/.test(text)) return 'uecl';
  if (/uefaeuropaleague|europa.league/.test(text)) return 'uel';
  if (/uefachampionsleague|champions.league/.test(text)) return 'ucl';
  if (/uefaeuro|euro.20\d\d/.test(text)) return 'euro';
  if (/club.world.cup|\/fcwc\//.test(text)) return 'club-world-cup';
  if (/fifa.world.cup|world.cup|worldcup/.test(text)) return 'world-cup';
  if (/africa.cup|afcon/.test(text)) return 'afcon';
  if (/libertadores/.test(text)) return 'libertadores';
  if (/copa.america|copaam[ée]rica/.test(text)) return 'copa-america';
  if (/coupe.de.france|copa.del.rey|fa.cup|dfb.pokal|coppa.italia|supercup|super.cup/.test(text)) return 'global-tactics';
  if (/premierleague\.com/.test(host)) return 'premier-league';
  if (/laliga\.com/.test(host)) return 'la-liga';
  if (/bundesliga\.com/.test(host)) return 'bundesliga';
  if (/legaseriea\.it/.test(host)) return 'serie-a';
  if (/ligue1\.com/.test(host)) return 'ligue-1';
  if (/spl\.com\.sa/.test(host)) return 'saudi-pro-league';
  return entry.competition && TACTICAL_COMPETITIONS[entry.competition] ? entry.competition : 'global-tactics';
}
function tacticalEntities(entry) {
  const text = ` ${norm(`${entry.title || ''} ${entry.url || ''}`)} `;
  return TACTICAL_ENTITIES.filter(entity => entity.aliases.some(alias => text.includes(` ${norm(alias)} `))).map(entity => entity.id);
}
function tacticalSourceQuality(entry) {
  const text = `${entry.title || ''} ${entry.url || ''}`;
  let score = 0;
  if (/analy|tactic|technical|beyond.stats|formation|pressing|build.up|transition|set.piece|t[áa]ctic|an[áa]lisis/i.test(text)) score += 22;
  if (/match.report|match.sheet|statistics|key.stats|match centre|matchday|derby|klassiker|review|comeback|\bxg\b|expected.goals/i.test(text)) score += 10;
  if (TACTICAL_MATCH_RX.test(entry.url)) score += 8;
  return score;
}
function currentTournament(entry, now) {
  const timestamp = Date.parse(entry.date), age = Number.isFinite(timestamp) ? now.getTime() - timestamp : null;
  if (age !== null && age >= -7 * 86400000 && age <= 120 * 86400000) return true;
  const years = [...String(entry.url || '').matchAll(/20\d{2}/g)].map(match => Number(match[0]));
  return years.includes(now.getUTCFullYear());
}
export function tacticalArchiveTopics(entries, options = {}) {
  const usage = options.tacticalUsage || {}, now = options.now instanceof Date ? options.now : new Date();
  return (entries || []).filter(entry => {
    try {
      const url = new URL(entry.url), text = archiveText(entry), rawText = `${entry.title || ''} ${entry.description || ''} ${entry.url || ''}`;
      if (url.protocol !== 'https:' || !OFFICIAL_HOSTS.test(url.hostname) || ARCHIVE_EXCLUDE_RX.test(text) || TACTICAL_EXCLUDE_RX.test(rawText)) return false;
      const competition = competitionForEntry(entry), trainingHost = /fifatrainingcentre\.com/.test(url.hostname);
      if (trainingHost) return TACTICAL_RX.test(text);
      return competition !== 'global-tactics' && tacticalSourceQuality(entry) > 0;
    } catch { return false; }
  }).map(entry => {
    const competition = competitionForEntry(entry), config = TACTICAL_COMPETITIONS[competition], entities = tacticalEntities(entry);
    const entityScore = entities.reduce((sum, id) => sum + (TACTICAL_ENTITIES.find(x => x.id === id)?.weight || 0), 0);
    const timestamp = Date.parse(entry.date), ageDays = Number.isFinite(timestamp) ? Math.max(0, (now.getTime() - timestamp) / 86400000) : null;
    const recency = ageDays === null ? 0 : Math.max(0, 20 - Math.floor(ageDays / 15));
    const competitionUses = Number(usage.competitions?.[competition] || 0), entityUses = entities.reduce((sum, id) => sum + Number(usage.entities?.[id] || 0), 0);
    const rotationPenalty = Math.min(30, competitionUses * 10) + Math.min(48, entityUses * 16);
    const priority = config.priority + (config.currentBonus && currentTournament(entry, now) ? config.currentBonus : 0);
    const score = priority * 1000 + entityScore + (entities.length >= 2 ? 25 : 0) + tacticalSourceQuality(entry) + recency - rotationPenalty;
    return { id: `archive-${hash(entry.url)}`, title: `أسرار التكتيك: ${entry.title}`, topic: `تحليل تكتيكي في ${config.label} انطلاقًا من المادة الرسمية: ${entry.title}`, dynamicTitle: true, sources: [{ title: entry.title, url: entry.url }], competition, entities, score, date: entry.date };
  }).sort((a, b) => b.score - a.score || (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0) || a.title.localeCompare(b.title));
}
function archiveTopics(typeId, entries, options) {
  if (typeId === 'tactical_secrets') return tacticalArchiveTopics(entries, options);
  if (typeId === 'historical_comparisons') {
    const topics = [];
    for (const [left, right] of COMPARISON_PAIRS) {
      const role = ['guardiola', 'klopp', 'ancelotti', 'mourinho'].includes(left) ? 'coach' : 'player';
      const aEntries = entityEntries(entries, left, role), bEntries = entityEntries(entries, right, role), combinations = [];
      for (const a of aEntries) for (const b of bEntries) {
        if (a.url === b.url) continue;
        const aContexts = entryContexts(a), bContexts = entryContexts(b), shared = [...aContexts].filter(x => bContexts.has(x));
        if (aContexts.size && bContexts.size && !shared.length) continue;
        combinations.push({ a, b, score: shared.length ? 5 : 0 });
      }
      combinations.sort((a, b) => b.score - a.score);
      for (const { a, b } of combinations) topics.push({ id: `archive-${hash(`${a.url}|${b.url}`)}`, title: `${ENTITY_LABELS[left]} و${ENTITY_LABELS[right]}: مقارنة من مصدرين رسميين جديدين`, topic: `مقارنة بين ${ENTITY_LABELS[left]} و${ENTITY_LABELS[right]} انطلاقًا من: ${a.title} / ${b.title}`, dynamicTitle: true, sources: [{ title: a.title, url: a.url }, { title: b.title, url: b.url }] });
    }
    return topics;
  }
  const now = options.now instanceof Date ? options.now : new Date();
  let candidates = entries.filter(entry => {
    const text = archiveText(entry);
    if (typeId === 'tactical_secrets') return /fifatrainingcentre\.com/.test(entry.url) && /\/(?:game|practice)\//.test(new URL(entry.url).pathname) && TACTICAL_RX.test(text) && !ARCHIVE_EXCLUDE_RX.test(text);
    if (!historicalEnough(entry, now) || ARCHIVE_EXCLUDE_RX.test(text)) return false;
    if (typeId === 'algerian_memory') {
      if (!ALGERIAN_RX.test(text) || /beach.soccer|futsal/i.test(text)) return false;
      const nationalContext = /algeria|algerian/i.test(text);
      return nationalContext || /history|historic|legend|career|greatest|tribute|anniversary|1982|1990|2014|2019/i.test(text);
    }
    return STORY_CONTEXT_RX.test(text);
  });
  candidates = candidates.map(entry => { const text = archiveText(entry); let score = STORY_CUE_RX.test(text) ? 2 : 0; if (/record|greatest|classic|historic|legend|tribute|anniversary|comeback|miracle|title|champion/i.test(text)) score += 3; if (typeId === 'algerian_memory' && /algeria|algerian/i.test(text) && /history|historic|title|champion|1982|1990|2014|2019/i.test(text)) score += 4; return { entry, score }; }).sort((a, b) => b.score - a.score).map(x => x.entry);
  return candidates.map(entry => {
    const prefix = typeId === 'tactical_secrets' ? 'أسرار التكتيك' : typeId === 'algerian_memory' ? 'ذاكرة الكرة الجزائرية' : 'قصة كروية موثقة';
    return { id: `archive-${hash(entry.url)}`, title: `${prefix}: ${entry.title}`, topic: `${prefix} انطلاقًا من المادة الرسمية: ${entry.title}`, dynamicTitle: true, sources: [{ title: entry.title, url: entry.url }] };
  });
}
async function buildFromOfficialArchive(typeId, options, usedKeys, usedTitles, errors) {
  const archive = await loadArchiveEntries(typeId, options); errors.push(...archive.errors);
  const topics = archiveTopics(typeId, archive.entries, options);
  for (const topic of topics) {
    const key = `${typeId}:${topic.id}`;
    if (usedKeys.has(key)) continue;
    try {
      const sources = [];
      for (const reference of topic.sources) sources.push(await officialSource(reference, options));
      const article = await buildGrounded(typeId, topic, sources, options);
      if (usedTitles.has(titleKey(article.title))) throw new Error('GENERATED_TITLE_ALREADY_USED');
      return article;
    } catch (error) { if (quotaError(error)) throw error; errors.push(`${topic.id}: ${String(error.message || error).slice(0, 120)}`); }
  }
  throw new Error(`ARCHIVE_NO_ELIGIBLE_CONTENT:${topics.length} candidates`);
}
function groundedPrompt(type, article, sources, feedback = '') {
  const packet = sources.map((source, index) => `المصدر ${index + 1} (${source.role}): ${source.title}\n${source.text}`).join('\n\n');
  return {
    system: 'أنت محرر ومحلل رياضي عربي في KOROVA. الوقائع من المصدر، والتحليل استنتاجك المنفصل، والصياغة أصلية. لا تختلق واقعة أو اسمًا أو رقمًا أو اقتباسًا أو حالة نفسية. لا تنسخ، ولا تكمل نقص المصدر بمعرفة عامة. ممنوع إدخال ملعب أو مدينة أو نادٍ أو لاعب أو بطولة أو حدث تاريخي أو مقارنة خارجية لم يرد في المصدر، حتى لو كان معروفًا. لا تحول استنتاجًا أو سببًا محتملًا إلى حقيقة قاطعة.',
    user: `السلسلة: ${type.series}\nالنوع: ${type.label}\nالعنوان المرجعي: ${article.title}\nالموضوع: ${article.topic}\nحالة المادة: ${article.status || 'وقائع موثقة'}\n\n${type.brief}\n\nاكتب مقالًا عربيًا أصليًا بالطول الذي تقتضيه الفكرة، دون حشو ودون هدف عددي للكلمات. استخدم مقدمة تحريرية، و4 إلى 7 عناوين فرعية مفيدة، وأدلة وأرقامًا عند توفرها، وخلاصة تضيف استنتاجًا حقيقيًا. ${article.dynamicTitle ? 'ابدأ بسطر TITLE: متبوعًا بعنوان عربي خاص وواضح، ثم ابدأ المقال.' : 'لا تكتب العنوان الرئيسي.'} استعمل ## و### وخمس فقرات مفيدة على الأقل، بلا روابط أو HTML أو شرح تعليمات. كل رقم يجب أن يظهر في المصدر، وكل تحليل يجب أن يبدو كاستنتاج لا كواقعة إضافية.\n\nالوقائع المسموح بها فقط:\n${packet}${feedback ? `\n\nرُفضت المسودة السابقة: ${feedback}. صحح السبب دون حشو.` : ''}`,
  };
}
const ARTICLE_IMAGE_RULES = {
  historical_comparisons: { max: 2, perSource: 1, required: 2 },
  tactical_secrets: { max: 2, perSource: 2, required: 0 },
  unforgettable_stories: { max: 3, perSource: 2, required: 0 },
  algerian_memory: { max: 3, perSource: 2, required: 0 },
  future_talents: { max: 1, perSource: 1, required: 0 },
};
function collectArticleImages(typeId, sources) {
  const rule = ARTICLE_IMAGE_RULES[typeId]; if (!rule) return [];
  const images = [], seen = new Set();
  for (const source of sources) {
    let count = 0;
    for (const image of source.images || []) {
      if (count >= rule.perSource || images.length >= rule.max) break;
      const key = String(image.url).split('?')[0].toLowerCase(); if (seen.has(key)) continue;
      seen.add(key); images.push({ ...image, alt: image.alt || source.title, sourceTitle: source.title, sourceUrl: source.url }); count++;
    }
  }
  return images;
}
function renderGallery(article) {
  const images = article.images || []; if (!images.length) return '';
  const figures = images.map(image => `<figure><img src="${esc(image.url)}" alt="${esc(image.alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"><figcaption>مصدر الصورة: <a href="${esc(image.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(image.sourceTitle)}</a></figcaption></figure>`).join('');
  return `<section class="kbf-gallery${images.length === 1 ? ' single' : ''}${article.typeId === 'historical_comparisons' ? ' kbf-compare' : ''}" aria-label="صور من المصادر">${figures}</section>`;
}
function tacticalDiagramModel(article, packet) {
  if (article.typeId !== 'tactical_secrets') return null;
  const cues = [
    [/maintaining width|\bwidth\b|switching play|switch play/i, 'العرض وتبديل اللعب'],
    [/inside channel|half.space|between the opponent.{0,80}full.back/i, 'الممر الداخلي'],
    [/overload/i, 'الكثافة ثم التحرير'],
    [/build.up|building up|play out of/i, 'البناء من الخلف'],
    [/counter.press|counterpress|gegenpressing/i, 'الضغط المرتد'],
    [/rest defence/i, 'بقية الدفاع'],
    [/low block|compact|central channel/i, 'حماية الوسط والتكتل'],
    [/transition|counter.attack/i, 'التحول والمرتدة'],
    [/set piece|corner/i, 'الكرات الثابتة'],
    [/formation used/i, 'التشكيلة وبنية الفريق'],
    [/pressing|\bpress\b/i, 'الضغط'],
  ];
  const labels = []; for (const [regex, label] of cues) if (regex.test(packet) && !labels.includes(label)) labels.push(label);
  if (labels.length < 2 || !article.sourceDate) return null;
  return { labels: labels.slice(0, 3), sourceTitle: article.sources[0]?.title || 'المصدر الرسمي', sourceUrl: article.sources[0]?.url || '', date: article.sourceDate };
}
function renderTacticalDiagram(article) {
  const model = tacticalDiagramModel(article, article.sources.map(source => source.text).join('\n'));
  if (!model) return '';
  const count = model.labels.length, positions = count === 2 ? [170, 550] : [90, 360, 630];
  const nodes = model.labels.map((label, index) => `<g><rect x="${positions[index]}" y="88" width="180" height="76" rx="16" fill="#111d28" stroke="#d9ad54" stroke-width="2"/><circle cx="${positions[index] + 90}" cy="76" r="8" fill="#d9ad54"/><text x="${positions[index] + 90}" y="126" text-anchor="middle" fill="#f4f7fa" font-size="17" font-weight="700" font-family="Cairo,Tahoma,Arial,sans-serif">${esc(label)}</text></g>`).join('');
  const connectors = positions.slice(1).map((x, index) => `<path d="M${positions[index] + 180} 126 H${x}" stroke="#6f8292" stroke-width="2" stroke-dasharray="5 7"/>`).join('');
  const svg = `<svg viewBox="0 0 900 220" width="100%" role="img" aria-label="خريطة KOROVA للمفاهيم التكتيكية الواردة في المصدر" xmlns="http://www.w3.org/2000/svg"><rect x="12" y="12" width="876" height="196" rx="22" fill="#0b141d" stroke="#2b3c4b"/><path d="M450 28V192M30 110H870" stroke="#233441" stroke-dasharray="3 8"/>${connectors}${nodes}<text x="450" y="194" text-anchor="middle" fill="#91a5b5" font-size="13" font-family="Cairo,Tahoma,Arial,sans-serif">خريطة مفاهيم مترابطة، وليست تشكيلة أو تسلسلًا زمنيًا للهجمة</text></svg>`;
  return `<figure class="kbf-diagram"><figcaption><strong>رسم KOROVA أصلي:</strong> تلخيص بصري للمفاهيم الواردة في المصدر. المعلومات: <a href="${esc(model.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(model.sourceTitle)}</a>${model.date ? ` · تاريخ المباراة/المادة: ${esc(model.date.slice(0, 10))}` : ''}</figcaption>${svg}</figure>`;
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
  return `<style>@import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800&display=swap');.kbf{direction:rtl;text-align:right;max-width:880px;margin:0 auto;padding:24px;background:#0b1118;color:#e5edf5;border-radius:18px;font-family:'Cairo','Segoe UI',Tahoma,Arial,sans-serif;font-weight:400;line-height:1.9;letter-spacing:0}.kbf *{box-sizing:border-box}.kbf .kbf-tag{display:inline-block;color:#0b1118;background:${type.accent};padding:5px 12px;border-radius:999px;font-weight:800;font-size:13px}.kbf .kbf-status{display:inline-block;margin-right:8px;padding:4px 10px;border:1px solid ${type.accent};color:${type.accent};border-radius:999px;font-size:12px;font-weight:600}.kbf h1{color:#fff;line-height:1.55;font-size:28px;font-weight:800}.kbf .kbf-lead{color:#b8c5d2;border-right:3px solid ${type.accent};padding-right:14px;font-weight:500}.kbf-gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:22px 0}.kbf-gallery.single{grid-template-columns:1fr}.kbf-gallery figure{margin:0;overflow:hidden;background:#111a24;border:1px solid #2b3642;border-radius:14px}.kbf-gallery img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:#111a24}.kbf-gallery.kbf-compare img{aspect-ratio:4/3;object-position:center top}.kbf-gallery figcaption{padding:8px 10px;font-size:12px;line-height:1.6;color:#aebdca}.kbf-diagram{margin:22px 0;padding:12px;background:#0e1720;border:1px solid #2b3642;border-radius:14px}.kbf-diagram figcaption{margin-bottom:10px;color:#aebdca;font-size:12px;line-height:1.8}.kbf-diagram svg{display:block;height:auto}.kbf h2{color:${type.accent};font-size:23px;margin-top:28px;font-weight:800;line-height:1.6}.kbf h3{color:#9fc5ef;font-weight:700;line-height:1.6}.kbf p{font-size:17px}.kbf strong{font-weight:700}.kbf table{width:100%;border-collapse:collapse;font-size:13px}.kbf td{padding:7px;border-bottom:1px solid #2b3642;vertical-align:top}.kbf a{color:#8fc5ff;overflow-wrap:anywhere}.kbf .kbf-sources{margin-top:28px;padding-top:16px;border-top:1px solid #2b3642;color:#aebdca}@media(max-width:600px){.kbf{padding:16px}.kbf h1{font-size:23px}.kbf table{font-size:12px}.kbf-gallery{gap:10px}.kbf-gallery:not(.kbf-compare){grid-template-columns:1fr}.kbf-gallery.kbf-compare{grid-template-columns:repeat(2,minmax(0,1fr))}.kbf-gallery figcaption{font-size:11px}}</style><article class="kbf" dir="rtl"><span class="kbf-tag">${esc(type.series)}</span>${status}<h1>${esc(article.title)}</h1><p class="kbf-lead">${esc(article.description)}</p>${renderGallery(article)}${renderTacticalDiagram(article)}${content.join('')}<footer class="kbf-sources"><strong>المراجع والمصادر</strong><table><tbody>${sources}<tr><td>—</td><td>التحليل والصياغة</td><td>KOROVA، مع فصل الاستنتاج عن الواقعة</td></tr></tbody></table><p>تاريخ المراجعة: ${esc(article.reviewedAt)} · لا إضافة رقمية خارج المصادر.</p></footer></article>`;
}
async function buildGrounded(typeId, seed, sources, options) {
  const type = typeOf(typeId), images = collectArticleImages(typeId, sources), imageRule = ARTICLE_IMAGE_RULES[typeId];
  if (imageRule?.required && images.length < imageRule.required) throw new Error(`ARTICLE_IMAGES_MISSING:${images.length}/${imageRule.required}`);
  const base = { typeId, label: type.label, key: `${typeId}:${seed.id}`, title: seed.title, topic: seed.topic, dynamicTitle: Boolean(seed.dynamicTitle), status: seed.status || (typeId === 'transfer_analysis' ? 'تقرير إعلامي' : ''), description: String(seed.description || `${type.label}: ${seed.topic}، بمصادر واضحة وتحليل مستقل.`).slice(0, 150), competition: seed.competition || '', entities: Array.isArray(seed.entities) ? seed.entities : [], sourceDate: seed.date || sources.find(source => source.date)?.date || '', sources, images, reviewedAt: (options.now instanceof Date ? options.now : new Date()).toISOString().slice(0, 10) };
  const packet = sources.map(x => x.text).join('\n');
  const generate = options.generateText || (prompt => generateAiText({ ...prompt, env: options.env || process.env }));
  let feedback = '', reason = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const raw = await generate({ ...groundedPrompt(type, base, sources, feedback), typeId, attempt });
    let text = String(raw || '').replace(/^\s*```(?:markdown|text)?\s*/i, '').replace(/\s*```\s*$/, '').trim(), title = base.title;
    if (base.dynamicTitle) {
      const match = text.match(/^TITLE:\s*(.+)$/m); title = match?.[1]?.trim() || '';
      text = text.replace(/^TITLE:\s*.+(?:\r?\n|$)/m, '').trim();
      const unsupportedTitleNumbers = [...numberSet(title)].filter(number => !numberSet(packet).has(number));
      if (!match || title.length < 15 || title.length > 110 || !/[\u0600-\u06ff]/.test(title) || /[<>{}\[\]\\/]/.test(title) || unsupportedTitleNumbers.length) { reason = 'العنوان العربي المولد غير صالح أو يتضمن رقمًا خارج المصدر'; feedback = reason; continue; }
    }
    const check = validateGroundedText(text, packet);
    if (check.ok) {
      const description = base.dynamicTitle ? `${type.label}: ${title}، بمصادر واضحة وتحليل مستقل.`.slice(0, 150) : base.description;
      const output = { ...base, title, description, text }; return { ...output, words: check.words, html: renderArticle(output) };
    }
    reason = check.reason; feedback = reason;
  }
  throw new Error(`WRITER_REJECTED:${reason}`);
}
async function buildCurated(typeId, options, usedKeys, usedTitles) {
  const errors = [];
  if (typeId === 'tactical_secrets') {
    try { return await buildFromOfficialArchive(typeId, options, usedKeys, usedTitles, errors); }
    catch (error) { if (quotaError(error)) throw error; errors.push(String(error.message || error).slice(0, 160)); }
  }
  for (const topic of CURATED_TOPICS[typeId] || []) {
    const key = `${typeId}:${topic.id}`;
    if (usedKeys.has(key) || usedTitles.has(titleKey(topic.title))) continue;
    try {
      const sources = [];
      for (const reference of topic.sources) sources.push(await officialSource(reference, options));
      return await buildGrounded(typeId, topic, sources, options);
    } catch (error) { if (quotaError(error)) throw error; errors.push(`${topic.id}: ${String(error.message || error).slice(0, 150)}`); }
  }
  if (ARCHIVE_TYPES.has(typeId) && typeId !== 'tactical_secrets') {
    try { return await buildFromOfficialArchive(typeId, options, usedKeys, usedTitles, errors); }
    catch (error) { if (quotaError(error)) throw error; errors.push(String(error.message || error).slice(0, 160)); }
  }
  throw new Error(`NO_ELIGIBLE_CONTENT:${errors.join(' | ') || 'all curated and archive topics used'}`);
}
async function buildNews(typeId, options, usedKeys, usedTitles) {
  const fetcher = textFetcher(options), entries = [], errors = [];
  for (const feed of FEEDS) { try { entries.push(...parseRss(await fetcher(feed), feed)); } catch (error) { errors.push(`${new URL(feed).hostname}: ${String(error.message || error).slice(0, 100)}`); } }
  const candidates = [], remaining = new Set(entries);
  while (remaining.size) { const candidate = selectNewsCandidate([...remaining], typeId, options.now || new Date(), usedKeys); if (!candidate) break; remaining.delete(candidate); candidates.push(candidate); }
  for (const candidate of candidates) {
    const prefix = typeId === 'transfer_analysis' ? 'كواليس الانتقالات' : 'مواهب المستقبل', title = `${prefix}: ${candidate.title}`.slice(0, 110);
    if (usedTitles.has(titleKey(title))) continue;
    try {
      const html = await fetcher(candidate.url), text = articleText(html);
      if (wordCount(text) < NEWS_RULES[typeId].minSourceWords) throw new Error('SOURCE_TOO_SHORT');
      const source = { title: candidate.title, url: candidate.url, text, role: 'تقرير إعلامي', images: articleImages(html, candidate.url, candidate.title) };
      const article = await buildGrounded(typeId, { id: hash(candidate.url), title, topic: candidate.title, dynamicTitle: true, status: typeId === 'transfer_analysis' ? classifyTransferReport(candidate) : 'تقرير إعلامي', description: `${prefix} بقراءة تحليلية مبنية على تقرير حديث مع رابط المصدر.` }, [source], options);
      if (usedTitles.has(titleKey(article.title))) throw new Error('GENERATED_TITLE_ALREADY_USED');
      return article;
    } catch (error) { if (quotaError(error)) throw error; errors.push(`${candidate.title.slice(0, 55)}: ${String(error.message || error).slice(0, 100)}`); }
  }
  throw new Error(`NO_ELIGIBLE_CONTENT:${errors.join(' | ') || 'no fresh matching report'}`);
}
export async function buildTypeArticle(typeId, options = {}, usedKeys = new Set(), usedTitles = new Set()) {
  if (!AUTOMATED_TYPE_IDS.includes(typeId)) throw new Error(`TYPE_NOT_HANDLED_HERE:${typeId}`);
  return CURATED_TOPICS[typeId] ? buildCurated(typeId, options, usedKeys, usedTitles) : buildNews(typeId, options, usedKeys, usedTitles);
}
export function contentKeys(posts) { const keys = new Set(); for (const post of posts || []) for (const match of String(post.content || '').matchAll(/KOROVA_CONTENT_KEY:([a-z_]+:[A-Za-z0-9_-]+);/g)) keys.add(match[1]); return keys; }
export function tacticalUsage(posts, now = new Date()) {
  const usage = { competitions: {}, entities: {} }, cutoff = now.getTime() - 21 * 86400000;
  for (const post of posts || []) {
    const published = Date.parse(post.published || ''); if (!Number.isFinite(published) || published < cutoff || published > now.getTime() + 86400000) continue;
    const content = String(post.content || ''), competition = content.match(/KOROVA_TACTICAL_COMPETITION:([a-z0-9-]+);/i)?.[1];
    if (competition && TACTICAL_COMPETITIONS[competition]) usage.competitions[competition] = (usage.competitions[competition] || 0) + 1;
    const entities = content.match(/KOROVA_TACTICAL_ENTITIES:([a-z0-9,-]*);/i)?.[1]?.split(',').filter(Boolean) || [];
    for (const entity of entities) if (TACTICAL_ENTITIES.some(x => x.id === entity)) usage.entities[entity] = (usage.entities[entity] || 0) + 1;
  }
  return usage;
}
export function postTypeIds(post) {
  const ids = new Set(), content = String(post?.content || ''), labels = new Set(post?.labels || []), marker = content.match(/KOROVA_CONTENT_TYPE:([a-z_]+);/)?.[1];
  if (DAILY_TYPE_IDS.includes(marker)) ids.add(marker);
  if (labels.has('ما وراء كرة القدم') || /KOROVA_BEYOND_MATCH_ID:/.test(content)) ids.add('numbers_tell');
  if ([...ALGERIAN_LABELS].some(name => labels.has(name))) ids.add('algerian_memory');
  else if (labels.has('قصص كروية غريبة') || labels.has('حروب وأحداث استثنائية')) ids.add('unforgettable_stories');
  return [...ids];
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
      const tacticalMeta = article.typeId === 'tactical_secrets' && article.competition ? `KOROVA_TACTICAL_COMPETITION:${article.competition};KOROVA_TACTICAL_ENTITIES:${(article.entities || []).join(',')};` : '';
      const content = `<!-- KOROVA_CONTENT_TYPE:${article.typeId};KOROVA_CONTENT_KEY:${article.key};${tacticalMeta} -->\n${article.html}`;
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
  else if (result.reason === 'completed') lines.push(`اكتملت الدورة: **${result.published} مقالات جديدة**؛ الحد اليومي لكل صنف مستقل.`);
  else lines.push('لا يوجد موضوع صالح جديد لهذا الصنف.');
  const { appendFile } = await import('node:fs/promises'); await appendFile(path, lines.join('\n') + '\n');
}
export async function runSevenTypes(options = {}) {
  const env = options.env || process.env, now = options.now instanceof Date ? options.now : new Date(), publish = options.publish === true;
  const blogger = options.blogger || (publish ? await makeBlogger(env) : null), posts = options.posts || (blogger ? await blogger.listPosts() : []);
  const keys = contentKeys(posts), titles = new Set(posts.map(x => titleKey(x.title || '')).filter(Boolean)), today = dayKey(now);
  const covered = new Set(posts.filter(x => x.published && dayKey(x.published) === today).flatMap(postTypeIds));
  const requested = String(options.typeId || env.CONTENT_TYPE || 'auto').trim();
  if (requested !== 'auto' && !DAILY_TYPE_IDS.includes(requested)) throw new Error('INVALID_CONTENT_TYPE');
  const order = requested === 'auto' ? [...DAILY_TYPE_IDS] : [requested], results = [], errors = [];
  const buildOptions = { ...options, env, now, archiveCache: options.archiveCache || {}, tacticalUsage: options.tacticalUsage || tacticalUsage(posts, now) };
  for (const typeId of order) {
    const type = typeOf(typeId);
    if (covered.has(typeId)) { results.push({ ok: true, published: 0, reason: 'already_covered', typeId, label: type.label }); continue; }
    if (typeId === 'numbers_tell') {
      if (!publish) { const result = { ok: true, published: 0, reason: 'delegated_preview', typeId, label: type.label, title: 'المعاينة والنشر عبر Beyond Football Auto Publisher' }; results.push(result); await writeSummary(options.summaryPath, result); continue; }
      let output;
      try { const beyond = options.runBeyondImpl || (await import('./beyond-football-auto.mjs')).runBeyondFootballAuto; output = await beyond({ env, now, summaryPath: null }); }
      catch (error) { errors.push(`${typeId}: ${String(error.message || error).slice(0, 180)}`); results.push({ ok: false, published: 0, reason: 'beyond_failed', typeId, label: type.label }); continue; }
      if (output?.reason === 'published' && output.url) { const result = { ok: true, published: 1, reason: 'published', typeId, label: type.label, title: output.title, url: output.url, description: output.seoDescription || '', words: output.words || 0 }; results.push(result); covered.add(typeId); await writeSummary(options.summaryPath, result); }
      else results.push({ ok: true, published: 0, reason: output?.reason || 'no_eligible_content', typeId, label: type.label });
      continue;
    }
    let article;
    try {
      const build = options.buildArticleImpl || buildTypeArticle;
      article = await build(typeId, buildOptions, keys, titles);
      if (!article?.html || !article.title || !article.text || article.typeId !== typeId) throw new Error('INVALID_BUILT_ARTICLE');
    } catch (error) { if (quotaError(error)) throw error; errors.push(`${typeId}: ${String(error.message || error).slice(0, 180)}`); continue; }
    if (publish) {
      const posted = await blogger.publish(article), result = { ok: true, published: 1, reason: 'published', typeId, label: article.label, title: posted.title || article.title, url: posted.url, description: article.description, words: article.words };
      results.push(result); covered.add(typeId); keys.add(article.key); titles.add(titleKey(article.title)); await writeSummary(options.summaryPath, result); continue;
    }
    const file = `seven-types-preview-${typeId}.html`;
    await (options.writeFileImpl || writeFile)(file, `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>${esc(article.title)}</title><body style="margin:0;background:#070b10">${article.html}</body></html>`, 'utf8');
    const result = { ok: true, published: 0, reason: 'preview', typeId, label: article.label, title: article.title, file, words: article.words };
    results.push(result); covered.add(typeId); await writeSummary(options.summaryPath, result);
  }
  const result = { ok: true, published: results.filter(x => x.reason === 'published').length, reason: 'completed', results, errors };
  await writeSummary(options.summaryPath, result); return result;
}
async function main() { const args = process.argv.slice(2), index = args.indexOf('--type'); const result = await runSevenTypes({ publish: args.includes('--publish'), typeId: index >= 0 ? args[index + 1] : 'auto', summaryPath: process.env.GITHUB_STEP_SUMMARY }); console.log(JSON.stringify(result, null, 2)); }
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => { console.error(JSON.stringify({ ok: false, error: String(error.message || error) }, null, 2)); process.exitCode = 1; });
