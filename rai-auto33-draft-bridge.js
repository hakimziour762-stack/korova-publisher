// ╔══════════════════════════════════════════════════════════════════════════╗
// ║ KOROVA — v7.23: أحدث خبر واحد مع كل Cron؛ لا يوجد سقف Autopub يومي مضلل      ║
// ║ KOROVA — v7.14: تقليص كتابات KV (كانت تطيح على 1000/يوم) + علم الحدّ           ║
// ║ KOROVA — v7.13.1: NVIDIA 524 ⇒ سقف وقت + إعادة بميزانية نص (كانت الدورة تطيح)  ║
// ║ KOROVA — v7.13: ?type=run كيرجّع فورًا والدورة كتخدم فوراء (المتصفّح ما يستناش) ║
// ║ KOROVA — v7.12: حرّاس الدورة (16 أكتوبر 12:49Z: 0 منشور من 4 محاولات) ║
// ║ KOROVA — Nemotron auto-32 direct news sources for yellow-river-8e14                  ║
// ║ مولّد آليًا من Rai auto-21 مع NVIDIA provider                             ║
// ║ دفتر الوقائع، حراس المقال، ومنع التكرار محفوظة                            ║
// ╚══════════════════════════════════════════════════════════════════════════╝
//
// LOCAL RELEASE CANDIDATE for yellow-river-8e14: prepared for deployment review; not deployed or run against live Blogger in this task.
// Secrets in Cloudflare only: NVIDIA_API_KEY · GOOGLE_CLIENT_ID · GOOGLE_CLIENT_SECRET · GOOGLE_REFRESH_TOKEN · KH_NEWS_OP_KEY.
// Never put keys in code/URLs or send them in chat; keep existing encrypted Cloudflare secrets.
// Variable: KH_NEWS_AI_PROVIDER=nvidia. NVIDIA_API_KEY is selected only as a Secret.
// Source discovery: Facebook/Google News only; publication requires an allowlisted official HTTPS source page.
// اختياري: KH_NEWS_GROQ_MODEL=openai/gpt-oss-20b · KH_NEWS_BLOG_ID · KH_NEWS_FB_URL · KH_NEWS_MAX_DAY · KH_NEWS_ATTEMPTS.
// Keep the existing KOROVA_NEWS KV binding on yellow-river-8e14; do not clear or replace it.
// User-requested activation profile: PUBLISH_LIVE=true · ENABLE_CRON=true · ENABLE_CORRECTION_CRON=true; local only, not deployed.
// health/preview/doctor. /probe, /draft, /nvidia-test require x-kh-news-op-key header (never put keys in URL).
// Keep existing Google OAuth and Blogger environment bindings on this same Worker; never paste keys in code.
// The protected ?type=nvidia-test endpoint is draft-only; Cron publishing uses the existing source queue.
// NVIDIA model: nvidia/nemotron-3-ultra-550b-a55b · cap 5 calls/cycle and 240/day (UTC).
// /?type=doctor shows counters without secrets. Existing OAuth, duplicate checks, and article guards remain.
//
/* ═══════════════════════════════════════════════════════════════════════════
   محرك «أخبار راي» — نسخة Cloudflare Worker (تُبنى آليًا فوق الدوال النقية لـ راي)
   البناء: node korova/_build_worker_rai_groq.auto12.js  ⇒ korova/ووركر-راي-Groq-تلقائي-12.txt
   ─────────────────────────────────────────────────────────────────────────────
  شنو يدير:
   • يقرأ طابور فيسبوك وGoogle News RSS افتراضيًا (KH_NEWS_SOURCE=fb+news)
   • مصنّف يرفض «نتيجة/ملخص/فيديو»، وحرّاس أصالة: صفر نسخ حرفي، صفر رقم برّا
     السند، ≥300 كلمة، صفر رابط خارجي، نسبة عربية ≥72%
   • يحتفظ بـOAuth Blogger؛ النشر العلني يمر عبر دفتر الوقائع والحراس الحتمية
   • الترتيب: طابور فيسبوك يسوق مع الأحدث أولاً (KH_NEWS_ORDER=fb)
   • الحالة في KV (نفس الـ namespace KOROVA_NEWS) ⇒ ما يحتاجش Google Sheets
   • نشر تلقائي محدود: خبر واحد لكل Cron event، حدّ أقصى 30/اليوم؛ أضف Cron خارجيًا كل نصف ساعة
   • إذا كان KH_NEWS_MAX_DAY مضبوطًا في الإعدادات، اجعله 30؛ لا تشارك أي أسرار
  المتغيّرات والأسرار (Settings → Variables & Secrets):
   NVIDIA_API_KEY        لازم عند اختيار nvidia (الموديل: nvidia/nemotron-3-ultra-550b-a55b)
   KH_NEWS_AI_PROVIDER   اختياري: nvidia | groq | gemini (الإعداد الصريح يختار المزوّد)
   GOOGLE_CLIENT_ID      لازم   (Google Cloud OAuth «desktop» client)
   GOOGLE_CLIENT_SECRET  لازم
   GOOGLE_REFRESH_TOKEN  لازم   (scope: https://www.googleapis.com/auth/blogger)
   KH_NEWS_BLOG_ID       اختياري (افتراضي: 5853455550669758392 = korovasa)
   KH_NEWS_FB_URL        اختياري (feed read-only افتراضيًا: noisy-lake-f72a…)
   KH_NEWS_OP_KEY        لازم للأوامر الكاتبة (run/retry/pause)
   KOROVA_NEWS           KV namespace binding الحالي لازم؛ ما تمسحوش وما تستبدلوش
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── إعدادات (نفس قيم راي) ────────────────────────────────────────────────── */
const KH = {
  BLOG_ID: '5853455550669758392',
  SITE_URL: 'https://korovasa.blogspot.com',
  TIMEZONE: 'Africa/Algiers',
  PUBLISH_LIVE: true,   /* تفعيل النشر الحي بطلب المستخدم؛ لا يسري إلا بعد رفع هذه النسخة للـWorker. */
  GEMINI_MODEL: 'gemini-3.8-flash',
  GROQ_MODEL: 'openai/gpt-oss-20b'
};

const KHN = {
  LABEL: 'أخبار',
  ORIGINAL_LABEL: 'KOROVA أصلي',
  HANDOFF_TYPE: 'خبر',
  EVERY_MINUTES: 30,
  ENABLE_CRON: true,                   /* تفعيل دورة الأخبار المجدولة بطلب المستخدم؛ الحد اليومي مضبوط أدناه. */
  ENABLE_AUDIT_CRON: true,              /* التدقيق القديم قراءة فقط؛ يظل قابلًا للتشغيل من Cron. */
  ENABLE_CORRECTION_CRON: true,         /* التصحيح التلقائي للمقالات القديمة؛ حد يومي 35. */
  CORRECTION_MAX_PER_DAY: 35,
  CORRECTION_MAX_TEXT_CHARS: 9000,
  CORRECTION_MAX_SEGMENTS: 40,
  CORRECTION_MAX_BACKUP_CHARS: 180000,
  AUDIT_MAX_PER_DAY: 10,
  MAX_PER_DAY: 30,
  MAX_ATTEMPTS: 4,                          /* 🔧 v7.5: 8 → 4 (يناسب ميزانية الكاتب؛ نشر واحد لكل دورة) */
  MIN_WORDS: 300,
  MIN_PARAGRAPHS: 6,
  MIN_HEADINGS: 2,
  MAX_LINKS: 1,                         /* رابط استشهاد رسمي واحد ظاهر داخل المقال */
  MAX_PHRASE_COPY: 8,
  MAX_UNKNOWN_NUMBERS: 0,
  MAX_IMAGES: 1,
  TITLE_MAX: 60,                        /* 🔧 v7.10: 88 → 60 (القالب كيزيد «Korova: » ⇒ المجموع ≤ 68 حرف) */
  SEO_DESC_MAX: 150,
  MAX_AGE_HOURS: 96,
  WITH_IMAGE: true,
  QUERY_WINDOW: 10,
  RESULT_DAY_MAX: 1,
  ARABIC_MIN: 0.72,
  SEEN_MAX: 500,
  FB_LIMIT: 25,
  FB_STATUS: 'pending_blogger',
  FB_MIN_PAGE: 380,
  FB_ALLOW_RESULTS: true,
  ORDER: 'fb',                     // طابور فيسبوك يسوق؛ والأحدث أولاً داخله
  FB_MAX_GARBLED: 0,
  MAX_GARBLED_BODY: 2,
  GEMINI_MODEL: 'gemini-3.8-flash',
  /* 🔧 v7.5: 2.5-flash و2.0-flash ولّاو NOT_FOUND (مسحوبين) — كانو يحرقو الشوكة
     الأخيرة. دابا القائمة = الموديلات الحيّة: 3.8 ثم 3.5 ثم 3.1-pro. */
  GEMINI_MODELS: ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.1-pro-preview'],
  GEMINI_MAX_OUTPUT: 3200,
  GEM_CALLS_CAP: 20,                        /* 🔧 v7.5: 12 → 20 (شوكة أمان أوسع) */
  GEM_DAY_CAP: 120,                         /* أقصى نداءات Gemini في اليوم (0 = بلا سقف) */
  GEM_KEY_REST_MIN: 45,                     /* مفتاح جاب 429 ⇒ راحة بالدقايق (الحدود لكل مشروع لا لكل مفتاح) */
  GROQ_MODEL: 'openai/gpt-oss-20b',
  GROQ_CALLS_CAP: 12,                        /* 🔧 v7.5: 6 → 12 (كان يخلص قبل ما يكمّل الخبر) */
  GROQ_DAY_CAP: 240,                         /* سقف محلي محافظ، أقل من 1K RPD المعروض للمستخدم */
  GROQ_MAX_OUTPUT: 1600,
  MARKER: '<!-- KOROVA_NEWS_ORIGINAL_V1;KOROVA_NEWS_WRITTEN_BY:WORKER -->',
  SOURCE: 'fb+news',
  OP_KEY: 'KH_NEWS_OP_KEY'
};

/* ── سياسة مصادر الوقائع: مصادر رسمية محددة فقط؛ RSS/Facebook يكتشفان الخبر ولا يثبتانه ── */
const KH_OFFICIAL_SOURCE_HOSTS_ = [
  'fifa.com', 'uefa.com', 'cafonline.com', 'faf.dz', 'lfp.dz', 'the-afc.com',
  'concacaf.com', 'conmebol.com', 'premierleague.com', 'laliga.com',
  'bundesliga.com', 'seriea.com', 'ligue1.com', 'about.netflix.com'
];
/* ═══════════════════════════════════════════════════════════════════════════
   📰 v7.3 — نطاقات الناشرين المسموحين (محفوظة **في الكود** — بلا داشبورد، بلا KV)
   ---------------------------------------------------------------------------
   هذه هي النطاقات اللي بول أخبارك يقرا منها فعلاً (النهار، الشروق، الجزيرة، RT،
   CNN عربي، BBC، Guardian…) + وكالات كبرى. تزيد/تحيّد من هنا مباشرة ومن بعد Deploy.
   تبقى طبقات أخرى تُضاف فوقها: KH_NEWS_OFFICIAL_DOMAINS (Variable) و KV
   (korova:rai:official_domains) — والمفاتيح الرسمية فوق دائمًا.
   ═══════════════════════════════════════════════════════════════════════════ */
const KH_RECOMMENDED_SOURCE_HOSTS_ = [
  'aljazeera.net', 'france24.com', 'bbc.com', 'bbc.co.uk', 'theguardian.com',
  'cnn.com', 'arabic.cnn.com', 'rtarabic.com', 'reuters.com', 'apnews.com',
  'skysports.com', 'goal.com',
  'ennaharonline.com', 'echoroukonline.com', 'elwatan.com', 'elmoudjahid.com',
  'competition.dz', 'dzfoot.com', 'lagazettedufennec.com',
  'nytimes.com', 'theathletic.com', 'givemesport.com', 'caughtoffside.com', 'thedailybriefing.io', 'lequipe.fr', 't.me',
  /* 🆕 v7.11: Transfermarkt — قيم السوق، الانتقالات المؤكدة، حالة اللاعبين.
     ملاحظة: الموقع كيدير تحدّي حماية (202) على قراءة السيرفرات ⇒ كيتقرا عبر
     القارئ الوسيط (شوف fetchPage) — الاختبار: 13.5KB بروفايل · 43.7KB انتقالات. */
  'transfermarkt.com', 'transfermarkt.us', 'transfermarkt.de', 'transfermarkt.co.uk'
];
function khNSourceHost_(value) {
  try {
    const u = new URL(String(value || '').trim());
    if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return '';
    const h = String(u.hostname || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    if (!h || h.indexOf('..') >= 0 || /^[0-9.]+$/.test(h) || /[^a-z0-9.-]/.test(h)) return '';
    return h;
  } catch (e) { return ''; }
}
/* 🔐 v7.1: قائمة النطاقات «الرسمية» صارت قابلة للتحكم من KV (بلا ما تلمس
   Cloudflare). المفاتيح المكتوبة في الكود تبقى دائمًا، وهذا غير إضافة.
   KV: korova:rai:official_domains  ← «aljazeera.net,bbc.co.uk,...» */
const OFFICIAL_DOMAINS_KV_ = 'korova:rai:official_domains';
/* 🔑 v7.3: نداءات الإدارة (domains/domains_set/unstick/stall) تقبل نفس التوكن
   اللي Apps Script عندو من قبل: NVIDIA_VAULT_TOKEN ولا KH_NEWS_OP_KEY، ويمرّ
   إما في الهيدر x-kh-news-op-key ولا في ?token= (لأن Apps Script يقدر يبنيه
   من KOROVA_NVIDIA_KEY_URL بلا ما تكتب والو جديد). ما زال أي توكن خاطئ = 403. */
function khNManageSecret_(env) {
  return String((env && (env.NVIDIA_VAULT_TOKEN || env.KH_NEWS_OP_KEY)) || '');
}
function khNManageAuthorized_(env, request, url) {
  const need = khNManageSecret_(env);
  if (!need) return false;
  let given = '';
  try { given = String((request && request.headers && request.headers.get && request.headers.get('x-kh-news-op-key')) || ''); } catch (e) {}
  if (!given) given = String((url && url.searchParams.get('token')) || '');
  if (!given) given = String((url && url.searchParams.get('key')) || '');
  return !!given && given === need;
}
async function khNOfficialDomainsReport_(env) {
  const hard = KH_OFFICIAL_SOURCE_HOSTS_.slice();
  const envExtra = String((env && env.KH_NEWS_OFFICIAL_DOMAINS) || '').split(/[\s,;]+/).filter(Boolean);
  const kvExtra = String((await kvGet(env, OFFICIAL_DOMAINS_KV_) || '')).split(/[\s,;]+/).filter(Boolean);
  const effective = khNOfficialDomains_(env);
  const codeExtra = (typeof KH_RECOMMENDED_SOURCE_HOSTS_ !== 'undefined') ? KH_RECOMMENDED_SOURCE_HOSTS_.slice() : [];
  return { total: effective.length, hardcoded: hard.length, codeExtra: codeExtra, codeExtraCount: codeExtra.length,
    envExtra: envExtra, kvExtra: kvExtra, effective: effective,
    note: 'codeExtra = محفوظة في الكود (v7.3). زيد من KV ولا KH_NEWS_OFFICIAL_DOMAINS بلا Deploy.' };
}
function khNCleanDomainList_(value) {
  return String(value || '').toLowerCase()
    .split(/[\s,;]+/).map(x => x.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, ''))
    .filter(x => /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(x) && x.indexOf('..') < 0)
    .filter((x, i, a) => a.indexOf(x) === i).slice(0, 60);
}
async function khNOfficialDomainsSet_(env, list) {
  const clean = khNCleanDomainList_(list);
  await kvSet(env, OFFICIAL_DOMAINS_KV_, clean.join(','));
  const released = await khNReleaseSoftSeen_(env);   /* باش الخبر المتوقف بالرفض يرجع فورًا */
  return { ok: true, saved: clean, released: released, effective: (await khNOfficialDomainsReport_(env)).effective };
}
function khNOfficialDomains_(env) {
  const extra = String((env && env.KH_NEWS_OFFICIAL_DOMAINS) || '').toLowerCase()
    .split(/[\s,;]+/).map(x => x.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, ''))
    .filter(x => /^[a-z0-9.-]+$/.test(x) && x.indexOf('..') < 0);
  const recommended = (typeof KH_RECOMMENDED_SOURCE_HOSTS_ !== 'undefined' && KH_RECOMMENDED_SOURCE_HOSTS_.length)
    ? KH_RECOMMENDED_SOURCE_HOSTS_.filter(x => extra.indexOf(x) < 0)
    : [];
  return KH_OFFICIAL_SOURCE_HOSTS_.concat(recommended).concat(extra)
    .filter((x, i, a) => x && a.indexOf(x) === i);
}
function khNIsOfficialHost_(host, env) {
  const h = String(host || '').toLowerCase().replace(/^www\./, '');
  return !!h && khNOfficialDomains_(env).some(d => h === d || h.endsWith('.' + d));
}
function khNIsOfficialUrl_(value, env) {
  const host = khNSourceHost_(value);
  if (host === 't.me' && !/^\/(?:s\/)?FabrizioRomanoTG(?:\/\d+)?\/?$/i.test(new URL(value).pathname)) return false;
  if ((host === 'nytimes.com' || host.endsWith('.nytimes.com')) && !/^\/athletic\//i.test(new URL(value).pathname)) return false;
  return !!host && khNIsOfficialHost_(host, env);
}
function khNIsGoogleNewsUrl_(value) { return khNSourceHost_(value) === 'news.google.com'; }

/* ── 🧩 KHP: ملفات الأندية المحلية للمراجعة ──
   حقائق مرشّحة من API-Football وTheSportsDB؛ مطابقة اسم دقيقة، دون موسوعات أو معرّفات كيانات.
   لا تنشر حيًا افتراضيًا: draft-only ما لم يُفعّل KH_NEWS_PROFILE_PUBLISH_LIVE=1 صراحة.
   الإيقاع: ملف كل KH_NEWS_PROFILE_GAP_H سوايع · KH_NEWS_PROFILE_MAX_DAY في اليوم.
   ⛔ للإطفاء بلا كود: KH_NEWS_PROFILE_OFF = 1 */
const KHP = {
  BUILD: 'rai-profiles-api-pair-v1-2026-10-13',
  KINDS: ['نادي'],
  LABEL_MAIN: 'مراجعة بيانات',
  SECTION: { 'نادي': 'أندية' },
  SUFFIX: { 'نادي': ': مراجعة داخلية — بيانات مرشحة غير معتمدة' },
  MAX_PER_DAY: 4,
  GAP_HOURS: 5,
  MAX_TOPICS_PER_TICK: 1,
  QUEUE_MAX: 400,
  MARKER: '<!-- KOROVA_RAI_PROFILE_API_REVIEW_V1;UNVERIFIED -->'
};
const PFK = {
  queue: 'korova:rai:profile:queue',
  state: 'korova:rai:profile:state',
  last: 'korova:rai:profile:last',
  lock: 'korova:rai:profile:lock'
};
/* Alias seed is copied from the local KOROVA team dictionary; no external IDs. */
var PF_API_TEAM_NAME_SEED = [
  [
    "أتالانتا",
    "Atalanta BC",
    "أتلانتا|اتالانتا|أتالانتا بيرغامو",
    "أتالانتا",
    ""
  ],
  [
    "فيورنتينا",
    "ACF Fiorentina",
    "نادي فيورنتينا|فلورنتينا|فيورنتينا الإيطالي",
    "فيورنتينا",
    ""
  ],
  [
    "إنتر ميلان",
    "Inter Milan",
    "انتر ميلان|إنترناسيونالي|انترناسيونالي|إنتر",
    "إنتر ميلان",
    ""
  ],
  [
    "ميلان",
    "AC Milan",
    "إيه سي ميلان|أي سي ميلان|آ سي ميلان|ميلان الإيطالي",
    "ميلان",
    ""
  ],
  [
    "يوفنتوس",
    "Juventus FC",
    "جوفنتوس|اليوفي|يوفي",
    "يوفنتوس",
    ""
  ],
  [
    "روما",
    "AS Roma",
    "نادي روما|إيه إس روما|آ أس روما|روما الإيطالي",
    "روما",
    ""
  ],
  [
    "نابولي",
    "SSC Napoli",
    "نادي نابولي|نابولي الإيطالي",
    "نابولي",
    ""
  ],
  [
    "لاتسيو",
    "SS Lazio",
    "لازيو|نادي لاتسيو|لاتسيو روما",
    "لاتسيو",
    ""
  ],
  [
    "تورينو",
    "Torino FC",
    "نادي تورينو|تورينو الإيطالي",
    "تورينو",
    ""
  ],
  [
    "ريال مدريد",
    "Real Madrid CF",
    "الريال|ريال مدريد الإسباني",
    "ريال مدريد",
    ""
  ],
  [
    "برشلونة",
    "FC Barcelona",
    "برسا|البارسا|نادي برشلونة",
    "برشلونة",
    ""
  ],
  [
    "أتلتيكو مدريد",
    "Atlético Madrid",
    "اتلتيكو مدريد|أتليتكو مدريد|أتلتيكو",
    "أتلتيكو مدريد",
    ""
  ],
  [
    "أتلتيك بيلباو",
    "Athletic Bilbao",
    "اتلتيك بيلباو|أتلتيك كلوب|بلباو",
    "أتلتيك بيلباو",
    ""
  ],
  [
    "ريال سوسيداد",
    "Real Sociedad",
    "سوسيداد|ريال سوسييداد",
    "ريال سوسيداد",
    ""
  ],
  [
    "فياريال",
    "Villarreal CF",
    "فياريال الإسباني|الغواصات الصفراء",
    "فياريال",
    ""
  ],
  [
    "إشبيلية",
    "Sevilla FC",
    "اشبيلية|نادي إشبيلية|إشبيلية الإسباني",
    "إشبيلية",
    ""
  ],
  [
    "مانشستر يونايتد",
    "Manchester United",
    "مان يونايتد|مانشستر يونايتد الإنجليزي|اليونايتد",
    "مانشستر يونايتد",
    ""
  ],
  [
    "مانشستر سيتي",
    "Manchester City",
    "مان سيتي|مانشستر سيتي الإنجليزي|السيتي",
    "مانشستر سيتي",
    ""
  ],
  [
    "ليفربول",
    "Liverpool FC",
    "نادي ليفربول|ليفربول الإنجليزي",
    "ليفربول",
    ""
  ],
  [
    "أرسنال",
    "Arsenal FC",
    "ارسنال|نادي أرسنال|أرسنال الإنجليزي",
    "نادي أرسنال الإنجليزي",
    "England"
  ],
  [
    "تشيلسي",
    "Chelsea FC",
    "نادي تشيلسي|تشيلسي الإنجليزي",
    "تشيلسي",
    ""
  ],
  [
    "توتنهام هوتسبير",
    "Tottenham Hotspur",
    "توتنهام|توتنهام هوتسبيرز|السبيرز",
    "توتنهام هوتسبير",
    ""
  ],
  [
    "نيوكاسل يونايتد",
    "Newcastle United",
    "نيوكاسل|نيوكاسل يونايتد الإنجليزي",
    "نيوكاسل يونايتد",
    ""
  ],
  [
    "بايرن ميونخ",
    "FC Bayern Munich",
    "بايرن ميونيخ|بايرن|بايرن مونيخ",
    "بايرن ميونخ",
    ""
  ],
  [
    "بوروسيا دورتموند",
    "Borussia Dortmund",
    "بروسيا دورتموند|دورتموند|بوروسيا دورتموند الألماني",
    "بوروسيا دورتموند",
    ""
  ],
  [
    "باير ليفركوزن",
    "Bayer Leverkusen",
    "بايرن ليفركوزن|ليفركوزن|باير ليفركوزن الألماني",
    "باير ليفركوزن",
    ""
  ],
  [
    "باريس سان جيرمان",
    "Paris Saint-Germain FC",
    "باريس سان جرمان|باريس سان جيرمين|بي إس جي|PSG",
    "باريس سان جيرمان",
    ""
  ],
  [
    "أولمبيك مارسيليا",
    "Olympique de Marseille",
    "مارسيليا|أولمبيك مرسيليا|مارسيليا الفرنسي",
    "أولمبيك مارسيليا",
    ""
  ],
  [
    "أولمبيك ليون",
    "Olympique Lyonnais",
    "ليون الفرنسي|أولمبيك ليون الفرنسي",
    "أولمبيك ليون",
    ""
  ],
  [
    "بي إس في آيندهوفن",
    "PSV Eindhoven",
    "آيندهوفن|ايندهوفن|بي إس في",
    "بي إس في آيندهوفن",
    ""
  ],
  [
    "فينورد",
    "Feyenoord Rotterdam",
    "فاينورد|فينورد روتردام",
    "فينورد",
    ""
  ],
  [
    "سبورتينغ لشبونة",
    "Sporting CP",
    "سبورتينغ|سبورتنغ لشبونة|سبورتينغ البرتغالي",
    "سبورتينغ لشبونة",
    ""
  ],
  [
    "بنفيكا",
    "SL Benfica",
    "نادي بنفيكا|بنفيكا لشبونة",
    "بنفيكا",
    ""
  ],
  [
    "بورتو",
    "FC Porto",
    "نادي بورتو|بورتو البرتغالي",
    "بورتو",
    ""
  ],
  [
    "سلتيك",
    "Celtic FC",
    "سيلتيك|سلتيك غلاسكو",
    "سلتيك",
    ""
  ],
  [
    "رينجرز",
    "Rangers FC",
    "غلاسكو رينجرز|رينجرز غلاسكو",
    "رينجرز",
    ""
  ],
  [
    "غلطة سراي",
    "Galatasaray SK",
    "جالطة سراي|غلطة سراي التركي",
    "غلطة سراي",
    ""
  ],
  [
    "فنربخشة",
    "Fenerbahçe SK",
    "فنربهتشه|فنربخشة التركي",
    "فنربخشة",
    ""
  ],
  [
    "الأهلي المصري",
    "Al Ahly SC",
    "النادي الأهلي المصري|الأهلي القاهرة|أهلي مصر",
    "الأهلي المصري",
    ""
  ],
  [
    "الزمالك",
    "Zamalek SC",
    "نادي الزمالك|الزمالك المصري",
    "الزمالك",
    ""
  ],
  [
    "الترجي الرياضي التونسي",
    "Espérance de Tunis",
    "الترجي التونسي|الترجي|إسبيرانس تونس",
    "الترجي الرياضي التونسي",
    ""
  ],
  [
    "الوداد الرياضي",
    "Wydad AC",
    "الوداد المغربي|الوداد البيضاوي|وداد الدار البيضاء",
    "الوداد الرياضي",
    ""
  ],
  [
    "الرجاء الرياضي",
    "Raja CA",
    "الرجاء المغربي|الرجاء البيضاوي|رجاء الدار البيضاء",
    "الرجاء الرياضي",
    ""
  ],
  [
    "مولودية الجزائر",
    "MC Alger",
    "المولودية|مولودية العاصمة|أم سي ألجير",
    "مولودية الجزائر",
    ""
  ],
  [
    "شباب بلوزداد",
    "CR Belouizdad",
    "سي آر بلوزداد|بلوزداد|شباب بلكور",
    "شباب بلوزداد",
    ""
  ],
  [
    "اتحاد الجزائر",
    "USM Alger",
    "اتحاد العاصمة|يو إس إم ألجير|سوسطارة",
    "اتحاد الجزائر",
    ""
  ],
  [
    "النصر السعودي",
    "Al-Nassr FC",
    "نادي النصر السعودي|نصر الرياض|النصر الرياض",
    "النصر السعودي",
    ""
  ],
  [
    "الهلال السعودي",
    "Al Hilal SFC",
    "نادي الهلال السعودي|هلال الرياض|الهلال الرياض",
    "الهلال السعودي",
    ""
  ],
  [
    "الاتحاد السعودي",
    "Al-Ittihad Club",
    "نادي الاتحاد السعودي|اتحاد جدة|الاتحاد جدة",
    "الاتحاد السعودي",
    ""
  ],
  [
    "الأهلي السعودي",
    "Al-Ahli Saudi FC",
    "نادي الأهلي السعودي|أهلي جدة|الأهلي جدة",
    "الأهلي السعودي",
    ""
  ]
];
var PF_SEED = [

  ['ريال مدريد', 'نادي'], ['برشلونة', 'نادي'], ['بايرن ميونخ', 'نادي'], ['مانشستر سيتي', 'نادي'],

  ['ليفربول', 'نادي'], ['مانشستر يونايتد', 'نادي'], ['أرسنال', 'نادي'], ['تشيلسي', 'نادي'],

  ['توتنهام هوتسبير', 'نادي'], ['باريس سان جيرمان', 'نادي'], ['يوفنتوس', 'نادي'],

  ['إنتر ميلان', 'نادي'], ['إيه سي ميلان', 'نادي'], ['أتلتيكو مدريد', 'نادي'],

  ['بوروسيا دورتموند', 'نادي'], ['باير ليفركوزن', 'نادي'], ['نادي نابولي', 'نادي'],

  ['نادي روما', 'نادي'], ['نادي بنفيكا', 'نادي'], ['سبورتينغ لشبونة', 'نادي'],

  ['نادي بورتو', 'نادي'], ['أياكس أمستردام', 'نادي'], ['أستون فيلا', 'نادي'],

  ['نيوكاسل يونايتد', 'نادي'], ['مولودية الجزائر', 'نادي'], ['شباب بلوزداد', 'نادي'],

  ['اتحاد الجزائر', 'نادي'], ['شبيبة القبائل', 'نادي'], ['وفاق سطيف', 'نادي'],

  ['شباب قسنطينة', 'نادي'], ['نادي الزمالك', 'نادي'], ['نادي بيراميدز', 'نادي'],

  ['نادي الوداد الرياضي', 'نادي'], ['نادي الرجاء الرياضي', 'نادي'], ['الجيش الملكي', 'نادي'],

  ['الترجي الرياضي التونسي', 'نادي'], ['النجم الساحلي', 'نادي'], ['النادي الإفريقي', 'نادي'],

  ['نادي الهلال السعودي', 'نادي'], ['نادي النصر السعودي', 'نادي'],

  ['نادي الاتحاد السعودي', 'نادي'], ['النادي الأهلي السعودي', 'نادي'], ['نادي العين', 'نادي'],

  ['نادي السد', 'نادي'], ['ليونيل ميسي', 'لاعب'], ['كريستيانو رونالدو', 'لاعب'],

  ['محمد صلاح', 'لاعب'], ['رياض محرز', 'لاعب'], ['كيليان مبابي', 'لاعب'],

  ['إرلينغ هالاند', 'لاعب'], ['فينيسيوس جونيور', 'لاعب'], ['جود بيلينغهام', 'لاعب'],

  ['لامين يامال', 'لاعب'], ['رودري', 'لاعب'], ['كيفين دي بروين', 'لاعب'],

  ['روبرت ليفاندوفسكي', 'لاعب'], ['كريم بنزيما', 'لاعب'], ['لوكا مودريتش', 'لاعب'],

  ['نيمار', 'لاعب'], ['جمال موسيالا', 'لاعب'], ['فلوريان فيرتز', 'لاعب'], ['كول بالمر', 'لاعب'],

  ['إسماعيل بن ناصر', 'لاعب'], ['إسلام سليماني', 'لاعب'], ['فارس شايبي', 'لاعب'],

  ['يوسف بلايلي', 'لاعب'], ['يوسف عطال', 'لاعب'], ['أشرف حكيمي', 'لاعب'], ['ياسين بونو', 'لاعب'],

  ['سفيان أمرابط', 'لاعب'], ['حكيم زياش', 'لاعب'], ['زين الدين زيدان', 'لاعب'],

  ['دييغو مارادونا', 'لاعب'], ['بيليه', 'لاعب'], ['رونالدينيو', 'لاعب'],

  ['رونالدو نازاريو', 'لاعب'], ['تييري هنري', 'لاعب'], ['باولو مالديني', 'لاعب'],

  ['يوهان كرويف', 'لاعب'], ['روبرتو كارلوس', 'لاعب'], ['بيب غوارديولا', 'مدرب'],

  ['كارلو أنشيلوتي', 'مدرب'], ['يورغن كلوب', 'مدرب'], ['جوزيه مورينيو', 'مدرب'],

  ['ميكيل أرتيتا', 'مدرب'], ['تشابي ألونسو', 'مدرب'], ['جمال بلماضي', 'مدرب'],

  ['وليد الركراكي', 'مدرب'], ['أليكس فيرغسون', 'مدرب'], ['دوري أبطال أوروبا', 'بطولة'],

  ['الدوري الإنجليزي الممتاز', 'بطولة'], ['الدوري الإسباني', 'بطولة'],

  ['الدوري الإيطالي', 'بطولة'], ['الدوري الألماني', 'بطولة'], ['الدوري الفرنسي', 'بطولة'],

  ['الرابطة الجزائرية المحترفة الأولى', 'بطولة'], ['دوري المحترفين السعودي', 'بطولة'],

  ['الدوري المغربي لكرة القدم', 'بطولة'], ['الدوري المصري الممتاز', 'بطولة'],

  ['كأس العالم لكرة القدم', 'بطولة'], ['كأس أمم أفريقيا', 'بطولة'], ['كأس أمم أوروبا', 'بطولة'],

  ['كوبا أمريكا', 'بطولة'], ['كأس آسيا', 'بطولة'], ['دوري أبطال أفريقيا', 'بطولة'],

  ['دوري أبطال آسيا', 'بطولة'], ['الدوري الأوروبي', 'بطولة'], ['كأس العالم للأندية', 'بطولة'],

  ['كأس الاتحاد الإنجليزي', 'بطولة'], ['كأس ملك إسبانيا', 'بطولة'],

  ['منتخب الجزائر لكرة القدم', 'منتخب'], ['منتخب المغرب لكرة القدم', 'منتخب'],

  ['منتخب مصر لكرة القدم', 'منتخب'], ['منتخب تونس لكرة القدم', 'منتخب'],

  ['منتخب السعودية لكرة القدم', 'منتخب'], ['منتخب الأرجنتين لكرة القدم', 'منتخب'],

  ['منتخب البرازيل لكرة القدم', 'منتخب'], ['منتخب فرنسا لكرة القدم', 'منتخب'],

  ['منتخب إسبانيا لكرة القدم', 'منتخب'], ['منتخب ألمانيا لكرة القدم', 'منتخب'],

  ['منتخب إنجلترا لكرة القدم', 'منتخب'], ['منتخب إيطاليا لكرة القدم', 'منتخب'],

  ['منتخب البرتغال لكرة القدم', 'منتخب'], ['منتخب هولندا لكرة القدم', 'منتخب'],

  ['الكلاسيكو', 'قصة'], ['ديربي ميلانو', 'قصة'], ['ديربي مانشستر', 'قصة'],

  ['ديربي الدار البيضاء', 'قصة'], ['ديربي القاهرة', 'قصة'], ['ديربي إيطاليا', 'قصة'],

  ['ديربي شمال لندن', 'قصة'], ['كلاسيكو إنجلترا', 'قصة'], ['كأس العالم 1950', 'قصة'],

  ['كأس العالم 1982', 'قصة'], ['يد مارادونا', 'قصة'], ['ملحمة إسطنبول 2005', 'قصة'],

  ['ريمونتادا برشلونة', 'قصة'], ['حرب كرة القدم', 'قصة'], ['كارثة ميونخ الجوية', 'قصة'],

  ['أتالانتا', 'نادي'], ['أتلتيك بيلباو', 'نادي'], ['ريال سوسيداد', 'نادي'], ['فياريال', 'نادي'],

  ['فيورنتينا', 'نادي'], ['لاتسيو', 'نادي'], ['أولمبيك مارسيليا', 'نادي'],

  ['أولمبيك ليون', 'نادي'], ['موناكو', 'نادي'], ['آيندهوفن', 'نادي'], ['فينورد', 'نادي'],

  ['سلتيك', 'نادي'], ['رينجرز', 'نادي'], ['غلطة سراي', 'نادي'], ['فنربخشة', 'نادي'],

  ['لوتار ماتيوس', 'لاعب'], ['روبرتو باجيو', 'لاعب'], ['دينيس بيركامب', 'لاعب'],

  ['لويس فيغو', 'لاعب'], ['باتريك فييرا', 'لاعب'], ['رود خوليت', 'لاعب'],

  ['غابرييل باتيستوتا', 'لاعب'], ['فرانشيسكو توتي', 'لاعب'], ['ماراكانازو 1950', 'قصة'],

  ['معركة نورمبرغ 2006', 'قصة'], ['فضيحة خيخون 1982', 'قصة'], ['تتويج الدنمارك بيورو 1992', 'قصة'],

  ['معجزة ليستر سيتي 2016', 'قصة'], ['ريمونتادا ديبورتيفو لاكورونيا أمام ميلان 2004', 'قصة'],

  ['ريمونتادا روما أمام برشلونة 2018', 'قصة'], ['ريمونتادا ليفربول أمام برشلونة 2019', 'قصة'],

  ['مباراة ألمانيا والبرازيل 7-1', 'قصة'], ['تاريخ كوبا ليبرتادوريس', 'بطولة'],

  ['تاريخ كأس آسيا', 'بطولة'], ['تاريخ كأس الخليج العربي', 'بطولة'], ['تاريخ كأس العرب', 'بطولة'],

  ['تاريخ كأس الكونكاكاف الذهبية', 'بطولة'], ['تاريخ دوري الأمم الأوروبية', 'بطولة'],

  ['تاريخ كأس العالم للأندية', 'بطولة'], ['تاريخ الدوري الأوروبي', 'بطولة']

];

/* ── صغارات تلائـم Worker (بدل Apps Script) ───────────────────────────────── */
const Logger = { log: (...a) => console.log(a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')) };
const Utilities = {
  formatDate: (d, tz, f) => {
    const o = { timeZone: tz || 'Africa/Algiers', year: 'numeric', month: '2-digit', day: '2-digit' };
    let s = new Intl.DateTimeFormat('en-CA', o).format(d instanceof Date ? d : new Date(d));
    if (/HH/.test(String(f || ''))) {
      s += ' ' + new Intl.DateTimeFormat('en-GB', { timeZone: tz || 'Africa/Algiers', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
    }
    return s;
  },
  sleep: async (ms) => new Promise(r => setTimeout(r, Math.max(0, Number(ms) || 0)))
};
function khSleep_(ms) { return new Promise(r => setTimeout(r, Math.max(0, Math.min(4000, Number(ms) || 0)))); }   /* Worker ما ينيمش الدورة — نتخطّو لإعادة المحاولة */
function khToday_() { return Utilities.formatDate(new Date(), KH.TIMEZONE, 'yyyy-MM-dd'); }

/* ── الحالة: KV (مع نسخة في الذاكرة للـ preview) ──────────────────────────── */
const MEM = new Map();
let TICK_ACTIVE = false;   /* قفل داخل الـisolate — KV وحده ما يكفيش (TOCTOU) */
let TICK_KT_ACTIVE_ = false;   /* 🧠 v7.18: قفل حارة التحليل التكتيكي */
// ─── محوّل KV فوق Valkey (Aiven free / أي Valkey أو Redis) — نسخة read-through ───
// إلا كان VALKEY_URL مضبوط: القرايات والكتابات كتدوز على Valkey عبر TCP/TLS
// (بلا حد 1000 كتابة/نهار ديال Cloudflare).
//  · قراءة ناقصة فالـValkey ⇒ تقرا من CF KV وترجّع الكتابة للـValkey (هجرة كسولة، بلا دوبلونات)
//  · Valkey طاح ⇒ الكتابة تهبط لـCF KV والخدمة ما توقفش (degraded)
//  · list = اتحاد المفاتيح من الجوج مصادر خلال فترة الهجرة
const IS_NODE = typeof process !== "undefined" && !!(process.versions && process.versions.node);

async function valkeyOpenSock_(host, port, tls) {
  if (IS_NODE) {
    const useTls = !!tls;
    const mod = useTls ? (await import("node:tls")).default : (await import("node:net")).default;
    return await new Promise((resolve, reject) => {
      const s = useTls ? mod.connect({ host, port, servername: host }, up) : mod.connect(port, host, up);
      function up() {
        try { if (s.setKeepAlive) s.setKeepAlive(true, 15000); } catch (_) {}
        const readable = new ReadableStream({
          start(c) {
            s.on("data", (d) => c.enqueue(new Uint8Array(d)));
            s.on("end", () => { try { c.close(); } catch (_) {} });
            s.on("error", (e) => { try { c.error(e); } catch (_) {} });
          },
        });
        const writable = new WritableStream({
          write(ch) { return new Promise((r, j) => s.write(ch, (err) => (err ? j(err) : r()))); },
          close() { s.end(); },
          abort() { s.destroy(); },
        });
        resolve({ readable, writable });
      }
      s.on("error", reject);
    });
  }
  const { connect } = await import("cloudflare:sockets");
  let sock = connect({ hostname: host, port });
  if (tls) sock = sock.startTls();
  return sock;
}

class ValkeyResp_ {
  constructor(sock) {
    this.r = sock.readable.getReader();
    this.w = sock.writable.getWriter();
    this.buf = new Uint8Array(0);
  }
  async cmd(...args) {
    let out = "*" + args.length + "\r\n";
    for (const a of args) {
      const b = new TextEncoder().encode(String(a));
      out += "$" + b.length + "\r\n" + String(a) + "\r\n";
    }
    await this.w.write(new TextEncoder().encode(out));
    for (;;) {
      const res = this.tryAt(0);
      if (res !== undefined) { this.buf = this.buf.subarray(res[1]); return res[0]; }
      await this.fill_();
    }
  }
  async fill_() {
    let timer;
    const to = new Promise((_, j) => { timer = setTimeout(() => j(new Error("valkey: قراءة علقات (timeout 20s)")), 20000); });
    let done, value;
    try { ({ done, value } = await Promise.race([this.r.read(), to])); } finally { clearTimeout(timer); }
    if (done) throw new Error("valkey: الاتصال تسدّ");
    const nb = new Uint8Array(this.buf.length + value.length);
    nb.set(this.buf); nb.set(value, this.buf.length);
    this.buf = nb;
  }
  tryAt(off) {
    if (off >= this.buf.length) return undefined;
    const t = this.buf[off];
    const i = this.buf.indexOf(13, off);
    if (i < 0 || this.buf[i + 1] !== 10) return undefined;
    const line = new TextDecoder().decode(this.buf.subarray(off + 1, i));
    const nl = i + 2;
    if (t === 43) return [line, nl];
    if (t === 58) return [Number(line), nl];
    if (t === 45) throw new Error("valkey: " + line);
    if (t === 36) {
      const n = Number(line);
      if (n === -1) return [null, nl];
      if (this.buf.length < nl + n + 2) return undefined;
      return [new TextDecoder().decode(this.buf.subarray(nl, nl + n)), nl + n + 2];
    }
    if (t === 42) {
      const n = Number(line);
      if (n === -1) return [null, nl];
      let cur = nl; const arr = [];
      for (let k = 0; k < n; k++) {
        const el = this.tryAt(cur);
        if (el === undefined) return undefined;
        arr.push(el[0]); cur = el[1];
      }
      return [arr, cur];
    }
    throw new Error("valkey: نوع جواب مجهول " + t);
  }
}

export class ValkeyKV {
  constructor(env) {
    const u = new URL(env.VALKEY_URL);
    this.host = u.hostname;
    this.port = Number(u.port || 6379);
    this.user = decodeURIComponent(u.username || "default");
    this.pass = decodeURIComponent(u.password || "");
    this.tls = u.protocol === "rediss:" && env.VALKEY_TLS !== "0";
    this.prefix = env.VALKEY_PREFIX || "kv:";
    this.sock = null; this.resp = null; this.ready = null; this.lock = Promise.resolve();
  }
  conn_() {
    if (!this.ready) {
      this.ready = (async () => {
        this.sock = await valkeyOpenSock_(this.host, this.port, this.tls);
        this.resp = new ValkeyResp_(this.sock);
        if (this.pass) await this.resp.cmd("AUTH", this.user, this.pass);
        await this.resp.cmd("PING");
      })();
      this.ready.catch(() => { this.ready = null; });
    }
    return this.ready.then(() => this.resp);
  }
  cmd_(...args) {
    const run = async () => (await this.conn_()).cmd(...args);
    const p = this.lock.then(run, run);
    this.lock = p.catch(() => {});
    return p.catch((e) => { this.reset_(); throw e; });
  }
  reset_() {
    const old = this.sock; this.ready = null; this.sock = null; this.resp = null;
    if (old) { try { old.destroy && old.destroy(); } catch (_) {} try { old.close && old.close(); } catch (_) {} }
  }
  async get(key, type) {
    const r = await this.cmd_("GET", this.prefix + key);
    if (r == null) return null;
    if (type === "json") { try { return JSON.parse(r); } catch (_) { return null; } }
    if (type === "arrayBuffer") return new TextEncoder().encode(r);
    return r;
  }
  async put(key, value, opts = {}) {
    const args = ["SET", this.prefix + key, String(value)];
    if (opts && opts.expirationTtl) args.push("EX", String(Math.max(1, Math.floor(opts.expirationTtl))));
    await this.cmd_(...args);
  }
  async delete(key) { await this.cmd_("DEL", this.prefix + key); }
  async list(opts = {}) {
    const pre = this.prefix + ((opts && opts.prefix) || "");
    let cur = "0"; const keys = [];
    do {
      const r = await this.cmd_("SCAN", cur, "MATCH", pre + "*", "COUNT", "300");
      cur = String(r[0]);
      for (const k of r[1]) { keys.push({ name: String(k).slice(this.prefix.length) }); if (opts.limit && keys.length >= opts.limit) break; }
    } while (cur !== "0" && !(opts.limit && keys.length >= opts.limit));
    return { keys, list_complete: cur === "0", cursor: cur };
  }
}

class KVFallback_ {
  constructor(primary, secondary) { this.primary = primary; this.secondary = secondary; this.degraded = false; }
  async get(key, type) {
    try {
      const v = await this.primary.get(key, type);
      this.degraded = false;
      if (v !== null) return v;
    } catch (e) {
      this.degraded = true;
      try { this.primary.reset_(); } catch (_) {}
      if (!this.secondary) throw e;
      return await this.secondary.get(key, type);
    }
    if (!this.secondary) return null;
    try {
      const raw = await this.secondary.get(key);
      if (raw == null) return null;
      try { await this.primary.put(key, raw); } catch (_) {}
      if (type === "json") { try { return JSON.parse(raw); } catch (_) { return null; } }
      if (type === "arrayBuffer") return new TextEncoder().encode(raw);
      return raw;
    } catch (_) { return null; }
  }
  put(key, value, opts) {
    return this.primary.put(key, value, opts).then((r) => { this.degraded = false; return r; }).catch((e) => {
      this.degraded = true;
      try { this.primary.reset_(); } catch (_) {}
      if (!this.secondary) throw e;
      return this.secondary.put(key, value, opts);
    });
  }
  delete(key) {
    return this.primary.delete(key).catch((e) => {
      this.degraded = true;
      try { this.primary.reset_(); } catch (_) {}
      if (!this.secondary) throw e;
      return this.secondary.delete(key);
    }).then(async (r) => { try { if (this.secondary) await this.secondary.delete(key); } catch (_) {} return r; });
  }
  async list(opts) {
    let pk = [];
    try { pk = (await this.primary.list(opts)).keys || []; this.degraded = false; }
    catch (e) {
      this.degraded = true;
      try { this.primary.reset_(); } catch (_) {}
      if (!this.secondary) throw e;
      return await this.secondary.list(opts);
    }
    if (!this.secondary) return { keys: pk, list_complete: true, cursor: "" };
    try {
      const sk = (await this.secondary.list(opts)).keys || [];
      const seen = new Set(pk.map((k) => k.name));
      for (const k of sk) if (!seen.has(k.name)) pk.push(k);
    } catch (_) {}
    return { keys: pk, list_complete: true, cursor: "" };
  }
}

const kvCache_ = new WeakMap();
function KV_(env) {
  if (!env) return undefined;
  if (!env.VALKEY_URL) return env.KOROVA_NEWS;
  let c = kvCache_.get(env);
  if (!c) { c = new KVFallback_(new ValkeyKV(env), env.KOROVA_NEWS); kvCache_.set(env, c); }
  return c;
}
export const __valkey = { ValkeyKV, KVFallback_, KV_, ValkeyResp_ };
// ─── نهاية المحوّل ───
function kv(env) { return KV_(env); }
/* `env.KOROVA_NEWS` يقدر يكون **متغيّر نصّي** (واحد كتب فيه الـID) بلا ما يدير
   KV Binding — الأعراض ما هي هي (الحالة تضيع و`seen:0`) وما تبان. دابا تتقاس. */
function kvKind(env) {
  const n = kv(env);
  if (!n) return 'none';
  if (typeof n.get === 'function' && typeof n.put === 'function') return 'namespace';
  return typeof n;
}
let KV_ERR = '', KV_WRITES = 0, KV_WFAIL = 0;
/* قياس مباشر: الكتابة في KV تقدر تطيح (Free = 1000 كتابة/يوم للحساب) والقراءة تبقى
   خدّامة ⇒ الحالة (طلاشة/عَدّ/راحة) ما تثبّش. `probe` يقيس الكتابة بروحو ويجاوب
   بالكود الخام، بلا ما يعتمد على قراءة KV (هي اللي مخبّية العيب). */
async function kvWriteTest(env) {
  const n = kv(env);
  if (!n || typeof n.put !== 'function') return { ok: false, err: 'KOROVA_NEWS ماشي KV namespace (نوعو: ' + kvKind(env) + ')' };
  try { await n.put('korova:rai:selftest', String(Date.now())); return { ok: true, writes: KV_WRITES, fails: KV_WFAIL }; }
  catch (e) {
    return { ok: false, err: (e && e.code ? 'code ' + e.code + ' · ' : '') + String((e && e.message) || e).slice(0, 150),
      writes: KV_WRITES, fails: KV_WFAIL };
  }
}
function quiet(env) { return String((env && env.KH_NEWS_QUIET) || '') === '1'; }
/* 🛠️ v7.14: الحالة كتكتب غير إلا **تبدّلت** (pick/fbState/cycle…) — كان كل دورة
   كتكتب حتى بلا تبديل، وهادشي كيحرق ميزانية الكتابات (1000/يوم). */
const STATE_LAST_ = new Map();
async function stateSet(env, key, val) {
  if (quiet(env)) return;
  let j = '';
  try { j = JSON.stringify(val); } catch (e) { j = String(val); }
  if (STATE_LAST_.get(key) === j) return;
  await jset(env, key, val);
  if (!KV_LIMIT_) STATE_LAST_.set(key, j);
}
async function kvGet(env, key) {
  const n = kv(env);
  if (!n) return MEM.has(key) ? MEM.get(key) : null;
  try { return await n.get(key); } catch (e) { KV_ERR = 'get ' + key + ': ' + String((e && e.message) || e).slice(0, 90); return MEM.has(key) ? MEM.get(key) : null; }
}
/* 🛠️ v7.14: كي يوصل الحساب لسقف الكتابات اليومي (`KV put() limit exceeded for the
   day`) ما كايناش فايدة من محاولات زايدة: كنحبسو الكتابة فذاك الـisolate (القراءة
   مازال خدّامة، وMEM كيحافظ على الوظيفة داخل نفس الـisolate). */
let KV_LIMIT_ = false;
function kvIsLimitErr_(e) {
  const s = String((e && (e.message || e.code)) || e || '');
  return /limit exceeded|daily.*(limit|quota)|quota.*(exceed|limit)|429|too many/i.test(s);
}
async function kvSet(env, key, val) {
  MEM.set(key, val);
  const n = kv(env);
  if (!n) return;
  if (KV_LIMIT_) { KV_WFAIL++; return; }            /* 🛠️ v7.14: بلا محاولات زايدة */
  try { await n.put(key, String(val)); KV_WRITES++; }
  catch (e) {
    KV_ERR = 'put ' + key + ': ' + (e && e.code ? 'code ' + e.code + ' · ' : '') + String((e && e.message) || e).slice(0, 120);
    KV_WFAIL++;
    if (kvIsLimitErr_(e)) KV_LIMIT_ = true;
  }
}
async function kvDel(env, key) {
  MEM.delete(key);
  const n = kv(env);
  if (!n) return;
  try { await n.delete(key); } catch (e) { }
}
async function jget(env, key, def) {
  const raw = await kvGet(env, key);
  if (raw == null) return def;
  try { return JSON.parse(raw); } catch (e) { return def; }
}
async function jset(env, key, val) { await kvSet(env, key, JSON.stringify(val)); }

const K = {
  seen: 'korova:rai:seen',
  day: d => 'korova:rai:day:' + d,
  rday: d => 'korova:rai:rdays:' + d,
  cycle: 'korova:rai:last_cycle',
  pick: 'korova:rai:last_pick',
  fail: 'korova:rai:last_fail',
  qcur: 'korova:rai:qcur',
  paused: 'korova:rai:paused',
  fbState: 'korova:rai:fb_state',
  gday: d => 'korova:rai:gemday:' + d,
  gqday: d => 'korova:rai:groqday:' + d,
  gkeys: 'korova:rai:gemkeys',
  lock: 'korova:rai:lock'
};

/* ── HTTP صغارات ─────────────────────────────────────────────────────────── */
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
function json(obj, status) {
  return new Response(JSON.stringify(obj, null, 1), {
    status: status || 200,
    headers: Object.assign({ 'Content-Type': 'application/json;charset=utf-8', 'Cache-Control': 'no-store' }, CORS)
  });
}
/* ⚠️ fetch يطيح (Worker→Worker على `*.workers.dev` في نفس الحساب، DNS، TLS…) —
   بلا try/catch كان `fbPool` يطيح و`pool` يبلع الخطأ ⇒ `state` فاضي بلا رسالة. */
async function httpJson(url, opt) {
  try {
    const r = await fetch(url, opt || {});
    let text = '';
    try { text = await r.text(); } catch (e) { text = ''; }
    return { code: r.status, text: text, headers: r.headers };
  } catch (e) {
    return { code: 0, text: '', err: String((e && e.message) || e || 'fetch فشل').slice(0, 140), thrown: true };
  }
}

/* ── Blogger OAuth (refresh token ← access token) ─────────────────────────── */
let TOK = { v: '', at: 0 };
async function googleToken(env) {
  if (TOK.v && Date.now() - TOK.at < 3300000) return TOK.v;
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_REFRESH_TOKEN)
    throw new Error('ناقص GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: String(env.GOOGLE_CLIENT_ID), client_secret: String(env.GOOGLE_CLIENT_SECRET),
      refresh_token: String(env.GOOGLE_REFRESH_TOKEN), grant_type: 'refresh_token'
    }).toString()
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Error('OAuth فشل (' + r.status + '): ' + String(d.error_description || d.error || '').slice(0, 160));
  TOK = { v: d.access_token, at: Date.now() };
  return TOK.v;
}
async function blogger(env, path, method, body, extraHeaders) {
  const blogId = String(env.KH_NEWS_BLOG_ID || KH.BLOG_ID);
  const tok = await googleToken(env);
  const r = await fetch('https://blogger.googleapis.com/v3/blogs/' + blogId + path, {
    method: method || 'GET',
    headers: Object.assign({ Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', Accept: 'application/json' }, extraHeaders || {}),
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  if (r.status < 200 || r.status >= 300) {
    let msg = text;
    try { msg = (JSON.parse(text).error && JSON.parse(text).error.message) || text; } catch (e) { }
    throw new Error('Blogger ' + r.status + ': ' + String(msg).slice(0, 200));
  }
  const data = text ? JSON.parse(text) : {};
  const etag = r.headers && r.headers.get ? String(r.headers.get('etag') || '') : '';
  if (etag && data && typeof data === 'object' && !Array.isArray(data)) {
    try { Object.defineProperty(data, '__httpEtag', { value:etag, enumerable:false }); } catch (e) { }
  }
  return data;
}
async function bloggerPublishedKeys(env) { return await jget(env, MOBILE_PUBLISHED33_, {}); }

/* ── اختيار المزوّد ─────────────────────────────────────────────────────────
   الأولوية: الإعداد الصريح KH_NEWS_AI_PROVIDER؛ وإذا غاب، NVIDIA_API_KEY يختار Nemotron قبل Groq.
   KH_NEWS_AI_PROVIDER=gemini هو الاختيار الصريح الوحيد للرجوع إلى Gemini. */
function llmProvider(env) {
  const p = String((env && env.KH_NEWS_AI_PROVIDER) || '').trim().toLowerCase();
  if (p === 'groq' || p === 'gemini' || p === 'nvidia') return p;
  return env && env.NVIDIA_API_KEY ? 'nvidia' : (env && env.GROQ_API_KEY ? 'groq' : 'gemini');
}
function llmHasKey(env) { const p = llmProvider(env); return p === 'groq' ? !!(env && env.GROQ_API_KEY) : (p === 'nvidia' ? !!(env && env.NVIDIA_API_KEY) : gemKeys(env).length > 0); }

/* ── Gemini (نفس موديلات راي ونفس الـprompts) ─────────────────────────────── */
/* الحصّة المجانية: دورة فاشلة وحدة كانت تحرق ~40 نداء في 2.5 دقيقة ⇒ سقف
   للدورة وسقف لليوم، مسجّلين في KV (ما يتبدّلش بعزل isolate). */
let GEM_CYCLE = 0;
function gemCaps(env) {
  return {
    cycle: Math.max(1, Number(env && env.KH_NEWS_GEM_CALLS || KHN.GEM_CALLS_CAP) || 12),
    day: Math.max(1, Number(env && env.KH_NEWS_GEM_DAY_CAP || KHN.GEM_DAY_CAP) || 120)
  };
}
let GEM_DAY = -1, GEM_DIRTY = false;
/* 🛠️ v7.14: العدّادات الثلاثة (Gemini/Groq/NVIDIA) فـ**مفتاح واحد** وكتابة وحدة
   فالدورة — كانو 3 كتابات/دورة (≈144/يوم) وهي أول حاجة كتحرق السقف.
   القراءة متوافقة: إلا كان المفتاح الجديد خاوي نقراو المفاتيح القديمة. */
const KHN_CTR_K_ = d => 'korova:rai:counters:' + d;
let KHN_CTR_ = null;
async function khNCounters_(env) {
  const day = khToday_();
  if (KHN_CTR_ && KHN_CTR_.day === day) return KHN_CTR_;
  let c = { day: day, gem: 0, groq: 0, nv: 0 };
  try {
    const rawC = await kvGet(env, KHN_CTR_K_(day));
    if (rawC) { const j = JSON.parse(rawC); if (j && typeof j === 'object') c = { day: day, gem: Number(j.gem || 0), groq: Number(j.groq || 0), nv: Number(j.nv || 0) }; }
  } catch (e) {}
  if (!c.gem && !c.groq && !c.nv) {                       /* توافق مع المفاتيح القديمة */
    try { c.gem = Number(await kvGet(env, K.gday(day)) || 0); } catch (e) {}
    try { c.groq = Number(await kvGet(env, K.gqday(day)) || 0); } catch (e) {}
    try { c.nv = Number(await kvGet(env, 'korova:rai:nvidiaday:' + day) || 0); } catch (e) {}
  }
  KHN_CTR_ = c;
  return c;
}
async function khNCountersFlush_(env) {
  if (!GEM_DIRTY && !GROQ_DIRTY && !NVIDIA_DIRTY) return 0;
  const c = KHN_CTR_ || (await khNCounters_(env));
  c.gem = Math.max(Number(c.gem || 0), Number(GEM_DAY || 0));
  c.groq = Math.max(Number(c.groq || 0), Number(GROQ_DAY || 0));
  c.nv = Math.max(Number(c.nv || 0), Number(NVIDIA_DAY || 0));
  GEM_DIRTY = false; GROQ_DIRTY = false; NVIDIA_DIRTY = false;   /* كتابة وحدة مهما تعاودو */
  await kvSet(env, KHN_CTR_K_(c.day), JSON.stringify({ v: 1, gem: c.gem, groq: c.groq, nv: c.nv }));
  return 1;
}
async function gemDayUsed(env) {
  if (GEM_DAY < 0) { const c = await khNCounters_(env); GEM_DAY = Number(c.gem || 0); }
  return GEM_DAY;
}
/* كل نداء كان يدير كتابة KV — مع سقف 1000 كتابة/يوم هادا بذّة. دابا: عدّاد في
   الذاكرة، والكتابة تتصرّف مرة وحدة في آخر الدورة (`gemFlush`). */
async function gemSpend(env) { GEM_CYCLE++; GEM_DAY = await gemDayUsed(env) + 1; GEM_DIRTY = true; }
async function gemFlush(env) { await khNCountersFlush_(env); }   /* 🛠️ v7.14 */
/* `GEMINI_API_KEY` يقبل مفاتيح مفصولين بفاصلة/مسافة. **مهم**: حدود جوجل
   (RPM/TPM/RPD) **لكل مشروع** لا لكل مفتاح ⇒ مفتاحين في نفس المشروع = نفس الحصّة؛
   اللي يفيد هو مفتاح من **مشروع Google ثاني**. دابا المفتاح اللي جاب 429 يوضع في
   راحة، والدورة تستعمل اللي بعده مباشرة. المفاتيح ما تتكتبش في KV — غير بصمتها. */
function gemFp_(k) { const s = String(k || ''); return s.length > 12 ? s.slice(0, 4) + '…' + s.slice(-4) : 'مفتاح'; }
function gemKeys(env) {
  const seen = {};
  return String((env && env.GEMINI_API_KEY) || '').split(/[\s,;]+/).map(x => x.trim())
    .filter(x => x && !seen[x] && (seen[x] = 1));
}
function gemRestMin(env) { return Math.max(1, Number(env && env.KH_NEWS_KEY_REST_MIN) || KHN.GEM_KEY_REST_MIN || 45); }
async function gemRestMap(env) {
  const m = await jget(env, K.gkeys, null);
  return (m && typeof m === 'object' && !Array.isArray(m)) ? m : {};
}
async function gemSetRest(env, i, min) { const m = await gemRestMap(env); m[i] = Date.now() + min * 60000; await jset(env, K.gkeys, m); }
async function gemClearRest(env, i) { const m = await gemRestMap(env); if (m[i]) { delete m[i]; await jset(env, K.gkeys, m); } }
/* نداء الكاتب. `maxOutputTokens` الصغير يقتل الرد مع موديلات التفكير
   (gemini-3.x يحرق التوكنز في reasoning ⇒ رد فارغ أو JSON مقطوع) ⇒ دابا:
   ميزانية أساس = KHN.GEMINI_MAX_OUTPUT، ومحاولة تانية بالضّعف إلا انقطع الرد،
   وbackoff على 429/503. `GEM_INFO` يورّي شنية صرت (لـprobe ولرسايل الخطأ). */
let GEM_INFO = { model: '', finish: '', tokens: 0, len: 0, budget: 0 };
async function gemCallOnce(env, key, model, payload) {
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) +
    ':generateContent?key=' + encodeURIComponent(key);
  const r = await httpJson(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  if (r.code !== 200) {
    let j = {};
    try { j = JSON.parse(r.text || '{}'); } catch (e) { j = {}; }
    const er = (j && j.error) || {};
    return {
      code: r.code, status: String(er.status || ''),
      msg: String(er.message || r.err || r.text || '').replace(/\s+/g, ' ').slice(0, 140)
    };
  }
  let data = {};
  try { data = JSON.parse(r.text); } catch (e) { data = {}; }
  const c0 = (data.candidates && data.candidates[0]) || {};
  const parts = (c0.content && c0.content.parts) || [];
  let txt = '';
  parts.forEach(pp => { txt += ((pp && pp.text) || '') + '\n'; });
  return {
    code: 200, txt: txt.trim(),
    finish: String(c0.finishReason || (data.promptFeedback && data.promptFeedback.blockReason) || ''),
    tokens: (data.usageMetadata && (data.usageMetadata.candidatesTokenCount || data.usageMetadata.thoughtsTokenCount)) || 0
  };
}
/* ── Groq OpenAI-compatible chat completions ─────────────────────────────────
   الموديل الافتراضي openai/gpt-oss-20b. عدّاد محلي مستقل عن Gemini؛ لا يسجّل
   قيمة المفتاح. السقف الداخلي 240 طلب/UTC day و4 للدورة لحماية حدود الحساب. */
let GROQ_CYCLE = 0, GROQ_DAY = -1, GROQ_DAY_KEY = '', GROQ_DIRTY = false;
let GROQ_INFO = { model: '', finish: '', promptTokens: 0, completionTokens: 0, len: 0, budget: 0 };
function groqToday_() { return Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd'); }
function groqCaps(env) {
  return {
    cycle: Math.max(1, Number(env && env.KH_NEWS_GROQ_CALLS) || KHN.GROQ_CALLS_CAP || 4),
    day: Math.max(1, Number(env && env.KH_NEWS_GROQ_DAY_CAP) || KHN.GROQ_DAY_CAP || 240),
    output: Math.max(256, Number(env && env.KH_NEWS_GROQ_MAX_OUTPUT) || KHN.GROQ_MAX_OUTPUT || 1600)
  };
}
async function groqDayUsed(env) {
  const day = groqToday_();
  if (GROQ_DAY_KEY !== day || GROQ_DAY < 0) {
    const c = await khNCounters_(env);           /* 🛠️ v7.14 */
    GROQ_DAY = Number(c.groq || 0);
    GROQ_DAY_KEY = day;
    GROQ_DIRTY = false;
  }
  return GROQ_DAY;
}
async function groqSpend(env) { GROQ_CYCLE++; GROQ_DAY = await groqDayUsed(env) + 1; GROQ_DIRTY = true; }
async function groqFlush(env) { await khNCountersFlush_(env); }   /* 🛠️ v7.14 */
async function groqCallOnce(env, system, user, budget) {
  const model = String(env.KH_NEWS_GROQ_MODEL || KHN.GROQ_MODEL || 'openai/gpt-oss-20b');
  const r = await httpJson('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + String(env.GROQ_API_KEY || '').trim() },
    body: JSON.stringify({
      model: model,
      /* GPT-OSS on Groq recommends putting instructions in the user message;
         keep the existing KOROVA system prompt, but serialize it here. */
      messages: [{ role: 'user', content: String(system || '') + '\n\n' + String(user || '') }],
      temperature: 0.55,
      max_completion_tokens: budget,
      reasoning_effort: 'low',
      include_reasoning: false,
      stream: false
    })
  });
  if (r.code !== 200) {
    let j = {};
    try { j = JSON.parse(r.text || '{}'); } catch (e) { j = {}; }
    const er = (j && j.error) || {};
    return {
      code: r.code, status: String(er.code || er.type || ''),
      msg: String(er.message || r.err || r.text || '').replace(/\s+/g, ' ').slice(0, 180),
      retryAfter: r.headers && r.headers.get ? String(r.headers.get('retry-after') || '') : '',
      reset: r.headers && r.headers.get ? String(r.headers.get('x-ratelimit-reset-requests') || '') : ''
    };
  }
  let data = {};
  try { data = JSON.parse(r.text || '{}'); } catch (e) { data = {}; }
  const choice = (data.choices && data.choices[0]) || {};
  const message = choice.message || {};
  let txt = '';
  if (typeof message.content === 'string') txt = message.content;
  else if (Array.isArray(message.content)) txt = message.content.map(x => x && (x.text || '')).join('\n');
  const usage = data.usage || {};
  return {
    code: 200, model: model, txt: String(txt || '').trim(), finish: String(choice.finish_reason || ''),
    promptTokens: Number(usage.prompt_tokens || 0), completionTokens: Number(usage.completion_tokens || 0)
  };
}
async function groqRaw(env, system, user, maxTokens) {
  const key = String((env && env.GROQ_API_KEY) || '').trim();
  if (!key) throw new Error('GROQ_API_KEY ناقص');
  const caps = groqCaps(env), day0 = await groqDayUsed(env);
  if (day0 >= caps.day) throw new Error('Groq: السقف الداخلي لليوم (' + day0 + '/' + caps.day + ') وصل — راجع GROQ limits أو عدّل KH_NEWS_GROQ_DAY_CAP');
  if (GROQ_CYCLE >= caps.cycle) throw new Error('Groq: سقف النداءات للدورة (' + GROQ_CYCLE + '/' + caps.cycle + ') وصل');
  const budget = Math.max(256, Math.min(caps.output, Number(maxTokens) || caps.output));
  await groqSpend(env);
  const r = await groqCallOnce(env, system, user, budget);
  GROQ_INFO = { model: r.model || String(env.KH_NEWS_GROQ_MODEL || KHN.GROQ_MODEL), finish: r.finish || '',
    promptTokens: r.promptTokens || 0, completionTokens: r.completionTokens || 0,
    len: (r.txt || '').length, budget: budget };
  if (r.code !== 200) {
    const retry = r.retryAfter ? ' · Retry-After=' + r.retryAfter : '';
    const reset = r.reset ? ' · reset=' + r.reset : '';
    throw new Error('Groq HTTP ' + r.code + retry + reset + (r.msg ? ': ' + r.msg : ''));
  }
  if (!r.txt) throw new Error('Groq: ردّ فارغ' + (r.finish ? ' (finish=' + r.finish + ')' : ''));
  return r.txt;
}


/* NVIDIA Nemotron adapter — one publication cycle can spend at most five calls. */
const NEMOTRON_MODEL_ = 'nvidia/nemotron-3-ultra-550b-a55b';
let NVIDIA_CYCLE = 0, NVIDIA_DAY = -1, NVIDIA_DAY_KEY = '', NVIDIA_DIRTY = false;
let NVIDIA_INFO = { model: '', finish: '', promptTokens: 0, completionTokens: 0, len: 0, budget: 0 };
function nvidiaToday_() { return Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd'); }
function nvidiaCaps(env) {
  return {
    /* 🔧 v7.5: كان مسقوفًا في 5 بالقوة — ما يكفيش لخبر واحد كامل (3-4 نداءات).
       🔧 v7.6: 12 → 20 (NVIDIA هو الكاتب الأساسي: ما يوقفش قبل الاحتياط). */
    cycle: Math.max(1, Math.min(40, Number(env && env.KH_NEWS_NVIDIA_CALLS) || 20)),
    day: Math.max(1, Math.min(240, Number(env && env.KH_NEWS_NVIDIA_DAY_CAP) || 240)),
    output: Math.max(256, Math.min(4096, Number(env && env.KH_NEWS_NVIDIA_MAX_OUTPUT) || 3072))
  };
}
async function nvidiaDayUsed(env) {
  const day = nvidiaToday_();
  if (NVIDIA_DAY_KEY !== day || NVIDIA_DAY < 0) {
    const c = await khNCounters_(env);           /* 🛠️ v7.14 */
    NVIDIA_DAY = Number(c.nv || 0);
    NVIDIA_DAY_KEY = day;
    NVIDIA_DIRTY = false;
  }
  return NVIDIA_DAY;
}
async function nvidiaSpend(env) {
  NVIDIA_CYCLE++;
  NVIDIA_DAY = await nvidiaDayUsed(env) + 1;
  NVIDIA_DIRTY = true;
}
async function nvidiaFlush(env) { await khNCountersFlush_(env); }   /* 🛠️ v7.14 */
async function nvidiaRaw(env, system, user, maxTokens) {
  /* 🔑 v: المفتاح من الخزنة (KV) أولًا — باش التبديل من التليفون يخدم بلا Redeploy */
  const key = await nvidiaKeyOf_(env);
  if (!key) throw new Error('NVIDIA_API_KEY ناقص');
  const caps = nvidiaCaps(env);
  const day0 = await nvidiaDayUsed(env);
  if (day0 >= caps.day) throw new Error('NVIDIA: السقف الداخلي لليوم (' + day0 + '/' + caps.day + ') وصل');
  if (NVIDIA_CYCLE >= caps.cycle) throw new Error('NVIDIA: سقف النداءات للدورة (' + NVIDIA_CYCLE + '/' + caps.cycle + ') وصل');
  const model = String(env.KH_NEWS_NVIDIA_MODEL || NEMOTRON_MODEL_);
  const budget = Math.max(256, Math.min(caps.output, Number(maxTokens) || caps.output));
  /* 🛠️ v7.13.1: 524 (بوابة NVIDIA كتطوّل) كان كيقتل الدورة كلها: nvidia 65/240 نداء
     ومازال كيرجع «HTTP 524»، وGroq 429، فالدورة كتدخل «راحة» بلا حتى محاولة.
     دابا: سقف وقت + إعادة محاولة واحدة بميزانية نص (ردود أقصر = أسرع = كتنجح). */
  const tmoMs = Math.max(10000, Math.min(120000, Number(env && env.KH_NEWS_NVIDIA_TIMEOUT_MS) || 45000));
  async function nvCall(bud){
    const ac = (typeof AbortController === 'function') ? new AbortController() : null;
    const tm = ac ? setTimeout(function(){ try{ ac.abort(); }catch(e){} }, tmoMs) : null;
    try {
      const r = await httpJson('https://integrate.api.nvidia.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: 'Bearer ' + key },
        signal: ac ? ac.signal : undefined,
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: String(system || '') },
            { role: 'user', content: String(user || '') }
          ],
          temperature: 0.55,
          top_p: 0.95,
          max_tokens: bud,
          stream: false,
          chat_template_kwargs: { enable_thinking: false }
        })
      });
      return r;
    } finally { if (tm) clearTimeout(tm); }
  }
  await nvidiaSpend(env);
  let r = await nvCall(budget), retried = 0;
  if (r.code === 524 || r.code === 503 || r.code === 0) {
    retried = 1;
    await nvidiaSpend(env);
    const small = Math.max(512, Math.round(budget / 2));
    r = await nvCall(small);
  }
  let data = {};
  try { data = JSON.parse(r.text || '{}'); } catch (e) { data = {}; }
  if (r.code !== 200) {
    const err = (data && data.error) || {};
    throw new Error('NVIDIA HTTP ' + r.code + (retried ? ' (حتى بعد إعادة بميزانية نص)' : '') + ': ' + String(err.message || r.err || r.text || 'request failed').replace(/\s+/g, ' ').slice(0, 160));
  }
  const choice = (data.choices && data.choices[0]) || {};
  const message = choice.message || {};
  let text = '';
  if (typeof message.content === 'string') text = message.content;
  else if (Array.isArray(message.content)) text = message.content.map(x => x && (x.text || '')).join('\n');
  text = String(text || '').trim();
  NVIDIA_INFO = {
    model: String(data.model || model), finish: String(choice.finish_reason || ''),
    promptTokens: Number(data.usage && data.usage.prompt_tokens || 0),
    completionTokens: Number(data.usage && data.usage.completion_tokens || 0),
    len: text.length, budget: budget
  };
  if (!text) throw new Error('NVIDIA: الرد فارغ' + (choice.finish_reason ? ' (finish=' + choice.finish_reason + ')' : ''));
  return text;
}

/* 🔁 v7.2 — سلسلة الكتّاب: nvidia → groq → gemini
   ---------------------------------------------------------------------------
   قبل: إذا المزوّد النشط طاح (402/429/موديل مسحوب) النص ما يتكتبش، الخبر يترفض،
   ويدخل «راحة 30 دقيقة» ⇒ يبان كأن النشر حبس. دابا: نجرّبو البديل تلقائيًا
   قبل ما نرفضو الخبر. لإطفاء الشوكة: KH_NEWS_FALLBACK=0
   (ولا KH_NEWS_FALLBACK_GROQ=0 / KH_NEWS_FALLBACK_GEMINI=0 للتحكم منفصل). */
function khNFallbackOn_(env, name) {
  if (String((env && env.KH_NEWS_FALLBACK) || '1') === '0') return false;
  if (name === 'groq' && String((env && env.KH_NEWS_FALLBACK_GROQ) || '1') === '0') return false;
  if (name === 'gemini' && String((env && env.KH_NEWS_FALLBACK_GEMINI) || '1') === '0') return false;
  return true;
}
/* 🧭 v7.6 — حالة سلسلة الكتّاب (تظهر في /?type=health تحت writerChain). */
let KHN_WRITER = { ok: null, lastFallbackAt: null, errs: {} };
/* 🧭 v7.6 — ترتيب السلسلة: **NVIDIA هو الكاتب**، وGroq/Gemini احتياط غير كي يحبس.
   • NVIDIA كيتحطّ أولًا كي مفتاحو موجود (بي ديولا من KH_NEWS_AI_PROVIDER).
   • تبديل ترتيب الاحتياط: KH_NEWS_FALLBACK_ORDER=gemini,groq
   • ترجيع السلوك القديم (المزوّد المختار أولًا): KH_NEWS_NVIDIA_PRIMARY=0 */
async function khNChain_(env) {
  const chain = [];
  const nvFirst = String((env && env.KH_NEWS_NVIDIA_PRIMARY) || '1') !== '0';
  let hasNv = false;
  if (nvFirst) {
    hasNv = !!String(((env && env.NVIDIA_API_KEY) || '')).trim();
    if (!hasNv) { try { hasNv = !!String((await nvidiaKeyOf_(env)) || '').trim(); } catch (e) { hasNv = false; } }
  }
  if (hasNv) chain.push('nvidia');
  else {
    const p0 = llmProvider(env);
    if (p0 !== 'nvidia') chain.push(p0);
  }
  const order = String((env && env.KH_NEWS_FALLBACK_ORDER) || 'groq,gemini')
    .toLowerCase().split(/[,\s]+/).map(function (x) { return x.trim(); }).filter(Boolean);
  for (let i = 0; i < order.length; i++) {
    const name = order[i];
    if (name !== 'groq' && name !== 'gemini') continue;
    if (chain.indexOf(name) >= 0) continue;
    if (!khNFallbackOn_(env, name)) continue;
    if (name === 'groq' && !(env && env.GROQ_API_KEY)) continue;
    if (name === 'gemini' && !gemKeys(env).length) continue;
    chain.push(name);
  }
  if (!chain.length) chain.push(llmProvider(env));
  return chain;
}
async function geminiRaw(env, system, user, maxTokens, prefer) {
  let chain = await khNChain_(env);
  /* 🎯 v7.8: تفضيل مؤقّت لمزوّد فنداء معيّن (مثال: المدقّق يعتمد Gemini) —
     بلا ما يتبدّل الكاتب الأساسي (NVIDIA) ولا باقي السلسلة. */
  const pref = String(prefer || '').toLowerCase().trim();
  if (pref && chain.indexOf(pref) > 0) chain = [pref].concat(chain.filter(function (x) { return x !== pref; }));
  let lastErr = null, capHit = false, msgs = [];
  for (let i = 0; i < chain.length; i++) {
    const step = chain[i];
    try {
      let out = '';
      if (step === 'nvidia') out = await nvidiaRaw(env, system, user, maxTokens);
      else if (step === 'groq') out = await groqRaw(env, system, user, maxTokens);
      else out = await geminiRawDirect(env, system, user, maxTokens);
      /* v7.6: نسجّلو شكون كتب (والأساسي ولا الاحتياط) باش يبان في health */
      KHN_WRITER.ok = { provider: step, primary: step === chain[0], at: new Date().toISOString() };
      if (step !== chain[0]) KHN_WRITER.lastFallbackAt = new Date().toISOString();
      /* v7.6: نمسحو غير خطأ الكاتب اللي نجح — أخطاء غيره تبقى باينة في health
         (مثال: nvidia طاح وgroq كتب ⇒ خطأ nvidia يبقى مسجّل ولا يختفي). */
      delete KHN_WRITER.errs[step];
      return out;
    } catch (e) {
      lastErr = e;
      const msg = String((e && e.message) || e).replace(/\s+/g, ' ').slice(0, 200);
      KHN_WRITER.errs[step] = msg.slice(0, 180);
      if (/سقف النداءات|cycle cap/i.test(msg)) capHit = true;
      msgs.push(step + ': ' + msg.slice(0, 90));
      if (i + 1 < chain.length) Logger.log('🔁 الكاتب «' + step + '» طاح (' + msg.slice(0, 120) + ') — نمرّ للبديل «' + chain[i + 1] + '».');
      else Logger.log('❌ كل الكتّاب طاحو — آخر خطأ (' + step + '): ' + msg.slice(0, 120));
    }
  }
  /* v7.5: إذا الفشل سببو استهلاك ميزانية الدورة ⇒ ما نحرقوش الدورة براحة كاتب. */
  if (capHit) throw new Error('ميزانية الكاتب خلصت فهاد الدورة — ' + msgs.join(' | ').slice(0, 260));
  /* v7.6: رسالة الفشل تبدا بالكاتب الأساسي (nvidia) — قبل كانت تدفن سببو ورا
     خطأ آخر كاتب (Gemini) وتخلّي التشخيص غالط. */
  if (msgs.length) {
    throw new Error('الكاتب الأساسي («' + chain[0] + '») طاح: ' + msgs[0] +
      (msgs.length > 1 ? ' || الاحتياط: ' + msgs.slice(1).join(' | ') : ''));
  }
  throw lastErr || new Error('ماكاش كاتب متاح (جرّبنا: ' + chain.join(' → ') + ')');
}
/* مسار Gemini الخام (نفس القديم حرفيًا) — يُنادى من السلسلة أو مباشرة. */
async function geminiRawDirect(env, system, user, maxTokens) {
  const keys = gemKeys(env);
  if (!keys.length) throw new Error('GEMINI_API_KEY ناقص');
  const models = [].concat(String(env.KH_NEWS_MODEL || '').split(/[ ,]+/).filter(Boolean),
    (KHN.GEMINI_MODELS && KHN.GEMINI_MODELS.length) ? KHN.GEMINI_MODELS : ['gemini-3.8-flash'])
    .filter(function (m, i, a) { return m && a.indexOf(m) === i; });
  const base0 = Math.max(512, Number(env.KH_NEWS_MAX_OUTPUT) || Number(maxTokens) || KHN.GEMINI_MAX_OUTPUT);
  const caps = gemCaps(env);
  const day0 = await gemDayUsed(env);
  if (day0 >= caps.day)
    throw new Error('Gemini: سقف اليوم (' + day0 + '/' + caps.day + ') وصل — بدّل المشروع ولا زوّد KH_NEWS_GEM_DAY_CAP');
  const force = String(env.KH_NEWS_FORCE_KEY || '') === '1';   /* للتشخيص: `?type=probe&key=…` */
  const rest0 = force ? {} : await gemRestMap(env);
  const now = Date.now();
  const live = [];
  keys.forEach((k, i) => { if (!(Number(rest0[i] || 0) > now)) live.push(i); });
  if (!live.length) {
    const until = keys.map((k, i) => Number(rest0[i] || 0)).filter(x => x > now);
    const left = until.length ? Math.ceil((Math.min.apply(null, until) - now) / 60000) : 0;
    throw new Error('Gemini: كل المفاتيح (' + keys.length + ') في راحة ' + left + ' د — زيد مفتاح من **مشروع Google ثاني** (الحصّة لكل مشروع، مو لكل مفتاح)');
  }
  const fails = [], reasons = [];
  let best = '', quotaKeys = 0;
  for (const ki of live.slice(0, 3)) {
    const key = keys[ki];
    let keyQuota = false;
    for (const m of models) {
      for (let t = 0, budget = base0; t < 2; t++, budget = Math.min(8192, Math.round(budget * 2))) {
        if (GEM_CYCLE >= caps.cycle || (await gemDayUsed(env)) >= caps.day) break;
        await gemSpend(env);
        const r = await gemCallOnce(env, key, m, {
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { temperature: 0.55, maxOutputTokens: budget }
        });
        if (r.code === 200) {
          GEM_INFO = { model: m, key: gemFp_(key), finish: r.finish, tokens: r.tokens || 0, len: (r.txt || '').length, budget: budget };
          if (r.txt && r.finish !== 'MAX_TOKENS') { await gemClearRest(env, ki); return r.txt; }
          if (r.txt && r.txt.length > best.length) best = r.txt;
          fails.push(gemFp_(key) + '/' + m.replace(/^gemini-/, '') + ': ' + (r.txt ? 'انقطع (' + r.txt.length + ' حرف · ' + budget + ' توكين)' : 'فارغ (' + budget + ' توكين)'));
          continue;
        }
        fails.push(gemFp_(key) + '/' + m.replace(/^gemini-/, '') + ':' + (r.status || ('HTTP ' + r.code)));
        if (r.msg && reasons.indexOf(r.msg) < 0) reasons.push(r.msg);
        if (/429|RESOURCE_EXHAUSTED|RATE_LIMIT/i.test((r.status || '') + ' HTTP ' + r.code)) { keyQuota = true; break; }
        break;   /* 404 / 400 / 403 ⇒ موديل ثاني (ولا مفتاح ثاني) */
      }
      if (best) break;   /* 429 ما يوقّفش الباقين: حدود جوجل لكل موديل (واحد يخليك واللي بعده يخدم) */
    }
    if (keyQuota) {
      quotaKeys++;
      /* مفتاح وحيد ⇒ ما نحبسوش (الراحة العامة `writerRest` تكفي، والـprobe يلاقيحصّو) */
      if (keys.length > 1) await gemSetRest(env, ki, gemRestMin(env));
    }
  }
  if (best) return best;
  const j = fails.join(' ');
  const nEx = (j.match(/RESOURCE_EXHAUSTED|429|RATE_LIMIT/gi) || []).length;
  const n404 = (j.match(/NOT_FOUND|404/gi) || []).length;
  const n403 = (j.match(/PERMISSION_DENIED|API_KEY_INVALID|403/gi) || []).length;
  const verdict = (quotaKeys && quotaKeys >= live.length)
    ? (keys.length === 1
      ? 'حصّة المشروع خلصات (429 على ' + nEx + ' موديل) — زيد مفتاح من مشروع Google ثاني في GEMINI_API_KEY'
      : live.length + ' مفاتيح كلها 429 ⇒ نفس المشروع غالبًا (الحدود لكل مشروع)')
    : (nEx ? 'الحصّة خلصات في ' + nEx + '/' + models.length + ' موديل (429) — استنى ولا بدّل GEMINI_API_KEY'
    : (n404 === fails.length && n404 ? 'كل الموديلات 404 — المفتاح ما يخدم على وحّد منها: بدّل KH_NEWS_MODEL'
    : (n403 ? 'المفتاح مرفوض (403) — GEMINI_API_KEY خايب ولا بلا صلاحية'
    : 'ردّ الموديلات كلو فشل')));
  const byStatus = {}, ord = [];
  fails.forEach(f => {
    const i = f.lastIndexOf(':'), k = f.slice(i + 1);
    if (!byStatus[k]) { byStatus[k] = []; ord.push(k); }
    byStatus[k].push(f.slice(0, i));
  });   /* نفس السبب يتقال مرة وحدة، والباقي يوفّر البلاص في `why` */
  const tally = ord.map(k => byStatus[k].join(', ') + ' ⇒ ' + k).join(' · ');
  throw new Error('Gemini: ' + verdict + (reasons[0] ? ' · «' + reasons[0].slice(0, 60) + '»' : '') + ' · ' + tally);
}
async function geminiJson(env, system, user, maxTokens) {
  return khNJson_(await geminiRaw(env, system, user, maxTokens));
}

/* ── المصادر ──────────────────────────────────────────────────────────────── */
function fbBase(env) {
  const raw = String(env.KH_NEWS_FB_URL || 'https://noisy-lake-f72a.hkym25608.workers.dev').trim();
  if (!raw || /off|none/i.test(raw)) return '';
  return /^https?:\/\//i.test(raw) ? raw.replace(/\/+$/, '') : 'https://' + raw.replace(/^\/+/, '').replace(/\/+$/, '');
}
function sourceMode(env) {
  let w = String(env.KH_NEWS_SOURCE || KHN.SOURCE || 'fb').trim().toLowerCase();
  if (!fbBase(env)) w = 'news';
  if (w !== 'fb' && w !== 'news') w = 'fb+news';
  return { name: w, fb: w === 'fb' || w === 'fb+news', news: w === 'news' || w === 'fb+news' };
}

if (!KHN.PAGE_TIMEOUT_MS) KHN.PAGE_TIMEOUT_MS = 9000;   /* ⏱️ حدّ وقت قراية صفحة الخبر (ms) */
/* الموديلات: نفس المتاع سكربتو اللي خدّام (`gemini-3.8-flash`) + احتياطيات.
   `KH_NEWS_MODEL` (فاصل بينهم  ,  ) يغّلّب. اللي فات كان `gemini-2.5-flash`
   و جوجل ردّت **HTTP 404** ⇒ الكاتب ما يطلع والو ⇒ `found:0`/ما فيش نشر. */
KHN.GEMINI_MODELS = [].concat(['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-flash-latest'],
  KHN.GEMINI_MODELS || [], (KHN.GEMINI_MODEL && !/2\.(?:5|0)-flash/.test(KHN.GEMINI_MODEL)) ? [KHN.GEMINI_MODEL] : [])
  .filter(function (m, i, a) { return m && a.indexOf(m) === i; });

/* ⏱️ timeout إجباري: موقع يتهرّب (socket مفتوح بلا رد) كان يجمّد الدورة كاملة
   حنى ينفد وقت الووركر. الوقت الزايد ⇒ نعدّو كيمة بحال `code: 0` ⇒ البول يكمل. */
/* 🆕 v7.11 — قارئ وسيط: بعض المواقع كتحجب قراية السيرفرات (Transfermarkt كيردّ
   202 بتحدّي، FBref كيردّ 403…). القارئ كيجيب الصفحة ويعاود يخرّجها نص/ماركداون
   ⇒ يولّي عندنا نص السند. يخدم غير كي القراية المباشرة تفشل (بلا كلفة فالوضع العادي).
   • KH_NEWS_READER: عنوان القارئ (افتراضي https://r.jina.ai/)
   • KH_NEWS_READER=0 ⇒ يطفّى كامل
   • KH_NEWS_READER_HOSTS: نطاقات إجبارية للقارئ (افتراضي: Transfermarkt)
   • KH_NEWS_READER_FALLBACK=0 ⇒ ما نجرّبوش القارئ لباقي النطاقات كي تفشل القراية */
const KHN_READER_HOSTS_ = ['transfermarkt.com', 'transfermarkt.us', 'transfermarkt.de', 'transfermarkt.co.uk'];
let READER_USED_ = 0;
function khNReaderOn_(env) { return String((env && env.KH_NEWS_READER) || '1') !== '0'; }
function khNReaderBase_(env) {
  /* 🐞 كان: String('').replace(/\/?$/,'/') ⇒ '/' (باگ: العنوان يولّي '/url').
     دابا: بلا قيمة ⇒ الافتراضي، وبقيمة ⇒ كنضمنو سلاش وحدة فالآخر. */
  const v = String((env && env.KH_NEWS_READER) || '').trim();
  if (!v) return 'https://r.jina.ai/';
  return v.replace(/\/+$/, '') + '/';
}
function khNReaderNeeded_(env, url, code, len) {
  const ok = (code >= 200 && code < 300 && len >= 600);
  if (ok) return false;
  if (!khNReaderOn_(env)) return false;
  const u = String((env && env.KH_NEWS_READER_HOSTS) || '').toLowerCase();
  const hosts = (u ? u.split(/[\s,;]+/).filter(Boolean) : KHN_READER_HOSTS_);
  const host = (() => { try { return new URL(String(url)).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; } })();
  if (hosts.some(h => host === h || host.endsWith('.' + h))) return true;
  return String((env && env.KH_NEWS_READER_FALLBACK) || '1') !== '0';
}
async function fetchViaReader(env, url, tmo) {
  const ctl = (typeof AbortController === 'function') ? new AbortController() : null;
  let timer = null;
  try {
    if (ctl) timer = setTimeout(() => { try { ctl.abort(new Error('timeout')); } catch (e) { try { ctl.abort(); } catch (e2) { } } }, tmo);
    const r = await fetch(khNReaderBase_(env) + String(url), Object.assign({ redirect: 'follow', headers: { 'Accept': 'text/plain, text/markdown, */*' } }, ctl ? { signal: ctl.signal } : {}));
    if (!r.ok) return null;
    const txt = String(await r.text()).slice(0, 400000);
    if (txt.length < 300) return null;
    READER_USED_++;
    Logger.log('📖 القارئ الوسيط جاب الصفحة (' + txt.length + ' حرف): ' + String(url).slice(0, 90));
    return { code: 200, html: txt, url: String(url), via: 'reader' };
  } catch (e) { return null; } finally { if (timer) clearTimeout(timer); }
}
async function fetchPage(url, env) {
  if (!/^https?:\/\//i.test(String(url || ''))) return { code: 0, html: '' };
  const ctl = (typeof AbortController === 'function') ? new AbortController() : null;
  const tmo = KHN.PAGE_TIMEOUT_MS || 9000;
  let timer = null;
  let res;
  try {
    if (ctl) timer = setTimeout(() => { try { ctl.abort(new Error('timeout')); } catch (e) { try { ctl.abort(); } catch (e2) { } } }, tmo);
    const r = await fetch(String(url), Object.assign({ redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (Korova News Reader)', Accept: 'text/html,*/*' } }, ctl ? { signal: ctl.signal } : {}));
    const txt = r.ok ? String(await r.text()).slice(0, 400000) : '';
    res = { code: r.status, html: txt, url: String(r.url || url) };
  } catch (e) {
    const secs = tmo % 1000 ? (tmo / 1000).toFixed(1) : String(Math.round(tmo / 1000));
    res = { code: 0, html: '', err: '⏱️ تعدّى الوقت (' + secs + 'ث) — ' + String((e && e.message) || e).slice(0, 80) };
  } finally { if (timer) clearTimeout(timer); }
  /* 🆕 v7.11: القراية المباشرة طاحت/محجوبة ⇒ نجرّبو القارئ الوسيط قبل ما نرفضو الخبر. */
  try {
    if (khNReaderNeeded_(env, url, res.code, String(res.html || '').length)) {
      const alt = await fetchViaReader(env, url, Math.max(8000, Math.min(15000, tmo + 4000)));
      if (alt) return alt;
      Logger.log('ℹ️ القارئ الوسيط ما قدرش على: ' + String(url).slice(0, 90));
    }
  } catch (eR) { }
  return res;
}
function pageTextOf(html) {
  if (!html) return '';
  const cut = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<(header|nav|footer|aside|form)[\s\S]*?<\/\1>/gi, ' ');
  const ps = cut.match(/<p[^>]*>[\s\S]*?<\/p>/gi) || [];
  let text = ps.map(x => khPlain_(x)).join('\n');
  if (text.length < 220) text = khPlain_(cut);
  return String(text).replace(/[ \t\xA0]+/g, ' ').replace(/\n{2,}/g, '\n').trim().slice(0, 7000);
}
function ogImageOf(html, articleUrl) {
  const m = String(html || '').match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
    String(html || '').match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
  if (!m) return '';
  const img = String(m[1]).replace(/&amp;/g, '&').trim();
  if (!/^https:\/\//i.test(img)) return '';
  const a = khNHost_(articleUrl), b = khNHost_(img);
  if (a && b && a !== b && a.indexOf(b) < 0 && b.indexOf(a) < 0) return '';
  if (/logo|placeholder|default|avatar|icon|banner/i.test(img)) return '';
  return img;
}

/* الصورة المختارة في طابور الأخبار قد تكون مستضافة على CDN تابع للمصدر؛
   نقبل HTTPS فقط، ونرفض العناوين المحلية وعناصر الشعار/الـplaceholder. */
function safeQueuedImage_(value) {
  const img = String(value || '').replace(/&amp;/g, '&').trim();
  if (!/^https:\/\//i.test(img)) return '';
  try {
    const u = new URL(img);
    const h = String(u.hostname || '').toLowerCase();
    if (u.protocol !== 'https:' || !h || u.username || u.password) return '';
    if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') ||
        /^(?:127\.|10\.|192\.168\.)/.test(h) || /^172\.(?:1[6-9]|2\d|3[01])\./.test(h) || h === '0.0.0.0') return '';
    if (/logo|placeholder|default|avatar|icon|spacer|blank|no[-_]?image/i.test(u.pathname)) return '';
    return u.href.slice(0, 2000);
  } catch (e) { return ''; }
}
function queuedImage_(rec) {
  const r = rec || {};
  for (const candidate of [r.image, r.image_og, r.image_orig, r.thumbnail, r.picture, r.photo]) {
    const img = safeQueuedImage_(candidate);
    if (img) return img;
  }
  return '';
}

/* ── مصدر فيسبوك: قراية **مباشرة من KV** (`news:<id>`)، وإلا HTTP ──────────
   علاش: الووركر ما يقدرش ينادي ووركر آخر على نفس `*.workers.dev` في نفس الحساب
   بلا ما يتعرّض للحظر/الفشل — والخطأ كان **يبلع** (`httpJson` بلا try) ⇒ `state`
   فاضي و`found:0` و«ما لقيناش خبرًا مؤهلًا». دابا: نفس المعطيات، بلا HTTP. */
async function fbKvRecords(env, want) {
  const ns = kv(env);
  if (!ns || typeof ns.list !== 'function') {
    KV_ERR = 'KOROVA_NEWS ماشي KV namespace (نوعو: ' + kvKind(env) + ') — زيد Binding من Settings → Bindings';
    return null;
  }
  const names = [];
  let cursor = null;
  try {
    for (let i = 0; i < 4; i++) {
      const l = await ns.list(Object.assign({ prefix: 'news:', limit: 1000 }, cursor ? { cursor } : {}));
      const ks = (l && l.keys) || [];
      for (const k of ks) if (k && k.name) names.push(k.name);
      if (l && !l.list_complete && l.cursor) cursor = l.cursor; else break;
    }
  } catch (e) { KV_ERR = 'list news: ' + String((e && e.message) || e).slice(0, 90); return null; }
  if (!names.length) return [];
  const out = [];
  const cap = Math.max(60, Math.min(240, want * 6));
  for (let i = 0; i < names.length && out.length < cap; i += 12) {
    const chunk = names.slice(i, i + 12);
    let got = [];
    try { got = await Promise.all(chunk.map(n => ns.get(n, 'json'))); } catch (e) { got = []; }
    for (let j = 0; j < got.length; j++) {
      const r = got[j];
      if (!r || typeof r !== 'object') continue;
      if (!r.id && chunk[j]) r.id = String(chunk[j]).replace(/^news:/, '');
      out.push(r);
    }
  }
  out.sort((x, y) => (Date.parse(String((y && (y.created_at || y.published_at)) || '')) || 0) -
    (Date.parse(String((x && (x.created_at || x.published_at)) || '')) || 0));
  return out;
}
async function fbPool(env) {
  const st = { read: 0, queued: 0, skipPublished: 0, skipStatus: 0, skipJunk: 0, skipGarbled: 0, skipNoLink: 0, err: '', via: '', kvKeys: -1 };
  const out = [], seenId = {};
  const base = fbBase(env);
  const lim = Math.max(5, Math.min(50, Number(env.KH_NEWS_FB_LIMIT || KHN.FB_LIMIT)));
  let list = null;
  const fromKv = await fbKvRecords(env, lim);
  st.kvKeys = Array.isArray(fromKv) ? fromKv.length : -1;
  if (fromKv && fromKv.length) { list = fromKv; st.via = 'kv'; }
  if (!list) {
    if (!base) { st.err = 'مافماش مصدر: ' + (fromKv ? 'ما فيش `news:` في KV' : 'KV مربوطش') + '، وKH_NEWS_FB_URL مطفّي'; await stateSet(env, K.fbState, st); return out; }
    const r = await httpJson(base + '/?type=news&limit=' + lim, { headers: { Accept: 'application/json' } });
    if (r.code !== 200) { st.err = 'HTTP ' + (r.code || 0) + (r.err ? ' · ' + r.err : ''); await stateSet(env, K.fbState, st); return out; }
    let d = {};
    try { d = JSON.parse(r.text || '{}'); } catch (e) { st.err = 'JSON خايب من ' + base; }
    st.via = 'http';
    list = Array.isArray(d.news) ? d.news : (Array.isArray(d.items) ? d.items : []);
    if (!list.length && d.v && d.ok === true) st.err = 'الرابط يورّي health («v:' + d.v + '») — هادا ووركر الطابور، بدّل الرابط';
    if (!list.length && Array.isArray(d.headlines)) list = d.headlines.map(x => ({ title: x.headline, content: x.description, source_url: x.link, source: x.source || 'RSS', created_at: x.pubDate, id: 'rss:' + (x.link || x.headline) }));
  }
  
  for (const rec0 of list) {
    const rec = rec0 || {};
    const rid = String(rec.id || '').trim();
    const title = khNText_(rec.title || rec.original_title || '').trim();
    const body = khNText_(rec.content || '').trim();
    st.read++;
    if (!rid || !title || seenId[rid]) continue;
    seenId[rid] = 1;
    if (rec.blogger_post_id) { st.skipPublished++; continue; }
    if (String(rec.site_publication_status || '') !== String(KHN.FB_STATUS)) { st.skipStatus++; continue; }
    if (khNIsJunk_(title + ' ' + body)) { st.skipJunk++; continue; }
    if (khNGarbled_(title) > KHN.FB_MAX_GARBLED || khNGarbled_(body) > KHN.MAX_GARBLED_BODY) { st.skipGarbled++; continue; }
    const link = String(rec.source_url || rec.link || '').trim();
    if (!/^https?:\/\//i.test(link)) { st.skipNoLink++; continue; }
    out.push({
      key: 'fb:' + rid, fbId: rid, title: title, desc: body, link: link,
      __img: queuedImage_(rec),
      source: khNText_(rec.source || 'فيسبوك KOROVA').slice(0, 40),
      dateLabel: String(rec.created_at || rec.published_at || '').slice(0, 10),
      ts: (Date.parse(String(rec.created_at || rec.published_at || '')) || 0) || Date.now(),
      noDate: !Date.parse(String(rec.created_at || rec.published_at || '')),
      published: 0, origin: 'fb', fromFb: true, ageIgnored: true
    });
    st.queued++;
  }
  await stateSet(env, K.fbState, st);
  return out;
}

/* ── Google News RSS (نفس أسئلة راي) ──────────────────────────────────────── */
let RAI_RSS_DIAG_ = [];
const RAI_RSS_CACHE_KEY_ = 'korova:rai:rss_pool_auto31';
const RAI_QUEUE_DIAG_KEY_ = 'korova:rai:queue_auto31';
function raiSourceCandidate_(item, env) {
  return khNIsOfficialUrl_(item.link, env) || (khNIsGoogleNewsUrl_(item.link) && khNIsOfficialUrl_(item.sourceUrl || item.publisherUrl, env));
}
/* Direct publisher discovery: no Google dependency, no paywall/challenge bypass. */
const RAI_DIRECT_SOURCES32_ = [
 {id:'athletic',name:'The Athletic',url:'https://www.nytimes.com/athletic/rss/football/',kind:'rss'},
 {id:'transfermarkt',name:'Transfermarkt',url:'https://www.transfermarkt.com/rss/news',kind:'rss'},
 {id:'romano',name:'Fabrizio Romano — قناته العامة',url:'https://t.me/s/FabrizioRomanoTG',kind:'telegram'},
 {id:'romano-articles',name:'Fabrizio Romano — CaughtOffside',url:'https://www.caughtoffside.com/author/fabrizio-romano/feed/',kind:'rss'},
 {id:'bbc',name:'BBC Sport Football',url:'https://feeds.bbci.co.uk/sport/football/rss.xml',kind:'rss'},
 {id:'guardian',name:'The Guardian Football',url:'https://www.theguardian.com/football/rss',kind:'rss'},
 {id:'sky',name:'Sky Sports Football',url:'https://www.skysports.com/rss/11095',kind:'rss'},
 {id:'dzfoot',name:'DZfoot',url:'https://www.dzfoot.com/feed',kind:'rss'},
 {id:'gazette',name:'La Gazette du Fennec',url:'https://lagazettedufennec.com/feed/',kind:'rss'},
 {id:'ennahar',name:'النهار — الرياضة',url:'https://www.ennaharonline.com/sport/feed/',kind:'rss'},
 {id:'lequipe',name:"L’Équipe Football",url:'https://dwh.lequipe.fr/api/edito/rss?path=/Football/',kind:'rss'},
 {id:'briefing',name:'The Daily Briefing',url:'https://thedailybriefing.io/feed',kind:'rss'},
 {id:'romano-gms',name:'Fabrizio Romano — GiveMeSport',url:'https://www.givemesport.com/author/fabrizio-romano/',kind:'author-html'}
];
let RAI_DIRECT_DIAG32_ = [];
async function raiGetPublic32_(url, timeout) {
 const ctl = new AbortController();
 const timer = setTimeout(()=>ctl.abort(),timeout || 6500);
 try {
  const res = await fetch(url,{redirect:'follow',signal:ctl.signal,headers:{Accept:'application/rss+xml,application/atom+xml,text/html;q=0.9,*/*;q=0.5','User-Agent':'KorovaNews/1.0'}});
  const code = res.status;
  // 202 challenge responses are not article bodies and must never reach the writer.
  if (code !== 200) { try { if(res.body) await res.body.cancel(); } catch(e){} return {code,text:'',url:res.url || url}; }
  return {code,text:String(await res.text()).slice(0,450000),url:res.url || url};
 } catch(e) { return {code:0,text:'',url,error:String(e.message || e).slice(0,140)}; }
 finally {clearTimeout(timer);}
}
function raiXml32_(block, tag) {
 const m = new RegExp('<'+tag+'\\b[^>]*>([\\s\\S]*?)<\\/'+tag+'>','i').exec(block);
 return m ? String(m[1]).replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/,'$1').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>') : '';
}
function raiTelegramPosts32_(html) {
 const out=[];
 const blocks=String(html).split(/<div\b[^>]*class=["'][^"']*\btgme_widget_message\s[^"']*["'][^>]*data-post=["']/i).slice(1);
 for(const b of blocks){
  const post=/^(FabrizioRomanoTG\/\d+)["']/i.exec(b);
  const tm=/<time\b[^>]*datetime=["']([^"']+)["']/i.exec(b);
  const txt=/<div\b[^>]*class=["'][^"']*tgme_widget_message_text[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(b);
  if(post && tm && txt)out.push({post:post[1],date:tm[1],text:khPlain_(txt[1])});
 }
 return out;
}
function raiDirectParse32_(source, text, env) {
 const output=[];
 function add(title,link,date,desc,author){
  const ts=Date.parse(String(date || '').replace(/\bBST\b/g,'+0100').replace(/\bCEST\b/g,'+0200').replace(/\bCET\b/g,'+0100')) || 0, now=Date.now();
  title=khPlain_(title).trim();
  if(!ts || ts>now+3600000 || now-ts>Math.max(24,KHN.MAX_AGE_HOURS)*3600000 || title.length<15)return;
  try {link=new URL(link,source.url).href;}catch(e){return;}
  if(!khNIsOfficialUrl_(link,env))return;
  if(source.id==='sky' && !/\/football\//i.test(new URL(link).pathname))return;
  if(/\b(?:formula\s*1|f1|rugby|cricket|NBA|NFL|tennis|basketball)\b|كرة السلة|كرة اليد|الكرة الطائرة|كرة المضرب/i.test(title))return;
  if(source.id==='romano' && author && !/fabrizio\s+romano/i.test(author))return;
  output.push({key:khKey_(title),title,desc:khPlain_(desc || '').slice(0,600),link,source:source.name,sourceUrl:link,published:ts,origin:'direct',directSource:source.id,author:author || ''});
 }
 if(source.kind==='rss') {
  for(const block of text.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || [])
   add(raiXml32_(block,'title'),raiXml32_(block,'link'),raiXml32_(block,'pubDate') || raiXml32_(block,'dc:date'),raiXml32_(block,'description'),raiXml32_(block,'dc:creator'));
 } else if(source.kind==='telegram') {
  for(const post of raiTelegramPosts32_(text)){
   if(/New YouTube Video|Watch Now|subscribe|اشترك/i.test(post.text))continue;
   add(post.text.slice(0,180),'https://t.me/s/'+post.post,post.date,post.text,'Fabrizio Romano');
  }
 } else if(source.kind==='author-html') {
  const blocks=text.split(/<h5\b[^>]*class=["'][^"']*display-card-title[^"']*["'][^>]*>/i).slice(1);
  for(const b of blocks){
   const a=/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i.exec(b);
   const dt=/data-b64-ts=["']([^"']+)["']/i.exec(b);
   let date='';try{date=dt?atob(dt[1]):'';}catch(e){}
   if(a)add(a[2],a[1],date,'','Fabrizio Romano');
  }
 }
 const unique=new Set();return output.filter(x=>{if(unique.has(x.link))return false;unique.add(x.link);return true;}).sort((a,b)=>b.published-a.published).slice(0,20);
}
async function raiDirectPool32_(env) {
 RAI_DIRECT_DIAG32_=[];
 const rotated=RAI_DIRECT_SOURCES32_.slice(3), cur=Math.floor(Date.now()/1800000)%rotated.length;
 const sources=RAI_DIRECT_SOURCES32_.slice(0,3);
 for(let i=0;i<5;i++)sources.push(rotated[(cur+i)%rotated.length]);
 const results=new Array(sources.length);let next=0;
 async function worker(){while(next<sources.length){const index=next++,src=sources[index];
  const res=await raiGetPublic32_(src.url,6500);
  const items=res.code===200?raiDirectParse32_(src,res.text,env):[];
  results[index]=items;
  RAI_DIRECT_DIAG32_.push({id:src.id,source:src.name,code:res.code,items:items.length,error:res.error || '',status:res.code===200?(items.length?'ready':'no-recent-dated-items'):(res.code===202 || res.code===401 || res.code===403?'blocked-or-restricted':'unavailable')});
 }}
 await Promise.all([worker(),worker()]);
 return results.flat();
}
async function raiPublicArticle32_(url, env) {
 // Direct additions must not use the legacy reader to bypass a restricted source.
 const host=khNSourceHost_(url);
 if(host==='t.me') {
  const match=/^\/s\/FabrizioRomanoTG\/(\d+)$/i.exec(new URL(url).pathname);
  if(!match)throw new Error('NO_OFFICIAL_SOURCE|رابط قناة أو منشور غير معتمد.');
  const res=await raiGetPublic32_(url+'?single',9000);
  const post=raiTelegramPosts32_(res.text).find(x=>x.post.toLowerCase()===('FabrizioRomanoTG/'+match[1]).toLowerCase());
  if(!post)throw new Error('NO_SOURCE|تعذر قراءة نص منشور رومانو المحدد.');
  return {code:res.code,html:'<p>'+khEsc_(post.text)+'</p>',url:res.url};
 }
 const direct=['nytimes.com','theathletic.com','transfermarkt.com','transfermarkt.us','transfermarkt.de','transfermarkt.co.uk','givemesport.com','caughtoffside.com','thedailybriefing.io','lequipe.fr'];
 if(!direct.some(d=>host===d || host.endsWith('.'+d)))return fetchPage(url,env);
 const res=await raiGetPublic32_(url,9000);
 if(res.code===200 && /["']isAccessibleForFree["']\s*:\s*(?:false|["']false["'])/i.test(res.text))
  throw new Error('NO_SOURCE|المقال يتطلب اشتراكًا؛ لا نستخدم النص المحمي ولا نعيد بناءه من العنوان.');
 return {code:res.code,html:res.text,url:res.url,err:res.error || ''};
}

async function rssPool(env, queries) {
  const out = [];
  for (const q of queries) {
    const url = 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=ar&gl=DZ&ceid=DZ:ar';
    const r = await httpJson(url,{signal:AbortSignal.timeout(4000)});
    if (r.code !== 200) { RAI_RSS_DIAG_.push({query:q, code:r.code, error:String(r.err || '').slice(0,140), items:0}); if (r.code === 503 || r.code === 429 || r.code === 0) break; continue; }
    const items = String(r.text).match(/<item>[\s\S]*?<\/item>/gi) || [];
    RAI_RSS_DIAG_.push({query:q, code:r.code, items:items.length});
    const tag = (b, n) => {
      const m = new RegExp('<' + n + '[^>]*>([\\s\\S]*?)</' + n + '>', 'i').exec(b);
      if (!m) return '';
      return String(m[1]).replace(/^<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    };
    for (const it of items) {
      const title = khNText_(tag(it, 'title')).trim();
      if (!title) continue;
      const sm = /<source\b([^>]*)>([\s\S]*?)<\/source>/i.exec(it);
      const sourceAttr = sm ? (sm[1].match(/\burl\s*=\s*["']([^"']+)["']/i) || [])[1] || '' : '';
      const sourceUrl = String(sourceAttr || '').replace(/&amp;/g, '&').trim();
      out.push({
        key: khKey_(title), title: title, desc: khPlain_(tag(it, 'description')).slice(0, 600),
        link: tag(it, 'link').trim(), source: khNText_(tag(it, 'source')).slice(0, 40) || 'Google News',
        sourceUrl: sourceUrl, published: Date.parse(tag(it, 'pubDate')) || 0, query: q, origin: 'rss'
      });
    }
  }
  return out;
}
async function queries_(env) {
  const n = Math.max(1, Math.min(2, KHN_QUERIES.length, Number(env.KH_NEWS_QWIN || KHN.QUERY_WINDOW)));
  let cur = Number(await kvGet(env, K.qcur) || 0) % KHN_QUERIES.length;
  const take = [];
  for (let i = 0; i < n; i++) take.push(KHN_QUERIES[(cur + i) % KHN_QUERIES.length]);
  await kvSet(env, K.qcur, String((cur + n) % KHN_QUERIES.length));
  return take;
}

/* ── البول: الأحدث يسوق داخل طابور فيسبوك (KH_NEWS_ORDER=fb) ──────────────── */
function ageLabel(ts) {
  const t = Number(ts || 0);
  if (!t) return 'بلا تاريخ';
  const h = (Date.now() - t) / 3600000;
  if (h < 0) return '⏱ جديد';
  if (h < 1) return '⏱ ' + Math.max(1, Math.round(h * 60)) + 'د';
  if (h < 48) return '⏱ ' + Math.round(h) + 'س';
  return '⏱ ' + Math.round(h / 24) + ' يوم';
}
async function orderMode(env) {
  const w = String((env && env.KH_NEWS_ORDER || '') || KHN.ORDER || 'fb').trim().toLowerCase();
  return (w === 'fb' || w === 'weight') ? w : 'new';
}
async function pool(env, opts) {
  opts = opts || {};
  const mode = sourceMode(env);
  RAI_RSS_DIAG_ = []; RAI_DIRECT_DIAG32_ = [];
  const raw = [], seen = {};
  if (mode.fb) for (const it of await fbPool(env)) { const k = it.key; if (k && !seen[k]) { seen[k] = 1; raw.push(it); } }
  if (mode.news) {
    for (const it of await raiDirectPool32_(env)) { if (it.key && !seen[it.key]) { seen[it.key]=1; raw.push(it); } }
    const qs = await queries_(env);
    // One official-source discovery query; publication still verifies the final page.
    qs.push('(site:fifa.com OR site:uefa.com OR site:cafonline.com OR site:faf.dz) when:3d');
    for (const it of await rssPool(env, qs)) { const k = it.key || khKey_(it.title); if (k && !seen[k]) { seen[k] = 1; it.query = it.query || ''; raw.push(it); } }
  }
  const now = Date.now(), maxAge = Math.max(24, KHN.MAX_AGE_HOURS) * 3600000;
  let cacheAdded = 0;
  if (mode.news) {
    const cached = await jget(env, RAI_RSS_CACHE_KEY_, null);
    if (cached && now - Number(cached.at || 0) < 6 * 3600000) {
      for (const item of (Array.isArray(cached.items) ? cached.items : [])) {
        if (!item || !item.key || seen[item.key] || item.fromFb) continue;
        const ts = Number(item.published || item.ts || 0);
        if (!ts || ts > now + 3600000 || now - ts > maxAge) continue;
        seen[item.key] = 1; raw.push(item); cacheAdded++;
      }
    }
    const items = raw.filter(x => !x.fromFb && Number(x.published || x.ts || 0) > 0)
      .sort((a,b) => Number(raiSourceCandidate_(b,env)) - Number(raiSourceCandidate_(a,env)) || Number(b.published || b.ts) - Number(a.published || a.ts)).slice(0,100);
    const signature = items.map(x => x.key).join('|');
    if (items.length && (!cached || cached.signature !== signature || now - Number(cached.at || 0) > 3 * 3600000))
      await jset(env, RAI_RSS_CACHE_KEY_, {at:now,signature,items});
  }
  const order = await orderMode(env);
  const news = [], results = [];
  for (const item of raw) {
    item.ts = Number(item.ts || item.published || 0) || (item.fromFb ? now : 0);   // بلا تاريخ ⇒ كانه داليًا (طابورك)
    item.ageH = Math.max(0, (now - item.ts) / 3600000);
    // FB and RSS obey the same age boundary; old FB stories cannot block the queue.
    if (item.ts && ((now - item.ts) > maxAge || item.ts > now + 3600000)) continue;
    if (khNIsJunk_(item.title + ' ' + (item.desc || ''))) continue;
    const k = khNClassify_(item.title, item.desc);
    item.newsKind = k.kind; item.newsLabel = k.label; item.weight = k.weight;
    if (k.kind === 'junk') continue;
    if (item.fromFb) item.weight = Math.max(Number(item.weight) || 0, 96);
    if (k.kind === 'result' && item.fromFb && KHN.FB_ALLOW_RESULTS) { item.newsLabel = 'تغطية KOROVA'; news.push(item); continue; }
    if (k.kind === 'result') { results.push(item); continue; }
    news.push(item);
  }
  news.sort((a, b) => {
    if (order === 'fb') { const af = a.fromFb ? 1 : 0, bf = b.fromFb ? 1 : 0; if (bf !== af) return bf - af; }
    else if (order === 'weight') { if (b.weight !== a.weight) return b.weight - a.weight; }
    const at = a.ts || 0, bt = b.ts || 0;
    if (bt !== at) return bt - at;                                    // الأحدث يتعدّل ويتنشر أولاً
    if (b.weight !== a.weight) return b.weight - a.weight;
    return (b.fromFb ? 1 : 0) - (a.fromFb ? 1 : 0);
  });
  if (order !== 'new' && news.length > 1) {
    /* في وضع fb/weight: الأحدث يبقى يسوق داخل كل فريق ⇒ ما نرجعوش نخلّو خبر قديم يفرمل البول */
    const head = order === 'fb' ? news.filter(x => x.fromFb) : news.filter(x => x.weight >= 96);
    if (head.length > 1) {
      head.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      const rest = news.filter(x => head.indexOf(x) < 0);
      news.length = 0; news.push.apply(news, head.concat(rest));
    }
  }
  if (!news.length && results.length) {
    const open = Number(await kvGet(env, K.rday(khToday_()) || '0') || 0) < KHN.RESULT_DAY_MAX;
    if (open && results[0]) { results[0].emergency = true; results[0].newsLabel = 'نتيجة (تغطية اضطرارية)'; news.push(results[0]); }
  }
  await stateSet(env, RAI_QUEUE_DIAG_KEY_, { at:new Date().toISOString(), rss:RAI_RSS_DIAG_, direct:RAI_DIRECT_DIAG32_,
    cachedAdded:cacheAdded, raw:raw.length, eligible:news.length,
    officialCandidates:news.filter(x => raiSourceCandidate_(x,env)).length });
  return news;
}

/* ── دفتر الحقائق (نفس فلتر راي: kind + طول + نسخ + أرقام) ────────────────── */
/* الأرقام الهندية (٠-٩) تتبدّل ASCII قبل المقارنة، بلا ما تتبدّل المادة. */
function khDig_(t) {
  return String(t || '').replace(/[٠-٩]/g, ch => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, ch => String(ch.charCodeAt(0) - 0x06f0));
}
async function ledger(env, item) {
  if (!khNIsOfficialUrl_(item.officialSourceUrl || item.link, env))
    throw new Error('NO_OFFICIAL_SOURCE|لا يوجد رابط مباشر إلى نطاق رسمي مسموح.');
  const officialText = String(item.officialSourceText || item.pageText || '').trim();
  if (officialText.length < 240) throw new Error('NO_SOURCE|نص الصفحة الرسمية قصير أو غير متاح (' + officialText.length + ' حرف).');
  const src = khPlain_((item.officialTitle || item.title || '') + '.\n' + officialText);
  if (src.length < 240) throw new Error('NO_SOURCE|لا توجد مادة كافية من الصفحة الرسمية للتحقق.');
  const prompt =
    'حوّل المادة الإخبارية التالية إلى دفتر حقائق كروي قصير، لا إلى خبر ولا ملخص.\n' +
    'أخرج JSON فقط بهذا الشكل: {"entity":"اسم الكيان المختصر","facts":[{"kind":"official|transfer|status|decision|date|money|fixture","value":"حقيقة قصيرة من 4 إلى 14 كلمة"}]}.\n' +
    'المسموح فقط: إعلان رسمي، قرار إداري/انضباطي، صفقة أو تعاقد أو فسخ، حالة لاعب (إصابة/غياب/جاهزية/استدعاء)، تاريخ، مبلغ، موعد مباراة.\n' +
    'ممنوع: الشائعات، التوقعات، الآراء، وصف النتيجة، وأي جملة منسوخة حرفيًا.\n' +
    'اكتب كل واقعة بصياغتك الخاصة التامة: ممنوع نقل عبارة المصدر حرفيًا (الآلة ترفض أي تطابق 8 كلمات).\n' +
    'إذا ما لقيت والو واقعة مؤكدة، أرجع \"facts\":[].\n\n' +
    'الناشر: ' + (item.source || 'مصدر صحفي') + '\n' +
    'المادة للتحقق فقط (ممنوع نسخها):\n' + src.slice(0, 4000);
  const SYS = 'أنت مدقق حقائق رياضي. ممنوع تكتب مقال ولا تلخّص بأسلوب المصدر. أخرج JSON صالحًا فقط.';
  const bud = Math.max(1600, Number(env.KH_NEWS_MAX_OUTPUT) || KHN.GEMINI_MAX_OUTPUT || 3200);
  let obj = await geminiJson(env, SYS, prompt, bud);
  let retried = 0;
  if (!obj) {   /* رد مقطوع/مختلط (غالبًا الموديل يحكي قبل الـJSON) ⇒ نعاود بحزم أكبر */
    retried = 1;
    obj = await geminiJson(env, SYS + ' لا تكتب أي كلمة قبل { ولا بعد }.', prompt, Math.min(8192, bud * 2));
  }
  if (!obj) {
    const info = llmProvider(env) === 'groq' ? GROQ_INFO : GEM_INFO;
    const used = (info.completionTokens === undefined ? info.tokens : info.completionTokens) || 0;
    throw new Error('رد «' + info.model + '» ما كانش JSON (' + info.len + ' حرف · finish=' +
      (info.finish || '؟') + ' · ' + used + '/' + info.budget + ' توكين) — راجع إعداد الموديل/الميزانية');
  }
  let facts0 = (obj.facts || []);
  const out = [], numSeen = khNumbersIn_(khDig_(src)), seenRun = {};
  const rej = { kind: 0, short: 0, copy: 0, num: 0, dup: 0 };
  /* 🛠️ v7.12: إلا رفضت **كل** الوقائع بسبب الأرقام، ندير نداء واحد زايد
     وكنعطيه لائحة الأرقام المسموحة (المصدر). الكذب ما بقاش ممكن: نفس الفلتر. */
  for (let numPass = 0; numPass < 2; numPass++) {
  for (const f0 of facts0) {
    const f = f0 || {};
    const kind = String(f.kind || '').toLowerCase().trim();
    const value = khNText_(f.value).trim().replace(/["“”]/g, '');
    if (!allowedKindN_(kind)) { rej.kind++; continue; }
    const words = value.split(/\s+/);
    if (value.length < 10 || words.length < 3 || words.length > 18) { rej.short++; continue; }
    if (khNPhraseRun_(src, value) > 7) { rej.copy++; continue; }
    const nums = khNumbersIn_(khDig_(value));
    let bad = false;
    for (const n of Object.keys(nums)) if (!numSeen[n]) { bad = true; break; }
    if (bad) { rej.num++; continue; }
    const rk = khNorm_(value);
    if (seenRun[rk]) { rej.dup++; continue; }
    seenRun[rk] = 1;
    out.push({ kind: kind, value: value });
    if (out.length >= 6) break;
  }
  if (out.length || !rej.num || numPass) break;
  let obj2 = null;
  try {
    const allowedNums = Object.keys(numSeen).slice(0, 40).join('، ');
    obj2 = await geminiJson(env, SYS, prompt +
      '\n\nتنبيه إلزامي: ممنوع أي رقم ما جاش حرفيًا فالمادة أعلاه. الأرقام المسموحة هي فقط: ' +
      (allowedNums || '(ما كاين حتى رقم)') +
      '. إلا ما لقيتش رقم مناسب، اكتب الواقعة بلا أي رقم.', bud);
  } catch (e2) { obj2 = null; }
  if (!obj2 || !Array.isArray(obj2.facts) || !obj2.facts.length) break;
  facts0 = obj2.facts;
  rej.kind = 0; rej.short = 0; rej.copy = 0; rej.num = 0; rej.dup = 0;
  Object.keys(seenRun).forEach(function (k) { delete seenRun[k]; });
  }
  if (!out.length) {
    const t = [];
    if (rej.copy) t.push(rej.copy + ' منسوخة من المصدر');
    if (rej.num) t.push(rej.num + ' فيها رقم ما جاش في المصدر');
    if (rej.kind) t.push(rej.kind + ' من نوع ممنوع (شائعة/رأي/نتيجة)');
    if (rej.short) t.push(rej.short + ' قصيرة بزاف');
    if (rej.dup) t.push(rej.dup + ' مكرّرة');
    throw new Error('الدفتر رفض ' + (facts0.length) + ' واقعة' + (t.length ? ' — ' + t.join(' · ') : ' (الموديل رجع "facts":[]، يعني ما لقاش إعلان/قرار/صفقة في المادة)') +
      (retried ? ' · بعد إعادة' : '') + ' — غادي نختارو خبر ثاني.');
  }
  const entity = khNText_((obj.entity || '')).trim().slice(0, 60) || 'البيت الكروي';
  return { entity: entity, facts: out, src: src };
}
function allowedKindN_(k) {
  return k === 'official' || k === 'transfer' || k === 'status' || k === 'decision' ||
    k === 'date' || k === 'money' || k === 'fixture';
}
/* ── العنوان (نفس مسالك راي) ──────────────────────────────────────────────── */
async function titleFor(env, item, led) {
  const src = khNStripBrand_(item.title).trim();
  if (khNTitleOk_(src) && !khNIsResult_(src) && khNPhraseRun_((item.desc || ''), src) <= 5) return khNFitTitle_(src, env);
  try {
    const raw = await geminiRaw(env,
      'أنت محرر عناوين رياضية في كوروفا. أعد صياغة عنوان عربي فصيح مستقل، بلا رقم نتيجة وبلا لفظ تحليل.',
      'الكيان: ' + led.entity + '\nدفتر الحقائق:\n' + led.facts.map(f => '- ' + f.value).join('\n') +
      '\n\nعنوان المصدر (للتعرّف فقط، ممنوع نسخه): ' + src, 150);
    const t = khNText_(String(raw || '').split(/\n+/)[0]).replace(/^(?:العنوان|عنوان مقترح)\s*[:\uFF1A-]\s*/i, '').replace(/["“”]/g, '').trim();
    if (khNTitleOk_(t) && khNorm_(t) !== khNorm_(src)) return khNFitTitle_(t, env);
  } catch (e) { Logger.log('ℹ️ عنوان الكاتب: ' + String(e.message || e).slice(0, 90)); }
  return khNFitTitle_(khNLocalTitle_(item, led), env);
}

/* ── المتن ────────────────────────────────────────────────────────────────── */
async function writeBody(env, title, led) {
  const factsText = led.facts.map(f => '- (' + f.kind + ') ' + f.value).join('\n');
  const minW = KHN.MIN_WORDS;
  const isGroq = llmProvider(env) === 'groq';
  /* Ask Groq for a 30% cushion above the 300-word floor; keep the hard publish
     guard at minW, then use the final call to append evidence-grounded paragraphs
     only if two full drafts still fall short. */
  /* 🛠️ v7.12: الوسادة كانت غير لـGroq ⇒ nvidia كان يطلب 300 بالضبط
     وكيرجّع 299 («الكاتب رجّع نصًا قصيرًا (299/300 كلمة)») وكل الدورة تطيح. */
  const targetW = Math.max(minW + 40, Math.ceil(minW * (isGroq ? 1.3 : 1.15)));
  const system =
    'أنت محرر رياضي في موقع «كوروفا سبور». تكتب عربيًا فصيحًا أصليًا 100% بأسلوبك.\n' +
    'ممنوع نسخ أي جملة أو تعبير من أي وكالة؛ وممنوع اختراع اسم أو رقم أو تاريخ غير موجود في دفتر الحقائق.\n' +
    'اكتب فقرات نثرية متصلة، بلا قوائم Markdown، بلا روابط، بلا علامات تنسيق زائدة.';
  const user =
    'اكتب خبرًا صحفيًا رياضيًا لا يقل عن ' + targetW + ' كلمة، مبنيًا فقط على دفتر الحقائق التالي، بعنوان: «' + title + '».\n' +
    'اكتب 6 إلى 8 فقرات متمايزة، واستعمل الوقائع المؤكدة لتوضيح ما حدث وما يمكن متابعته، بلا تكرار ولا حشو.\n' +
    'ممنوع تمامًا: خلفية تاريخية، أرقام من غير الدفتر، توقعات جزمية، أو أي معلومة ما هيش فالدفتر.\n\n' +
    'دفتر الحقائق المؤكدة:\n' + factsText + '\n\n' +
    'التنظيم المطلوب:\n' +
    '1) فقرة افتتاحية تشرح ما المؤكد ببساطة.\n' +
    '2) «## ما الذي تغيّر فعليًا» — ثلاث فقرات تفصّل الوقائع المختلفة وأثرها الرياضي، دون إعادة الفكرة نفسها.\n' +
    '3) «## ماذا بعد» — ثلاث فقرات تشرح الخطوات المرتقبة وما يجب متابعته، بلا توقعات جزمية أو حقائق جديدة.\n' +
    '4) فقرة ختامية تحريرية من عندك تدعو القارئ لمتابعة تغطية كوروفا.\n' +
    'شرط إلزامي: ' + targetW + ' كلمة عربية على الأقل، ولا تُدخل أي رقم غير الوارد في الدفتر.';
  let last = 0, previous = '', bestText = '', bestWords = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    /* 🛠️ v7.12: تمريرة التوسيع ولّات لكل المزوّدين (كانت غير لـGroq)،
       وما زالت كترفض الحشو: إلا رجّع INSUFFICIENT_FACTS ما تنشرش. */
    if (attempt === 2) {
      const base = bestText || previous;
      const baseWords = bestText ? bestWords : last;
      const addTarget = Math.max(160, targetW - baseWords + 100);
      const expansionUser =
        'هذه مسودة خبر قصيرة (' + baseWords + ' كلمة)، ودفتر الحقائق المؤكدة هو:\n' + factsText +
        '\n\nالمسودة الحالية، للاطلاع وتجنّب التكرار فقط:\n' + base.slice(0, 7000) +
        '\n\nأضف إلى المقال فقرات جديدة فقط، ولا تعِد كتابة المسودة ولا تكرر أفكارها. اجعل الإضافة نحو ' + addTarget +
        ' كلمة عربية، في فقرات نثرية متمايزة، مرتبطة مباشرة بالوقائع أعلاه، ومن دون أسماء أو أرقام أو تواريخ أو ادعاءات جديدة. ' +
        'إذا لم تسمح الوقائع بإضافة مفيدة بلا حشو أو اختراع، أخرج فقط: INSUFFICIENT_FACTS.';
      const rawExtra = await geminiRaw(env, system, expansionUser,
        Math.max(KHN.GEMINI_MAX_OUTPUT || 3200, addTarget * 6));
      const extra = String(rawExtra || '').replace(/```[^\n]*```/g, ' ').replace(/[*_`]{1,3}/g, '').replace(/^\s*#\s+/gm, '').trim();
      if (/^INSUFFICIENT_FACTS\b/i.test(extra))
        throw new Error('المصدر ما يكفيش لإضافة فقرات موثوقة فوق الحد الأدنى — ما ينشرش حشو.');
      const combined = (base + '\n\n' + extra).trim();
      const combinedWords = khWordCount_('<p>' + combined.replace(/\n+/g, ' ') + '</p>');
      if (combinedWords >= minW) return combined;
      last = combinedWords;
      continue;
    }
    let retry = '';
    if (attempt && isGroq) {
      const draft = bestText || previous;
      const draftWords = bestText ? bestWords : last;
      retry = '\n\nالمسودة السابقة كانت ' + draftWords + ' كلمة فقط، وهي أقصر من المطلوب. أعد كتابة المقال كاملًا بطول ' + targetW +
        ' كلمة على الأقل، ووسّع الوقائع الموجودة دون اختراع أو تكرار. هذه المسودة للمراجعة والتوسيع فقط:\n' + draft.slice(0, 7000);
    } else if (attempt) {
      retry = '\n\nالمحاولة السابقة كانت ' + last + ' كلمة — وسّع الفقرات من الدفتر نفسه.';
    }
    const raw = await geminiRaw(env, system, user + retry,
      Math.max(KHN.GEMINI_MAX_OUTPUT || 3200, targetW * 6));
    const text = String(raw || '').replace(/```[^\n]*```/g, ' ').replace(/[*_`]{1,3}/g, '').replace(/^\s*#\s+/gm, '').trim();
    const words = khWordCount_('<p>' + text.replace(/\n+/g, ' ') + '</p>');
    if (words >= minW) return text;
    if (words > bestWords) { bestWords = words; bestText = text; }
    last = words;
    previous = text;
  }
  throw new Error('الكاتب رجّع نصًا قصيرًا (' + last + '/' + minW + ' كلمة) — ما ينشرش محتوى رقيق.');
}

/* فحص مستقل بعد الكتابة: كل مقطع خبري يجب أن يقابله اقتباس حرفي قصير من الصفحة الرسمية.
   الاقتباس يُطابق برمجيًا بعد التطبيع؛ أي غموض أو مقطع بلا سند يوقف النشر. */
function khNVerifyNorm_(value) { return khNorm_(khDig_(String(value || ''))).replace(/\s+/g, ' ').trim(); }
function khNSplitClaimSegments_(title, body) {
  const out = [String(title || '').trim()].filter(Boolean);
  String(body || '').split(/\n+/).forEach(function (line) {
    line = String(line || '').replace(/^\s*##\s*/, '').trim();
    if (!line) return;
    const parts = line.split(/(?<=[.!؟])\s+/).map(x => x.trim()).filter(Boolean);
    (parts.length ? parts : [line]).forEach(x => { if (x) out.push(x); });
  });
  return out;
}
function khNQuoteInSource_(quote, source) {
  const q = khNVerifyNorm_(quote), s = khNVerifyNorm_(source);
  return q.length >= 18 && s.indexOf(q) >= 0;
}
/* 🧩 v7.8: دفعة تحقق واحدة (مقاطع قليلة، نفس المؤشرات العالمية). */
async function khNVerifyChunk_(env, source, segments, off, count, prefer) {
  const part = segments.slice(off, off + Math.max(1, count));
  const payload = part.map(function (t, i) { return { index: off + i, segment: t }; });
  const prompt =
    'تحقق من كل مقطع (له رقم index) مقابل نص المصدر الرسمي وحده. أخرج JSON فقط: ' +
    '{"items":[{"index":0,"segment":"النص نفسه كما ورد","verdict":"supported|contradicted|not_fact|unverified","source_quote":"مقتطف حرفي من المصدر أو فارغ","correction":"صياغة تصحيحية قصيرة أو فارغة"}]}. ' +
    'أعد **عنصرًا واحدًا بالضبط لكل مقطع** وبنفس index، دون حذف ولا دمج (العدد المطلوب: ' + part.length + '). ' +
    'كل معلومة موضوعية: يجب أن يكون لها مقتطف حرفي دقيق من المصدر. ' +
    'إذا كان المقتطف لا يثبت الادعاء مباشرة فاكتب unverified. إذا تعارض الادعاء مع المصدر فاكتب contradicted واقترح تصحيحًا لا يتجاوز ما يثبته المقتطف. ' +
    'العبارة التحريرية أو الانتقالية بلا أرقام = not_fact. لا تعامل الرأي أو التوقّع كواقعة. لا تستعمل أي معرفة خارج النص.\n' +
    'المقاطع: ' + JSON.stringify(payload) + '\nنص المصدر الرسمي: ' + source.slice(0, 12000);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const got = khNJson_(await geminiRaw(env, 'أنت مدقق مستقل. لا تخمّن ولا تملأ فجوات.', prompt, 2400, prefer));
      if (got && Array.isArray(got.items) && got.items.length === part.length) return got;
      Logger.log('ℹ️ دفعة تحقق (' + off + ') رجعت ' + (got && got.items ? got.items.length : '؟') + '/' + part.length + ' — نعاود.');
    } catch (e) {
      Logger.log('ℹ️ دفعة تحقق (' + off + ') طاحت: ' + String((e && e.message) || e).slice(0, 110));
    }
  }
  return null;
}
async function khNVerifyArticleClaims_(env, art) {
  const source = String(art.srcText || '').trim();
  if (!khNIsOfficialUrl_(art.sourceUrl, env) || source.length < 240)
    return { status: 'unresolved', reason: 'official_source_missing_or_short', items: [] };
  const segments = khNSplitClaimSegments_(art.title, art.body);
  const prompt =
    'تحقق من كل مقطع مرقم في المسودة مقابل نص المصدر الرسمي وحده. أخرج JSON فقط: ' +
    '{"items":[{"index":0,"segment":"النص نفسه كما ورد","verdict":"supported|contradicted|not_fact|unverified","source_quote":"مقتطف حرفي من المصدر أو فارغ","correction":"صياغة تصحيحية قصيرة أو فارغة"}]}. ' +
    'أعد عنصرًا واحدًا لكل رقم دون حذف أو دمج. كل معلومة موضوعية: يجب أن يكون لها مقتطف حرفي دقيق من المصدر. ' +
    'إذا كان المقتطف لا يثبت الادعاء مباشرة فاكتب unverified. إذا تعارض الادعاء مع المصدر فاكتب contradicted واقترح تصحيحًا لا يتجاوز ما يثبته المقتطف. ' +
    'لا تعامل الرأي أو العبارة التحريرية العامة كواقعة. لا تستعمل أي معرفة خارج النص.\n' +
    'المقاطع: ' + JSON.stringify(segments) + '\nنص المصدر الرسمي: ' + source.slice(0, 12000);
  /* 🧩 v7.8: قبل كان نداء وحدة على كل المقاطع ⇒ الرد يتقطّع (حدّ التوكينات) ⇒
     incomplete_claim_map. دابا: دفعات صغار + إعادة محاولة لكل دفعة. */
  const CH = Math.max(2, Math.min(8, Number(env && env.KH_NEWS_VERIFY_CHUNK) || 4));
  const AUDIT_PREF = String((env && env.KH_NEWS_AUDIT_PROVIDER) || '');
  let obj = { items: [] }, chunkFail = [];
  for (let off = 0; off < segments.length; off += CH) {
    const got = await khNVerifyChunk_(env, source, segments, off, CH, AUDIT_PREF);
    if (got) obj.items = obj.items.concat(got.items);
    else chunkFail.push('chunk_failed_' + off);
  }
  const mapped = {}, corrections = [];
  let unresolved = [];                       /* v7.8: نقدر نضيفو فشل الدفعات */
  obj.items.forEach(function (it) {
    const i = Number(it && it.index);
    if (!Number.isInteger(i) || i < 0 || i >= segments.length || mapped[i]) { unresolved.push('bad_index'); return; }
    if (khNVerifyNorm_(it.segment) !== khNVerifyNorm_(segments[i])) { unresolved.push('segment_mismatch_' + i); return; }
    let verdict = String(it.verdict || '').toLowerCase().trim();
    const quote = String(it.source_quote || '').trim();
    const item = { index: i, verdict: verdict, segment: segments[i], sourceQuote: quote.slice(0, 600), correction: String(it.correction || '').trim().slice(0, 500) };
    if (verdict === 'supported') {
      if (!khNQuoteInSource_(quote, source)) unresolved.push('unsupported_quote_' + i);
      const segmentNums = khNumbersIn_(khDig_(segments[i])), sourceNums = khNumbersIn_(khDig_(source));
      const unknownNums = Object.keys(segmentNums).filter(n => !sourceNums[n]);
      if (unknownNums.length) {
        if (khNQuoteInSource_(quote, source)) {
          item.verdict = 'contradicted';
          item.correction = 'احذف الرقم غير الوارد في المصدر الرسمي؛ لا تستبدله برقم من الذاكرة.';
          corrections.push(item);
        } else unresolved.push('unsupported_number_' + i);
      }
    } else if (verdict === 'contradicted') {
      if (!khNQuoteInSource_(quote, source) || !item.correction) unresolved.push('uncorroborated_correction_' + i);
      else {
        const srcNums = khNumbersIn_(khDig_(source)), corrNums = khNumbersIn_(khDig_(item.correction));
        if (Object.keys(corrNums).some(n => !srcNums[n])) unresolved.push('correction_number_without_source_' + i);
        else corrections.push(item);
      }
    } else if (verdict === 'not_fact') {
      if (i === 0 || Object.keys(khNumbersIn_(khDig_(segments[i]))).length) unresolved.push('numeric_or_title_unclassified_' + i);
    } else unresolved.push('unverified_' + i);
    mapped[i] = item;
  });
  for (let i = 0; i < segments.length; i++) if (!mapped[i]) unresolved.push('missing_' + i);
  if (chunkFail.length) unresolved = chunkFail.concat(unresolved);
  if (unresolved.length) return { status: 'unresolved', reason: unresolved.slice(0, 10).join(','), items: Object.keys(mapped).map(k => mapped[k]), corrections: corrections };
  return { status: corrections.length ? 'correction_needed' : 'supported', reason: '', items: Object.keys(mapped).map(k => mapped[k]), corrections: corrections };
}
/* 🧹 v7.8 — تنحية المقاطع غير المسندة بدل رفض المقال كامل.
   العنوان (المقطع 0) غير المسند ⇒ ما ننشروش. سقف التنحية افتراضيًا 60%. */
function khNPruneUnsupported_(env, art, review, officialTitle) {
  const segs = khNSplitClaimSegments_(art.title, art.body);
  const reason = String((review && review.reason) || '');
  const bad = {};
  const rx = /(?:^|[,\s])(?:unverified|missing|segment_mismatch|unsupported_quote|unsupported_number|bad_index|numeric_or_title_unclassified|uncorroborated_correction|correction_number_without_source|chunk_failed)_?(\d+)?/g;
  let m;
  while ((m = rx.exec(',' + reason))) { if (m[1] !== undefined) bad[Number(m[1])] = 1; }
  const badIdx = Object.keys(bad).map(Number);
  if (!badIdx.length) return null;
  /* v7.9: إذا العنوان ما تسندش، نرجعو لعنوان المصدر الرسمي (هو حجة بذاته)؛
     وإلا نرفضو — ما ننشروش عنوان من غير سند. */
  let title = art.title;
  if (bad[0]) {
    const ot = khNText_(String(officialTitle || '')).trim();
    if (ot && khNTitleOk_(ot) && !khNIsResult_(ot)) title = khNFitTitle_(ot, env);
    else return null;
  }
  const total = segs.length;
  const maxDrop = Math.max(0.1, Math.min(0.9, Number((env && env.KH_NEWS_VERIFY_MAX_DROP) || 0.6)));
  if (badIdx.length / Math.max(1, total) > maxDrop) return null;
  const keep = {};
  for (let i = 1; i < total; i++) if (!bad[i]) { const k = khNVerifyNorm_(segs[i]); if (k) keep[k] = (keep[k] || 0) + 1; }
  const lines = [];
  String(art.body || '').split(/\n+/).forEach(function (line) {
    const isH = /^\s*##\s*/.test(line);
    const bodyLine = String(line || '').replace(/^\s*##\s*/, '').trim();
    if (!bodyLine) return;
    const parts = bodyLine.split(/(?<=[.!؟])\s+/).map(function (x) { return x.trim(); }).filter(Boolean);
    const survive = [];
    (parts.length ? parts : [bodyLine]).forEach(function (p) {
      const k = khNVerifyNorm_(p);
      if (k && keep[k] > 0) { keep[k]--; survive.push(p); }
    });
    if (survive.length) lines.push((isH ? '## ' : '') + survive.join(' '));
  });
  if (!lines.length) return null;
  return { title: title, body: lines.join('\n\n'), dropped: badIdx.length, total: total, kept: total - badIdx.length,
    titleFromSource: bad[0] ? 1 : 0 };
}
async function khNCorrectArticleFromSource_(env, art, review) {
  const list = (review && review.corrections || []).map(x => '- المقطع: ' + x.segment + '\n  مقتطف المصدر: ' + x.sourceQuote + '\n  التصحيح المقترح: ' + x.correction).join('\n');
  if (!list) throw new Error('FACTCHECK|لا توجد تصحيحات مثبتة قابلة للتطبيق.');
  const prompt = 'صحح المقال اعتمادًا حصريًا على نص المصدر الرسمي. صحح المقاطع المحددة واحذف كل ادعاء لا يثبته المصدر. لا تضف معلومة أو رقمًا أو توقعًا أو سياقًا من الذاكرة. صحح العنوان أيضًا إذا لم يسنده المصدر. لا تحشو المقال. أخرج JSON فقط بالشكل {"title":"عنوان دقيق","body":"المتن الكامل بفقرات قصيرة وعناوين ## عند الحاجة"}.\n' +
    'العنوان: ' + art.title + '\nالتصحيحات المثبتة: ' + list + '\nالمسودة: ' + String(art.body || '').slice(0, 9000) + '\nالمصدر الرسمي: ' + String(art.srcText || '').slice(0, 12000);
  const raw = await geminiRaw(env, 'أنت محرر تصحيح. المصدر الرسمي وحده حجة؛ لا تكمل من ذاكرتك.', prompt, 3600);
  let obj;
  try { obj = khNJson_(raw); } catch (e) { throw new Error('FACTCHECK|تعذر تحليل مخرجات التصحيح JSON.'); }
  const title = khNText_(String(obj && obj.title || art.title || '')).trim();
  const body = String(obj && obj.body || '').replace(/```[^\\n]*```/g, ' ').replace(/[*_`]{1,3}/g, '').trim();
  if (!khNTitleOk_(title) || khWordCount_('<p>' + body.replace(/\\n+/g, ' ') + '</p>') < KHN.MIN_WORDS)
    throw new Error('FACTCHECK|المصدر لا يكفي لصياغة عنوان ومتن مصححين بلا حشو.');
  return { title: title, body: body };
}

/* 🔧 v7.4 — hotfix: cleanPlainText_ كانت **مستعملة بلا تعريف** في هذا الووركر
   (باگ قديم مخبّي: كان كل مرشح يطيح قبلها عند بوابة المصادر، فما بانش).
   هاذي نسخة مطابقة لدالة Apps Script: تنقّي HTML/روابط/كيانات وتنظّم الأسطر. */
function cleanPlainText_(value) {
  return String(value == null ? '' : value)
    .replace(/<h[1-6][^>]*>\s*آخر الأخبار\s*<\/h[1-6]>[\s\S]*$/i, ' ')
    .replace(/(?:^|\n)\s*(?:#{1,3}\s*)?آخر الأخبار[\s\S]*$/i, ' ')
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/gi, '$1')
    .replace(/https?:\/\/[^\s<>]+/gi, ' ')
    .replace(/\*\*/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\[\d+\]/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ')
    .replace(/\s+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/* ── بناء المقال (نفس حرّاس راي: khNCheck_ منقولة حرفيًا) ──────────────────── */
async function buildArticle(env, item) {
  const candidateUrl = String(item.link || '').trim();
  const publisherUrl = String(item.sourceUrl || item.publisherUrl || '').trim();
  const directOfficial = khNIsOfficialUrl_(candidateUrl, env);
  const trustedGoogleRedirect = khNIsGoogleNewsUrl_(candidateUrl) && khNIsOfficialUrl_(publisherUrl, env);
  if (!directOfficial && !trustedGoogleRedirect)
    throw new Error('NO_OFFICIAL_SOURCE|RSS/Facebook مصدر اكتشاف فقط؛ رابط الناشر ليس نطاقًا رسميًا مسموحًا.');
  const page = await raiPublicArticle32_(candidateUrl, env);
  const finalUrl = String(page.url || candidateUrl).trim();
  if (page.code < 200 || page.code >= 300 || !khNIsOfficialUrl_(finalUrl, env))
    throw new Error('NO_OFFICIAL_SOURCE|التحويل النهائي لم ينتهِ على نطاق رسمي موثوق.');
  const officialText = pageTextOf(page.html);
  if (officialText.length < 240)
    throw new Error('NO_SOURCE|نص الصفحة الرسمية قصير/محجوب (' + officialText.length + ' حرف).');
  item.officialSourceUrl = finalUrl;
  item.officialSourceText = officialText;
  item.officialTitle = cleanPlainText_(item.title || '');
  item.pageText = officialText;
  item.sourceHost = khNSourceHost_(finalUrl);
  item.source = item.sourceHost;
  item.__img = item.__img || ogImageOf(page.html, finalUrl);
  item.sourceFetchedAt = new Date().toISOString();
  const led = await ledger(env, item);
  const title = await titleFor(env, item, led);
  if (!khNTitleOk_(title)) throw new Error('العنوان ما جاش صالحًا (رقم نتيجة/قصير/مخربط) — نتجاهلو الخبر.');
  const body = await writeBody(env, title, led);
  const img = item.__img || '';
  const imageBlock = img ? '<figure class="kh-fig"><img src="' + khAttr_(img) + '" alt="' + khAttr_(title.slice(0, 80)) +
    '" loading="lazy" decoding="async" style="width:100%;height:auto;border-radius:12px;display:block" />' +
    '<figcaption>الصورة المرفقة مع مصدر الخبر.</figcaption></figure>' : '';
  let labels = [KHN.LABEL, KHN.ORIGINAL_LABEL];
  const sec = /المنتخب|الخضر|محاربو|الوطني/.test(item.title + ' ' + (item.desc || '')) ? 'منتخبات'
    : (/(دوري|بطولة|كأس|رابطة|أبطال)/.test(item.title) ? 'بطولات' : (/(نادٍ|نادي|الفريق)/.test(item.title) ? 'أندية' : ''));
  if (sec) labels.push(sec);
  if (labels.length < 5 && led.entity) labels.push(String(led.entity).slice(0, 24));
  if (labels.length < 5) labels.push('كرة القدم');
  labels = labels.filter((x, i) => x && labels.indexOf(x) === i).slice(0, 5);
  /* وصف SEO يتبنى من العنوان والمتن المعاد صياغته، ماشي من نص RSS/Facebook الخام. */
  let desc = khNText_(title + ' — ' + String(body || '').split(/\n+/)[0]).replace(/\s+/g, ' ').trim().slice(0, KHN.SEO_DESC_MAX);
  if (desc.length < 45) desc = (title + ' — كل التفاصيل والمستجدات في تغطية كوروفا.').slice(0, KHN.SEO_DESC_MAX);

  const art = {
    title: title, body: body, desc: desc, entity: led.entity,
    facts: led.facts.map(f => ({
      label: ({ official: 'إعلان', transfer: 'انتقال', status: 'حالة اللاعب', decision: 'قرار', date: 'موعد', money: 'قيمة', fixture: 'موعد مباراة' })[f.kind] || 'واقعة',
      value: f.value
    })),
    kind: item.newsKind, kindLabel: item.newsLabel, image: img, imageBlock: imageBlock,
    labels: labels, keywords: [item.newsLabel, led.entity, 'كوروفا'].filter(Boolean),
    source: item.source || '', sourceUrl: item.officialSourceUrl || '', sourceHost: item.sourceHost || '',
    sourceFetchedAt: item.sourceFetchedAt || '', key: item.key || khKey_(item.title), srcText: led.src
  };
  art.html = khNHtml_(art);
  let chk = khNCheck_(art);
  if (!chk.ok) { const e = new Error('GUARD|' + chk.reason); e.art = art; throw e; }
  /* 🎚️ v7.9 — وضع التحقق: soft (افتراضي) · strict · off.
     الحارس الميكانيكي (مصدر رسمي + أرقام من المصدر + ممنوع النسخ الحرفي) يبقى
     إلزامي فكل الأوضاع؛ اللي كيتغيّر هو هل نرفضو المقال كامل مقابل جملة واحدة
     ما لقاش لها مقتطف حرفي. */
  const VMODE = String((env && env.KH_NEWS_VERIFY_MODE) || 'soft').toLowerCase().trim();
  const OFFICIAL_TITLE = String(item.officialTitle || item.title || '');
  let verification = (VMODE === 'off')
    ? { status: 'supported', reason: 'verify-off', items: [] }
    : await khNVerifyArticleClaims_(env, art);
  for (let pass = 0; pass < 3; pass++) {
    if (verification.status === 'supported') break;
    if (verification.status === 'correction_needed') {
      const corrected = await khNCorrectArticleFromSource_(env, art, verification);
      art.title = corrected.title;
      art.body = corrected.body;
      art.html = khNHtml_(art);
      chk = khNCheck_(art);
      if (!chk.ok) throw new Error('FACTCHECK|فشل حارس الجودة بعد التصحيح: ' + chk.reason);
      verification = await khNVerifyArticleClaims_(env, art);
      continue;
    }
    const pruned = khNPruneUnsupported_(env, art, verification, OFFICIAL_TITLE);
    if (!pruned) break;
    art.title = pruned.title;
    art.body = pruned.body;
    art.html = khNHtml_(art);
    art.pruned = { dropped: pruned.dropped, total: pruned.total, kept: pruned.kept, titleFromSource: pruned.titleFromSource, at: new Date().toISOString() };
    Logger.log('🧹 v7.9: نُحّيت ' + pruned.dropped + '/' + pruned.total + ' جملة غير مسندة' + (pruned.titleFromSource ? ' + العنوان رجع لعنوان المصدر' : '') + '.');
    if (VMODE === 'strict') {                     /* السلوك الصارم: لا يُنشر إلا المسند كامل */
      verification = await khNVerifyArticleClaims_(env, art);
      continue;
    }
    /* soft/off: نعاودو التحقق مرة وحدة (باش نعرفو واش ولّى مسند كامل)، وإذا باقي
       شي حاجة ⇒ ننشرو إذا الحارس الميكانيكي عدّا. */
    chk = khNCheckPruned_(env, art);
    if (!chk.ok) break;                           /* ما عدّاش الحارس ⇒ رفض */
    verification = (VMODE === 'off') ? { status: 'supported', reason: 'verify-off', items: [] }
                                     : await khNVerifyArticleClaims_(env, art);
    if (verification.status !== 'supported') {
      art.softPublish = { mode: VMODE, unresolved: String(verification.reason || verification.status).slice(0, 220), at: new Date().toISOString() };
      Logger.log('⚠️ v7.9 soft: نُشر بـ' + art.pruned.kept + '/' + art.pruned.total + ' مقطعًا مسندًا؛ غير مسند: ' + String(verification.reason || '').slice(0, 120));
    }
    break;
  }
  if (!art.softPublish && verification.status !== 'supported')
    throw new Error('FACTCHECK|المقال غير محسوم/لا يملك أدلة كافية: ' +
      (art.pruned ? '[بعد تنحية ' + art.pruned.dropped + '/' + art.pruned.total + ' جملة غير مسندة] ' : '') +
      String(verification.reason || verification.status).slice(0, 180));
  art.verification = verification;
  art.check = chk;
  return art;
}

/* ── النشر ────────────────────────────────────────────────────────────────── */
async function publish(env, art, opt) {
  const draft = !!(opt && opt.draft) || !KH.PUBLISH_LIVE || String(env.KH_NEWS_DRAFT) === '1';
  const res = await blogger(env, '/posts?isDraft=' + (draft ? 'true' : 'false'), 'POST', {
    kind: 'blogger#post', title: art.title, content: art.html, labels: art.labels, searchDescription: art.desc
  });
  if (!res.url) throw new Error('Blogger ما رجعّش رابط المنشور.');
  return { ok: true, via: draft ? 'blogger-draft' : 'blogger', url: res.url, id: res.id, title: art.title };
}

/* ═══════════════════════════════════════════════════════════════════════════
   🩺 v7 — ANTI-STALL (الإصلاح النهائي للحبس)
   ---------------------------------------------------------------------------
   المشكل القديم: أي رفض «لين» (NO_SOURCE / NO_OFFICIAL_SOURCE / «الدفتر رفض
   0 واقعة» / عنوان مكرر) كان يكتب المفتاح في `korova:rai:seen` **للأبد**.
   والـ`seen` هي المصدر الوحيد لاستثناء قصص طابور فيسبوك (key = 'fb:<id>')
   ⇒ المرشح المحجوز للموقع يُحرق بلا نشر، وما يرجعش أبدًا. مع الوقت البول
   كاملًا يولّي «منشور من قبل» وتوقف الأخبار نهائيًا (وهذا واش صرا 14→15 أكتوبر).
   الحل:
     1) كل مفتاح في seen عندو وقت. المنشور فعليًا = دائم (at=0).
        الرفض اللين = ينتهي بعد KH_NEWS_SEEN_RETRY_H (12 سوايع افتراضيًا).
     2) مراقبة ذاتية داخل الدورة: إذا البول كامل «مرئي» وما كانش نشر جديد
        من KH_NEWS_STALL_H (6 سوايع)، نحرّرو تلقائيًا ونعاودو النشر في نفس الدورة.
     3) `?type=unstick` (بمفتاح x-kh-news-op-key) = فك حبس فوري + دورة فورية.
   ═══════════════════════════════════════════════════════════════════════════ */
const SEEN_AT_KEY = 'korova:rai:seen_at';
const SEEN_MIGRATED_KEY = 'korova:rai:seen_migrated_v7';
async function seenAtMap(env) { const m = await jget(env, SEEN_AT_KEY, {}); return (m && typeof m === 'object' && !Array.isArray(m)) ? m : {}; }
function seenRetryHours(env) {
  const v = (env && env.KH_NEWS_SEEN_RETRY_H);
  const n = (v === undefined || v === null || v === '') ? 12 : Number(v);
  return (isFinite(n) && n >= 0) ? n : 12;
}
function stallHours(env) {
  const v = (env && env.KH_NEWS_STALL_H);
  const n = (v === undefined || v === null || v === '') ? 6 : Number(v);
  return (isFinite(n) && n >= 0) ? n : 6;
}
/* القائمة الفعّالة: تُصفّى من الرفض اللين المنتهي. الشكل يبقى مصفوفة نصوص
   (توافق كامل مع كل القارئين القدامى). */
async function seenList(env) {
  const a = await jget(env, K.seen, []);
  if (!Array.isArray(a)) return [];
  const hrs = seenRetryHours(env);
  if (!hrs) return a;                       /* 0 = بلا صلاحية (سلوك قديم/تشخيص) */
  const at = await seenAtMap(env), now = Date.now(), out = [];
  for (const k of a) {
    const t = Number(at[k] || 0);
    if (t && (now - t) > hrs * 3600000) continue;   /* رفض لين منتهي ⇒ المرشح يرجع */
    out.push(k);
  }
  return out;
}
/* 🧾 v7.7 — دمج كتابات «شوهد».
   قبل: كل markSeen = **مفتاحين** (seen + seenAt) × كل عنصر (مرفوض/محجوز/منشور)
   ⇒ 20+ كتابة فالدورة. وحدّ الحساب المجاني 1000 كتابة/اليوم ⇒ كنّا نوصلو للحدّ
   وتطيح الكتابة («KV put() limit exceeded») ⇒ ما يتسجّلش شوهد.
   دابا: تجميع فالذاكرة + كتابة وحدة فـنهاية الدورة؛ والنشر الحقيقي يكتب فورًا. */
let SEEN_MEM_ = null, SEEN_AT_MEM_ = null, SEEN_DIRTY_ = false, SEEN_FLUSHES_ = 0;
function seenCacheReset_() { SEEN_MEM_ = null; SEEN_AT_MEM_ = null; SEEN_DIRTY_ = false; }
async function seenFlush(env) {
  if (!SEEN_DIRTY_ || !SEEN_MEM_) return 0;
  SEEN_DIRTY_ = false;
  await jset(env, K.seen, SEEN_MEM_);
  await jset(env, SEEN_AT_KEY, SEEN_AT_MEM_ || {});
  SEEN_FLUSHES_++;
  return 1;
}
/* permanent=true (النشر الحقيقي) ⇒ المفتاح يبقى للأبد؛ وإلا ينتهي بعد 12 ساعة. */
async function markSeen(env, key, url, tkey, permanent) {
  if (!SEEN_MEM_) SEEN_MEM_ = await seenList(env);
  if (!SEEN_AT_MEM_) SEEN_AT_MEM_ = await seenAtMap(env);
  let a = SEEN_MEM_;
  const at = SEEN_AT_MEM_, now = Date.now();
  if (key && a.indexOf(key) < 0) a.push(key);
  if (tkey && a.indexOf('t:' + tkey) < 0) a.push('t:' + tkey);
  if (key) at[key] = permanent ? 0 : now;
  if (tkey) at['t:' + tkey] = permanent ? 0 : now;
  if (a.length > KHN.SEEN_MAX) {
    const keep = a.slice(-KHN.SEEN_MAX), set = {};
    keep.forEach(k => { set[k] = 1; });
    a = keep;
    Object.keys(at).forEach(k => { if (!set[k]) delete at[k]; });
  }
  SEEN_MEM_ = a; SEEN_AT_MEM_ = at; SEEN_DIRTY_ = true;
  if (permanent) await seenFlush(env);   /* ✅ نشر حقيقي = كتابة فورية (ضد التكرار) */
}

/* مفاتيح القصص المحجوزة للموقع (`site_publication_status === FB_STATUS`) */
async function khNPendingSiteMap_(env) {
  const out = {};
  try {
    const recs = await fbKvRecords(env, 200) || [];
    for (const r of recs) {
      if (!r || !r.id) continue;
      if (String(r.site_publication_status || '') === String(KHN.FB_STATUS)) out['fb:' + String(r.id)] = r;
    }
  } catch (e) { Logger.log('ℹ️ pending map: ' + String((e && e.message) || e).slice(0, 90)); }
  return out;
}
/* هل هذا المفتاح «منشور فعليًا»؟ نتحقق من عناوين المدونة + سجل KV. */
function khNKeyPublished_(k, live, pendingMap) {
  const bare = String(k).replace(/^t:/, '');
  if (live && live[bare]) return true;
  const rec = pendingMap ? pendingMap[String(k)] : null;
  if (!rec) return false;
  if (rec.blogger_post_id || rec.blogger_url) return true;
  return String(rec.site_publication_status || '') === 'published_blogger';
}
/* 🚑 كنه الحبس: نشيلوا من seen كل مفتاح ماشي منشور فعليًا، ونخلّيو المنشور
   دائم. هذا لي يخلّي مرشحي أكتوبر (32 محجوزين) يرجعو للدورة الجاية. */
async function khNReleaseSoftSeen_(env) {
  try { await seenFlush(env); } catch (e) {}   /* v7.7: نكتبو المعلّق قبل ما نعيد كتابة القائمة */
  const arr = await jget(env, K.seen, []);
  if (!Array.isArray(arr) || !arr.length) return 0;
  const at = await seenAtMap(env);
  const live = await bloggerPublishedKeys(env);
  const pendingMap = await khNPendingSiteMap_(env);
  const keep = [];
  let released = 0;
  for (const k of arr) {
    if (khNKeyPublished_(k, live, pendingMap)) { at[k] = 0; keep.push(k); continue; }
    released++;
  }
  await jset(env, K.seen, keep);
  await jset(env, SEEN_AT_KEY, at);
  seenCacheReset_();   /* v7.7: القائمة تبدّلت من برّا الذاكرة */
  if (released) Logger.log('🚑 v7: حرّرنا ' + released + ' مفتاحًا مرفوضًا سابقًا (من ' + arr.length + ') — ترجع مرشحة.');
  return released;
}
/* ترحيل مرة وحدة عند أول تشغيل بعد التحديث: المفاتيح القديمة (بلا وقت) تتقيّد
   بوقت الآن، حتى ما تبقاش محبوسة للأبد. */
async function khNSeenMigrate_(env) {
  if (String(await kvGet(env, SEEN_MIGRATED_KEY) || '') === '1') return false;
  const arr = await jget(env, K.seen, []);
  if (Array.isArray(arr) && arr.length) {
    const at = await seenAtMap(env);
    let stamped = 0;
    for (const k of arr) if (!Number(at[k] || 0)) { at[k] = Date.now(); stamped++; }
    await jset(env, SEEN_AT_KEY, at);
    Logger.log('🧭 v7 ترحيل: قيّدنا ' + stamped + ' مفتاحًا قديمًا بوقت (ينتهي بعد ' + seenRetryHours(env) + ' ساعة إذا ماشي منشور).');
  }
  await kvSet(env, SEEN_MIGRATED_KEY, '1');
  return true;
}
/* فك حبس فوري: نحرّر، نصفّرو راحة الكاتب، ونشغّلو دورة كاملة دابا. */
async function khNUnstick_(env) {
  const before = (await jget(env, K.seen, []) || []).length;
  const released = await khNReleaseSoftSeen_(env);
  await kvDel(env, K.fail);
  await kvDel(env, K.lock);
  let tick = null;
  try { tick = await runTick(env, {}, { force: true, manual: true }); }
  catch (e) { tick = { error: String((e && e.message) || e).slice(0, 300) }; }
  return {
    ok: true, seenBefore: before, released: released, seenAfter: (await jget(env, K.seen, []) || []).length,
    tick: tick ? { found: tick.found, attempted: tick.attempted, published: tick.published,
      skipped: tick.skipped, rejected: tick.rejected, lastReason: tick.lastReason,
      selfHeal: tick.selfHeal || null, attempts: (tick.attempts || []).slice(0, 10) } : null
  };
}
/* ── الدورة ───────────────────────────────────────────────────────────────── */
async function dailyCap(env) {
  const v = Number(env.KH_NEWS_MAX_DAY || 0);
  return Math.max(1, Math.min(30, v > 0 ? v : KHN.MAX_PER_DAY));
}
/* 🛠️ v7.13: تشغيل دورة **بلا انتظار** — كنرجّعو الرد فورًا وكنشغّلو التنفيذ
   عبر نداء داخلي (self-fetch) + ctx.waitUntil، باش المتصفّح ما يبقاش كيدور.
   التنفيذ الفعلي كيدخل بـ`&exec=1` (نفس المفتاح) ⇒ ما كاين حتى مسار مكشوف. */
async function khNKickAsync_(env, ctx, request, url, opt) {
  if (TICK_ACTIVE) return { ok: false, error: 'كاينة دورة خدّامة دابا — عاود من بعد شوية.' };
  let target = '';
  try {
    const u = new URL(request.url);
    u.searchParams.set('exec', '1');
    if (opt && opt.draft) u.searchParams.set('type', 'draft'); else u.searchParams.set('type', 'run');
    u.searchParams.set('_t', String(Date.now()));
    target = u.toString();
  } catch (e) { return { ok: false, error: 'URL غير صالح' }; }
  const key = String(url.searchParams.get('key') || request.headers.get('x-kh-news-op-key') || '');
  const p = fetch(target, { headers: { 'x-kh-news-op-key': key }, cf: { cacheTtl: 0 } })
    .then(r => r.text()).catch(() => '');
  try { if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(p); } catch (e) {}
  return { ok: true, started: true, target: 'exec=1' };
}
/* Mobile desk bridge: news drafts only. Does not publish to Blogger. */
const MOBILE_INDEX33_='korova:mobile:index:v1';
const MOBILE_PUBLISHED33_='korova:mobile:published_titles:v1';
async function mobileQueue33_(env,item,art){
 if(kvKind(env)!=='namespace')throw new Error('KV binding required for durable drafts.');
 const sourceKey=item.key || khKey_(item.title);
 const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sourceKey+'|'+(art.sourceUrl || item.link))))).map(x=>x.toString(16).padStart(2,'0')).join('');
 const idx=await jget(env,MOBILE_INDEX33_,{});
 if(idx[sourceKey])return {id:idx[sourceKey].id,existing:true};
 if(Object.keys(idx).length>=500)throw new Error('طابور الهاتف ممتلئ؛ أرشف السجلات قبل إضافة مسودات.');
 const draft={id,title:art.title,html:art.html,sourceUrl:art.sourceUrl || item.officialSourceUrl || item.link,sourceText:item.officialSourceText || art.srcText || '',sourceKey,sourceDate:new Date(item.ts || Date.now()).toISOString(),createdAt:new Date().toISOString(),requiresVerification:true,status:'pending',labels:art.labels || ['أخبار'],writerChecks:'advisory-only'};
 const ns=kv(env);
 // Direct writes must succeed; do not claim a durable queue based on MEM fallback.
 await ns.put('korova:mobile:draft:'+id,JSON.stringify(draft));
 idx[sourceKey]={id,status:'pending',title:art.title,at:draft.createdAt};
 await ns.put(MOBILE_INDEX33_,JSON.stringify(idx));
 return {id,existing:false};
}
async function mobileList33_(env){
 const idx=await jget(env,MOBILE_INDEX33_,{}),drafts=[];
 const list=Object.values(idx).filter(x=>x.status==='pending').sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,30);
 for(const row of list){const doc=await jget(env,'korova:mobile:draft:'+row.id,null);if(doc)drafts.push(doc);}
 return {ok:true,version:'mobile-bridge-auto33',drafts,remaining:Object.values(idx).filter(x=>x.status==='pending').length};
}
async function mobileAck33_(env,body){
 const id=String(body.id || ''),post=String(body.url || '');
 if(!/^[a-f0-9]{64}$/.test(id))throw Error('معرّف مسودة غير صالح.');
 const u=new URL(post);if(u.protocol!=='https:'||u.hostname!=='korovasa.blogspot.com'||!u.pathname.endsWith('.html'))throw Error('رابط نشر Blogger غير صالح.');
 const doc=await jget(env,'korova:mobile:draft:'+id,null);if(!doc)throw Error('المسودة غير موجودة.');
 if(doc.status==='published')return {ok:true,alreadyAcknowledged:true};
 doc.status='published';doc.url=post;doc.publishedAt=new Date().toISOString();
 const idx=await jget(env,MOBILE_INDEX33_,{});if(idx[doc.sourceKey])idx[doc.sourceKey].status='published';
 const titles=await jget(env,MOBILE_PUBLISHED33_,{});titles[khKey_(doc.title)]=1;
 await kv(env).put('korova:mobile:draft:'+id,JSON.stringify(doc));
 await kv(env).put(MOBILE_INDEX33_,JSON.stringify(idx));await kv(env).put(MOBILE_PUBLISHED33_,JSON.stringify(titles));
 await markSeen(env,doc.sourceKey,post,khKey_(doc.title),true);await seenFlush(env);
 return {ok:true};
}



/* 🛡️ v7.19: حماية حقوق الصور — أي صورة من خارج القائمة البيضاء تُستبدل بصورة السلّم النظيف */
async function khSanitizePostImages_(env, doc, html) {
  let out = String(html == null ? '' : html);
  const OK = /(korova-news\.onrender\.com|upload\.wikimedia\.org|thumb\.wikimedia\.org|wikimedia\.org|images\.fotmob\.com)/i;
  const tags = out.match(/<img[^>]+>/gi) || [];
  const bad = tags.filter(t => { const m = t.match(/src="([^"]+)"/i); return m && !OK.test(m[1]); });
  const coverSrc = 'https://korova-news.onrender.com/?type=cover&t=' + encodeURIComponent(String((doc && doc.title) || '').slice(0, 90)) + '&label=' + encodeURIComponent(String(((doc && doc.labels) && doc.labels[0]) || 'أخبار'));
  if (bad.length) {
    const realImg = await khPostImage_(env, doc);
    const safe = realImg || coverSrc;
    let first = true;
    for (const b of bad) {
      const rep = first ? '<img alt="صورة الخبر" src="' + safe + '" width="1200" height="630" loading="lazy" />' : '';
      out = out.split(b).join(rep);
      first = false;
    }
    return out;
  }
  if (!/<img[\s>]/i.test(out)) {
    const realImg = await khPostImage_(env, doc);
    out = '<p class="kh-cover"><img alt="صورة الخبر" src="' + (realImg || coverSrc) + '" width="1200" height="630" loading="lazy" /></p>' + out;
  }
  return out;
}

/* 🖼️ v7.18: سلّم الصور الحقيقية — Pexels (مفتاح اختياري) ← Wikimedia Commons PD/CC0 فقط ← غلاف كوروفا */
async function khPostImage_(env, doc) {
  const title = String((doc && doc.title) || '').slice(0, 70);
  const pk = String((env && env.PEXELS_API_KEY) || '').trim();
  if (pk) {
    try {
      const r = await fetch('https://api.pexels.com/v1/search?per_page=3&orientation=landscape&query=' + encodeURIComponent(title), { headers: { Authorization: pk } });
      if (r.ok) {
        const j = await r.json();
        const p = j && j.photos && j.photos[0];
        if (p && p.src && (p.src.large || p.src.landscape)) return String(p.src.large || p.src.landscape);
      }
    } catch (e) {}
  }
  const qs = [title, 'football stadium match', 'football players action'].filter(x => String(x || '').trim().length > 2);
  for (const q of qs) {
    try {
      const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch=' + encodeURIComponent('filetype:bitmap ' + q) + '&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=1200';
      const r = await fetch(u, { headers: { 'User-Agent': 'KorovaNews/1.0' } });
      if (!r.ok) continue;
      const j = await r.json();
      const pages = j && j.query && j.query.pages;
      if (!pages) continue;
      for (const k of Object.keys(pages)) {
        const ii = pages[k].imageinfo && pages[k].imageinfo[0];
        if (!ii) continue;
        const lic = String((((ii.extmetadata || {}).LicenseShortName) || {}).value || '');
        if (/public domain|cc0/i.test(lic)) return String(ii.thumburl || ii.url);
      }
    } catch (e) {}
  }
  return null;
}

async function khAutopub_(env, n, dry) {
  const list = await mobileList33_(env);
  const out = [];
  /* v7.23: النشر التلقائي للأخبار الجديدة فقط. لا نسمح لمسودة قديمة محبوسة
     أن تُنشر لاحقًا بدل آخر خبر. 120 دقيقة تغطي دورة كل ساعة بهامش أمان. */
  const maxAgeMin = Math.max(60, Math.min(360, Number(env.KH_NEWS_AUTOPUB_MAX_AGE_MIN || 120) || 120));
  const freshDrafts = (list.drafts || []).filter(doc => {
    const at = Date.parse(String((doc && (doc.createdAt || doc.sourceDate)) || ''));
    return at && Date.now() - at <= maxAgeMin * 60000;
  });
  for (const doc of freshDrafts.slice(0, Math.max(1, n))) {
    const words = Math.round(String(doc.html || '').replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length);
    if (dry) { out.push({ id: doc.id, title: doc.title, words, dry: true }); continue; }
    if (!doc.html || words < 250) { out.push({ id: doc.id, title: doc.title, ok: false, error: 'مقالة قصيرة/فارغة (' + words + ' كلمة)' }); continue; }
    try {
      let html = String(doc.html || '').replace(/<section class="kh-source">[\s\S]*?<\/section>/g, '');
      html = await khSanitizePostImages_(env, doc, html);
      html += '<section class="kh-source"><h2>تحرير كوروفا الأصلي</h2><p>مادة من إنتاج تحرير كوروفا؛ بُنيت وقائعها وصيغت أصلًا، وجرت مطابقتها مقابل مصادر رسمية قبل النشر.</p></section>';
      const art = { title: doc.title, html: html, labels: doc.labels || ['أخبار'], desc: String(doc.desc || doc.title).slice(0, 150) };
      const r = await publish(env, art, {});
      await mobileAck33_(env, { id: doc.id, url: r.url });
      const dk = K.day(khToday_());
      const t = Number(await kvGet(env, dk) || 0) + 1;
      await kvSet(env, dk, String(t));
      out.push({ id: doc.id, title: doc.title, ok: true, url: r.url, via: r.via });
    } catch (e) { out.push({ id: doc.id, title: doc.title, ok: false, error: String((e && e.message) || e).slice(0, 160) }); }
  }
  return { ok: true, remaining: list.remaining, results: out };
}

async function khAutopubAuto_(env) {
  const enabled = Number(env.KH_NEWS_AUTOPUB || 0);
  if (!Number.isFinite(enabled) || enabled < 1) return null;
  /* KH_NEWS_AUTOPUB=1 تعني خبرًا واحدًا مع كل Cron (هنا: كل ساعة)، لا خبرًا
     واحدًا في اليوم. الحد اليومي العام للمدونة يبقى محترمًا عبر KH_NEWS_MAX_DAY. */
  const used = Number(await kvGet(env, K.day(khToday_())) || 0);
  const max = await dailyCap(env);
  if (used >= max) return { skipped: 'news-day-cap', used, max };
  const r = await khAutopub_(env, 1, false);
  return { mode: 'latest-per-cron', used, max, remaining: r.remaining, results: r.results };
}

async function runTick(env, ctx, opt) {
  opt = opt || {};
  GEM_CYCLE = 0; GEM_DAY = -1; GEM_DIRTY = false;
  GROQ_CYCLE = 0; GROQ_DAY = -1; GROQ_DAY_KEY = ''; GROQ_DIRTY = false;
  NVIDIA_CYCLE = 0; NVIDIA_DAY = -1; NVIDIA_DAY_KEY = ''; NVIDIA_DIRTY = false;
  const cycle = { startedAt: new Date().toISOString(), source: sourceMode(env).name, provider: llmProvider(env), found: 0, attempted: 0, published: 0, rejected: 0, skipped: 0, attempts: [], lastReason: '' };
  if (String(await kvGet(env, K.paused) || '') === '1' && !opt.force) { cycle.lastReason = 'موقوف (korova:rai:paused)'; return note(env, cycle); }
  if (!llmHasKey(env)) { const p = llmProvider(env); cycle.lastReason = p === 'groq' ? 'GROQ_API_KEY ناقص' : (p === 'nvidia' ? 'NVIDIA_API_KEY ناقص' : 'GEMINI_API_KEY ناقص'); return note(env, cycle); }
  if (!opt.draft) {
    const today = Number(await kvGet(env, K.day(khToday_())) || 0);
    if (today >= await dailyCap(env)) { cycle.lastReason = 'سقف أخبار اليوم (' + (await dailyCap(env)) + ') وصل.'; return note(env, cycle); }
  }
  if (!opt.draft && !opt.force && !opt.manual) {
    const fi = await failInfo(env);
    if (fi.legacy) {
      await jset(env, K.fail, { why: fi.why.slice(0, 360), at: new Date().toISOString(), kind: 'writer' });
      fi.rest = Math.max(1, Math.round(cooldownMs(env) / 60000));
    }
    if (fi.rest > 0) {
      cycle.lastReason = 'الكاتب في راحة ' + fi.rest + ' د (حصّة/كتابة طايحة) — «' + fi.why.slice(0, 96) + '»';
      cycle.cooldown = fi.rest;
      cycle.skipped = 0;
      return note(env, cycle, true);
    }
  }
  const mobileIndex = await jget(env,MOBILE_INDEX33_,{});
  const list = (await pool(env)).filter(x=>!mobileIndex[x.key || khKey_(x.title)]);
  cycle.found = list.length;
  if (!list.length) { cycle.lastReason = 'ما لقيناش خبرًا مؤهلًا (فيسبوك: ' + ((await jget(env, K.fbState, {})).queued || 0) + ' في الانتظار)'; return note(env, cycle); }
  try { await khNSeenMigrate_(env); } catch (eMig) { Logger.log('ℹ️ ترحيل seen: ' + String(eMig).slice(0, 90)); }
  const live = await bloggerPublishedKeys(env);
  let freshCandidates = [];
  let seen = await seenList(env);
  for (const item of list) {
    const key = item.key || khKey_(item.title);
    if (!key) continue;
    if (seen.indexOf(key) >= 0 || live[key] || live[khKey_(item.title)]) { cycle.skipped++; continue; }
    freshCandidates.push(item);
  }
  /* 🚑 v7 — شفاء ذاتي: البول كامل «مرئي» وما كانش نشر من N سوايع؟
     نحرّرو المفاتيح المرفوضة لينًا ونعاودو الجمع في نفس الدورة. هكذا ما
     تحتاجش أي تدخّل يدوي باش يخدم النشر من جديد. */
  if (list.length && !opt.draft) {
    const pick = await jget(env, K.pick, null);
    const lastAt = Date.parse(String((pick && pick.at) || '')) || 0;
    const hours = stallHours(env);
    /* v7.5: قبل، الشفاء كان يخدم غير كي البول يبان فارغ. وإذا كانو 8 مرشحين
       «حرّار» يطيحو كل دورة في الكاتب، الشفاء ما كانش يخدم أبدًا ⇒ المدفونين
       يبقاو مدفونين. دابا: أي دورة بلا نشر + عمر آخر نشر ≥ الحد ⇒ نحرّرو.
       (مرة كل ساعة بالكثير، باش ما يوليش دوران فارغ على KV). */
    const lastRel = Number(await kvGet(env, 'korova:rai:last_soft_release') || 0);
    if (hours > 0 && (!lastAt || (Date.now() - lastAt) > hours * 3600000) && (!lastRel || (Date.now() - lastRel) > 3600000)) {
      const released = await khNReleaseSoftSeen_(env);
      await kvSet(env, 'korova:rai:last_soft_release', String(Date.now()));
      if (released > 0) {
        cycle.skipped = 0;
        cycle.selfHeal = { released: released, stallHours: hours, lastPublishAt: lastAt ? new Date(lastAt).toISOString() : null, at: new Date().toISOString() };
        seen = await seenList(env);
        freshCandidates = []; // Rebuild, never append duplicate candidates after self-heal.
        for (const item of list) {
          const key = item.key || khKey_(item.title);
          if (!key) continue;
          if (seen.indexOf(key) >= 0 || live[key] || live[khKey_(item.title)]) { cycle.skipped++; continue; }
          freshCandidates.push(item);
        }
        Logger.log('🚑 v7 شفاء ذاتي: ' + released + ' مرشحًا رجعو للبول بعد ' + hours + ' سوايع بلا نشر.');
      }
    }
  }
  const uniqueCandidates = new Set();
  freshCandidates = freshCandidates.filter(item => {
    const key = item.key || khKey_(item.title);
    if (!key || uniqueCandidates.has(key)) return false;
    uniqueCandidates.add(key);
    if (!raiSourceCandidate_(item,env)) { cycle.sourceFiltered = Number(cycle.sourceFiltered || 0) + 1; return false; }
    return true;
  });
  cycle.officialFresh = freshCandidates.length;
  const requestedAttempts = Number(env.KH_NEWS_ATTEMPTS || KHN.MAX_ATTEMPTS);
  const attemptLimit = Number.isFinite(requestedAttempts) ? Math.max(4, Math.min(8, requestedAttempts)) : 4;
  for (const item of freshCandidates.slice(0, attemptLimit)) {
    const key = item.key || khKey_(item.title);
    if (!key) continue;
    cycle.attempted++;
    try {
      const art = await buildArticle(Object.assign({},env,{KH_NEWS_VERIFY_MODE:'off'}), item); // Final independent verification belongs to the desk.
      const tkey = khKey_(art.title);
      if (tkey && (seen.indexOf('t:' + tkey) >= 0 || live[tkey])) {
        await markSeen(env, key, '', '');
        cycle.skipped++;
        cycle.attempts.push({ t: String(item.title).slice(0, 60), status: 'dup-title' });
        continue;
      }
      if (opt.draft) {   /* معاينة مقال كامل بلا نشر — ما تحسبش على حسابها منشور */
        cycle.drafted = (cycle.drafted || 0) + 1;
        cycle.attempts.push({ t: art.title.slice(0, 60), status: 'draft', words: art.check.words });
        cycle.preview = {
          title: art.title, labels: art.labels, words: art.check.words, source: art.source,
          sourceUrl: art.sourceUrl, sourceHost: art.sourceHost, verification: art.verification,
          heads: (art.html.match(/<h2\b/g) || []).length, paras: (art.html.match(/<p\b/g) || []).length,
          hasLinks: /<a\s/i.test(art.html), marker: /KOROVA_NEWS_ORIGINAL_V1/.test(art.html), html: art.html
        };
        break;
      }
      const queued = await mobileQueue33_(env,item,art);
      cycle.queued = (cycle.queued || 0) + 1;
      cycle.lastReason = 'حُفظت مسودة للمكتب؛ لم تُنشر ولم تُعتمد نهائيًا.';
      cycle.attempts.push({t:art.title.slice(0,80),status:'queued-for-desk',id:queued.id});
      Logger.log('📥 مسودة تنتظر التحقق في التطبيق: '+art.title);
      break;

    } catch (err) {
      const msg = String((err && err.message) || err || '');
      if (/^(?:NO_SOURCE|NO_OFFICIAL_SOURCE)\|/.test(msg)) {
        const why = msg.slice(msg.indexOf('|') + 1);
        try { await khNRecordRejectedCandidate_(env, item, msg.indexOf('NO_OFFICIAL_SOURCE|') === 0 ? 'rejected_no_official_source' : 'rejected_source_unavailable', why); } catch (recordErr) { Logger.log('⚠️ تعذر تسجيل رفض المصدر: ' + String(recordErr).slice(0, 100)); }
        await markSeen(env, key, '', '');
        cycle.skipped++; cycle.rejected++;
        cycle.attempts.push({ t: String(item.title).slice(0, 60), status: msg.indexOf('NO_OFFICIAL_SOURCE|') === 0 ? 'untrusted-source' : 'no-source', why: why.slice(0, 240) });
        Logger.log('⛔️ حيّدنا «' + String(item.title).slice(0, 46) + '» — ' + why.slice(0, 130));
        continue;
      }
      if (/الدفتر رفض 0 واقعة/.test(msg)) {
        await markSeen(env, key, '', '');
        cycle.skipped++; cycle.rejected++;
        cycle.attempts.push({ t: String(item.title).slice(0, 60), status: 'no-facts', why: msg.slice(0, 300) });
        Logger.log('⏭️ حيّدنا مؤقتًا «' + String(item.title).slice(0, 46) + '» لغياب واقعة موثقة');
        continue;
      }
      /* 💰 v7.5: «الميزانية خلصت» ماشي عطل الكاتب — كان يحرق الدورة كلها
         (راحة 30 د) ويحبس النشر. دابا: نوقف برك ونسجّلو. */
      if (/ميزانية الكاتب خلصت|سقف النداءات|cycle cap/i.test(msg)) {
        cycle.budget = true;
        cycle.attempts.push({ t: String(item.title).slice(0, 60), status: 'budget', why: msg.slice(0, 160) });
        Logger.log('💰 ميزانية الكاتب خلصت فهاد الدورة — نكملو في الدورة الجاية بلا راحة.');
        break;
      }
      cycle.rejected++;
      cycle.attempts.push({ t: String(item.title).slice(0, 60), status: msg.indexOf('GUARD|') === 0 ? 'rejected' : 'error', why: (msg.indexOf('GUARD|') === 0 ? msg.slice(6) : msg).slice(0, 300) });
      Logger.log('🛡️ ' + String(item.title).slice(0, 46) + ': ' + msg.slice(0, 180));
      if (/Gemini|Groq|NVIDIA|HTTP 429|quota/i.test(msg)) { cycle.lastReason = 'الكاتب غير متاح: ' + msg.slice(0, 220); break; }
    }
  }
  if (!cycle.published && cycle.budget && !cycle.lastReason) {
    cycle.lastReason = 'ميزانية الكاتب خلصت فهاد الدورة (ماشي عطل) — نكملو في الدورة الجاية.';
  }
  if (!cycle.published && !cycle.lastReason) {
    const why0 = ((cycle.attempts || []).filter(a => a && a.why)[0] || {}).why || '';
    if (cycle.rejected) cycle.lastReason = 'الحرّاس رفضو ' + cycle.rejected + '/' + (cycle.attempted || cycle.rejected) +
      (why0 ? ': ' + why0.slice(0, 118) : ' (شوف attempts)');
    else if (cycle.sourceFiltered) cycle.lastReason = 'لا يوجد مرشح جديد برابط مصدر رسمي مسموح؛ استُبعد ' + cycle.sourceFiltered + ' عنصرًا قبل استهلاك الذكاء الاصطناعي.';
    else if (cycle.skipped) cycle.lastReason = 'كل المرشحين منشورين من قبل.';
    else cycle.lastReason = 'ما لقيناش مرشحًا مؤهلًا في البول';
  }
  return note(env, cycle);
}
async function note(env, cycle, keepFail) {
  cycle.at = new Date().toISOString();
  await gemFlush(env);
  await groqFlush(env);
  await nvidiaFlush(env);
  try { await seenFlush(env); } catch (eS) { Logger.log('⚠️ تعذر حفظ قائمة شوهد: ' + String(eS).slice(0, 120)); }
  await stateSet(env, K.cycle, cycle);
  if (Number(cycle.published || 0) > 0 || Number(cycle.queued || 0) > 0) await kvDel(env, K.fail);
  /* v7.5: ميزانية الدورة ماشي عطل ⇒ ما نكتبوش راحة الكاتب (كانت تحبس الدورات اللي بعدها) */
  else if (cycle.budget && !keepFail) { try { await kvDel(env, K.fail); } catch (eB) {} }
  else if (cycle.lastReason && !keepFail && !quiet(env)) {
    const why = String(cycle.lastReason);
    await jset(env, K.fail, { why: why.slice(0, 360), at: cycle.at,
      kind: /Gemini|Groq|NVIDIA|429|quota|الحصّة|الكاتب غير متاح|JSON/i.test(why) ? 'writer' : 'other' });
  }
  return cycle;
}
/* إلا طاح الكاتب (429/حصّة)، الكرون كل 30 د كان يرمي ~30 نداء كل مرة بلا فايدة.
   دابا: راحة `KH_NEWS_COOLDOWN_MIN` (افتراضي 30، و0 = مطفّية) تخصّ الكاتب الحالي بعد فشل الحصّة. */
function cooldownMs(env) {
  const v = (env && env.KH_NEWS_COOLDOWN_MIN === undefined || env.KH_NEWS_COOLDOWN_MIN === null) ? 30 : env.KH_NEWS_COOLDOWN_MIN;
  return Math.max(0, Number(v) || 0) * 60000;
}
async function failInfo(env) {
  const raw = await kvGet(env, K.fail) || '';
  if (!raw) return { why: '', at: '', kind: '', rest: 0 };
  let o = null;
  try { o = JSON.parse(raw); } catch (e) { o = null; }
  let legacy = false;
  if (!o || typeof o !== 'object') {
    o = { why: String(raw).slice(0, 360), at: '', kind: /Gemini|Groq|NVIDIA|429|الحصّة|JSON/i.test(String(raw)) ? 'writer' : 'other' };
    legacy = o.kind === 'writer';   /* سجلّ قديم (بلا وقت) من build فات ⇒ نطبعو مرة وحدة */
  }
  const cd = cooldownMs(env);
  let rest = 0;
  if (cd && o.kind === 'writer' && o.at) { const left = cd - (Date.now() - (Date.parse(o.at) || 0)); if (left > 0) rest = Math.ceil(left / 60000); }
  return { why: String(o.why || ''), at: String(o.at || ''), kind: String(o.kind || 'other'), rest: rest, legacy: legacy };
}

/* ── أوامر الفحص ──────────────────────────────────────────────────────────── */
async function probe(env) {
  const mode = sourceMode(env);
  const out = { ok: true, source: mode.name, provider: llmProvider(env), fb: { url: fbBase(env) },
    gemini: !!env.GEMINI_API_KEY, groq: !!env.GROQ_API_KEY, nvidia: !!env.NVIDIA_API_KEY,
    kvWrite: await kvWriteTest(env),
    gemKeys: gemKeys(env).map(gemFp_), gemResting: Object.keys(await gemRestMap(env)).length, blogger: false, classifier: false, pool: 0, writer: 'لا', notes: [] };
  out.classifier = khNIsResult_('تعادل مثير 0-0 بين شبيبة الساورة وأولمبيك أقبو في الدوري الجزائري') === true &&
    khNIsResult_('الفاف تعلن قائمة المستدعين لمعسكر المنتخب') === false &&
    khNGarbled_('بن ستيتي تENDORHis شكلة الأساسية') === 1;
  if (!out.classifier) { out.ok = false; out.notes.push('المصنّف خدامش — تأكد أن الملف كامل اتلصق'); }
  if (out.kvWrite && out.kvWrite.ok === false) {
    out.ok = false;
    out.notes.push('KV الكتابة طايحة: ' + out.kvWrite.err + ' ⇒ الحالة ما تثبّش (الطلاشة/العَدّ/الراحة) — شوف Cloudflare → KV → Metrics والسقف اليومي');
  }
  if (kvKind(env) !== 'namespace') { out.ok = false; out.notes.push('KOROVA_NEWS: «' + kvKind(env) + '» — خاصو **KV namespace binding** (Settings → Bindings)، ماشي متغيّر نصّي'); }
  if (KV_ERR) out.notes.push('KV: ' + KV_ERR);
  if (!llmHasKey(env)) { const p = llmProvider(env); out.ok = false; out.notes.push(p === 'groq' ? 'GROQ_API_KEY ناقص' : (p === 'nvidia' ? 'NVIDIA_API_KEY ناقص' : 'GEMINI_API_KEY ناقص')); }
  if (mode.fb) {
    const list = await fbPool(env);
    const st = await jget(env, K.fbState, {});
    out.fb.read = st.read || 0; out.fb.queued = list.length; out.fb.err = st.err || '';
    out.fb.via = st.via || '-'; out.fb.kvKeys = (st.kvKeys === undefined ? -1 : st.kvKeys);
    let pageOk = 0;
    for (const it of list.slice(0, 3)) {
      const len = (pageTextOf((await fetchPage(it.link, env)).html) || '').length;
      if (len >= KHN.FB_MIN_PAGE) pageOk++;
      out.notes.push(it.title.slice(0, 40) + ' — سند ' + len + ' حرف');
    }
    out.fb.pageOk = pageOk + '/' + Math.min(3, list.length);
    if (st.err) { out.ok = false; out.notes.push('فيسبوك: ' + st.err); }
  }
  try {
    const b = await blogger(env, '', 'GET');
    out.blogger = { ok: true, name: b.name || '', url: b.url || '' };
  } catch (e) { out.blogger = { ok: false, error: String(e.message || e).slice(0, 160) }; }
  if (!out.blogger || out.blogger.ok !== true) {
    out.ok = false;
    out.notes.push('Blogger OAuth/API: ' + String((out.blogger && out.blogger.error) || 'غير متاح').slice(0, 140));
  }
  try { out.writer = (await geminiRaw(Object.assign({}, env, { KH_NEWS_FORCE_KEY: '1' }), 'أجب بكلمة واحدة فقط.', 'قل: جاهز', 32)).indexOf('جاهز') >= 0 ? 'نعم' : 'رد غريب'; }
  catch (e) { out.writer = 'خطأ: ' + String(e.message || e).slice(0, 240); }
  /* probe يدير نداء كاتب حقيقي؛ نحفظ عدّاد Groq حتى ما يعاودش isolate جديد نفس الحصة. */
  await groqFlush(env);
  await nvidiaFlush(env);
  try { out.pool = (await pool(env)).length; } catch (e) { out.notes.push('البول: ' + String(e.message || e).slice(0, 120)); }
  if (out.writer !== 'نعم') { out.ok = false; out.notes.push('الكاتب: ' + String(out.writer).slice(0, 180)); }
  return out;
}
let LAST_PICK_CACHE_ = null;
async function doctor(env) {
  try { LAST_PICK_CACHE_ = await jget(env, K.pick, null); } catch (ePk) { LAST_PICK_CACHE_ = null; }
  const st = await jget(env, K.fbState, {});
  const grest = await gemRestMap(env), gkeysArr = gemKeys(env), nowx = Date.now();
  return {
    queueBuild:'rai-auto33-draft-bridge', queueDiscovery:await jget(env, RAI_QUEUE_DIAG_KEY_, null),
    paused: String(await kvGet(env, K.paused) || '') === '1', source: sourceMode(env).name,
    provider: llmProvider(env), gemini: !!env.GEMINI_API_KEY, groqKey: !!env.GROQ_API_KEY,
    oauth: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REFRESH_TOKEN),
    blog: String(env.KH_NEWS_BLOG_ID || KH.BLOG_ID),
    kv: kvKind(env) === 'namespace', kvType: kvKind(env), kvErr: KV_ERR, kv_backend: env.VALKEY_URL ? 'valkey' : 'cf-kv',
    kvWrites: { ok: KV_WRITES, failed: KV_WFAIL, quiet: quiet(env) },
    today: Number(await kvGet(env, K.day(khToday_()) || '0') || 0), cap: await dailyCap(env),
    seen: (await seenList(env)).length, lastCycle: await jget(env, K.cycle, null),
    seenRaw: (await jget(env, K.seen, []) || []).length, seenRetryHours: seenRetryHours(env), stallHours: stallHours(env),
    sitePending: Object.keys(await khNPendingSiteMap_(env)).length,
    lastPublishAgeMin: (function(){ const p = LAST_PICK_CACHE_; const t = Date.parse(String((p && p.at) || '')) || 0; return t ? Math.round((Date.now() - t) / 60000) : -1; })(),
    lastPick: await kvGet(env, K.pick) || '',
    lastFail: (await failInfo(env)).why.slice(0, 220), writerRest: (await failInfo(env)).rest,
    gem: { used: await gemDayUsed(env), day: gemCaps(env).day, cycle: GEM_CYCLE, cap: gemCaps(env).cycle,
      keys: gkeysArr.map(gemFp_), resting: Object.keys(grest).filter(i => Number(grest[i]) > nowx).map(i => gemFp_(gkeysArr[i] || '')) },
    groq: { used: await groqDayUsed(env), day: groqCaps(env).day, cycle: GROQ_CYCLE, cap: groqCaps(env).cycle, model: GROQ_INFO.model || KHN.GROQ_MODEL,
      last: { finish: GROQ_INFO.finish, promptTokens: GROQ_INFO.promptTokens, completionTokens: GROQ_INFO.completionTokens, len: GROQ_INFO.len } },
    nvidia: { used: await nvidiaDayUsed(env), day: nvidiaCaps(env).day, cycle: NVIDIA_CYCLE, cap: nvidiaCaps(env).cycle, model: NVIDIA_INFO.model || NEMOTRON_MODEL_,
      last: { finish: NVIDIA_INFO.finish, promptTokens: NVIDIA_INFO.promptTokens, completionTokens: NVIDIA_INFO.completionTokens, len: NVIDIA_INFO.len } },
    /* 🧭 v7.6: ترتيب الكتّاب + شكون كتب آخر مرة + أخطاء كل كاتب */
    writerChain: { order: await khNChain_(env), primary: String((env && env.KH_NEWS_NVIDIA_PRIMARY) || '1') !== '0' ? 'nvidia' : llmProvider(env),
      ok: KHN_WRITER.ok, lastFallbackAt: KHN_WRITER.lastFallbackAt, lastErrors: KHN_WRITER.errs },
    fb: { url: fbBase(env), via: st.via || '-', kvKeys: (st.kvKeys === undefined ? -1 : st.kvKeys), read: st.read || 0, queued: st.queued || 0, skipPublished: st.skipPublished || 0, skipStatus: st.skipStatus || 0, skipJunk: st.skipJunk || 0, skipGarbled: st.skipGarbled || 0, err: st.err || '' }
  };
}
async function preview(env, all) {
  const list = await pool(env);
  const seen = await seenList(env);
  return {
    count: list.length, source: sourceMode(env).name, order: await orderMode(env),
    pick: list[0] ? { title: list[0].title, age: ageLabel(list[0].ts), ageH: Math.round(list[0].ageH || 0), via: list[0].fromFb ? 'فيسبوك' : 'RSS' } : null,
    top: (all ? list : list.slice(0, 10)).map(x => x.newsLabel + ' — ' + x.title + (x.fromFb ? ' [فيسبوك]' : '') +
      ' ' + ageLabel(x.ts) + (seen.indexOf(x.key) >= 0 ? ' (منشور قبل)' : ''))
  };
}

/* ── الأمان: الأوامر الكاتبة تحتاج مفتاح ──────────────────────────────────── */
function authorized(env, url, request) {
  const need = String(env[KHN.OP_KEY] || env.KH_NEWS_OP_KEY || '');
  if (!need) return false;
  const headerKey = request && request.headers && request.headers.get ? String(request.headers.get('x-kh-news-op-key') || '') : '';
  const supplied = headerKey || String(url.searchParams.get('key') || '');
  return supplied === need;
}

/* ═══════════════════════════════════════════════════════════════════════
   🔑 خزنة مفتاح NVIDIA — الزيادة تاع تجديد المفتاح (13 أكتوبر 2026)
   -----------------------------------------------------------------------
   علاش؟ المفتاح تاع build.nvidia.com يخلص كل 6 شهور. بهاد الخزنة تقدر
   تبدّلو من التليفون برابط واحد — بلا Redeploy وبلا ما تدخل للكود:

     GET /?type=nvidia_key&key=<NVIDIA_VAULT_TOKEN>   (ولا KH_NEWS_OP_KEY)
          → يرجّع المفتاح الحالي (Apps Script يجيبو وحدو كل يوم)
     GET /?type=nvidia_key_set&token=<KH_NEWS_OP_KEY>&key=nvapi-…&expires=2027-06-01
          → يجرّب المفتاح الجديد، يخزّنو، ويدفعو للسكريبت فورًا (إذا ضبطت APPS_SCRIPT_RELAY_URL)
     GET /?type=nvidia_key_push&token=<KH_NEWS_OP_KEY>
          → يدفع المفتاح المخزّن للسكريبت بلا انتظار

   🔐 التوكن: تقدر تستعمل KH_NEWS_OP_KEY القديم، ولا **الأفضل** تزيد سرّ جديد
      باسم NVIDIA_VAULT_TOKEN بقيمة تختارها أنت → الخزنة تاخذو هو، وKH_NEWS_OP_KEY
      يبقى للـCron تاعك بلا تغيير.
      التوكن يجي في: ?token= ولا ?key= ولا header x-kh-news-op-key.
   ═══════════════════════════════════════════════════════════════════════ */
const NV_KV_KEY = 'korova:nvidia:key';
const NV_KV_EXP = 'korova:nvidia:key:expires';
const NV_KV_AT  = 'korova:nvidia:key:updated';
const NV_MODEL_TEST_ = 'nvidia/nemotron-3-super-120b-a12b';

function nvMask_(k) {
  const s = String(k || '');
  if (s.length <= 12) return '••••' + s.slice(-3);
  return s.slice(0, 7) + '••••••' + s.slice(-4);
}

/* المفتاح الخدّام: الخزنة (KV) أولًا، وإلا السرّ القديم NVIDIA_API_KEY */
async function nvidiaKeyOf_(env) {
  const stored = await kvGet(env, NV_KV_KEY);
  return String(stored || (env && env.NVIDIA_API_KEY) || '').trim();
}

async function korovaNvidiaVault_(request, env, url) {
  const type = String(url.searchParams.get('type') || '').toLowerCase();
  if (type !== 'nvidia_key' && type !== 'nvidia_key_set' && type !== 'nvidia_key_push' && type !== 'nvidia_key_ui') return null;

  /* 🔐 التوكن: NVIDIA_VAULT_TOKEN (جديد ومستقل) أولًا، وإلا KH_NEWS_OP_KEY القديم.
     هكذا تقدر تزيد توكن جديد بلا ما تلمس KH_NEWS_OP_KEY (باش ما تخربش الـCron تاعك). */
  const opKey = String(env.NVIDIA_VAULT_TOKEN || env.KH_NEWS_OP_KEY || '');
  /* في nvidia_key_set كلمة key هي المفتاح الجديد → لهذا نقبل token ولا header */
  const token = String(
    url.searchParams.get('token') ||
    (type === 'nvidia_key_set' ? '' : url.searchParams.get('key')) ||
    (request.headers && request.headers.get ? request.headers.get('x-kh-news-op-key') : '') || ''
  );
  if (!opKey || token !== opKey)
    return json({ ok: false, error: 'bad token', hint: 'التوكن = KH_NEWS_OP_KEY (via ?token= / ?key= / x-kh-news-op-key)' }, 403);

  /* 1) قراءة المفتاح الحالي (هذا اللي يقراه Apps Script) */
  if (type === 'nvidia_key') {
    const key = await nvidiaKeyOf_(env);
    if (!key) return json({ ok: false, error: 'ماكاش مفتاح مخزّن ولا NVIDIA_API_KEY' }, 404);
    return json({
      ok: true,
      key: key,
      expires: String((await kvGet(env, NV_KV_EXP)) || ''),
      updatedAt: String((await kvGet(env, NV_KV_AT)) || ''),
      source: (await kvGet(env, NV_KV_KEY)) ? 'kv' : 'env'
    });
  }

  /* 📱 صفحة التليفون: تحفظها في المفضلة → تلصق المفتاح → Save */
  if (type === 'nvidia_key_ui') {
    const cur = await nvidiaKeyOf_(env);
    const exp = String((await kvGet(env, NV_KV_EXP)) || '');
    const at = String((await kvGet(env, NV_KV_AT)) || '');
    const html = nvUiPage_(token, cur, exp, at, '');
    return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  }

  /* 2) تخزين مفتاح جديد (هذا اللي تعيّط عليه من التليفون) */
  if (type === 'nvidia_key_set') {
    let key = String(url.searchParams.get('key') || '').trim();
    let expires = String(url.searchParams.get('expires') || url.searchParams.get('expiry') || '').trim();
    if (!key && request.method === 'POST') {
      try {
        const body = await request.json();
        key = String((body && (body.key || body.NVIDIA_API_KEY)) || '').trim();
        expires = String((body && (body.expires || body.expiry)) || expires).trim();
      } catch (e) {}
    }
    const m = key.match(/nvapi-[A-Za-z0-9_\-]{16,}/);
    if (!m) return json({ ok: false, error: 'مفتاح nvapi-… غير صالح' }, 400);
    key = m[0];

    /* تجربة حقيقية قبل التخزين */
    let test = { ok: false, error: 'ماشي مجرّب' };
    try {
      const r = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({
          model: NV_MODEL_TEST_,
          messages: [{ role: 'user', content: 'اكتب: جاهز' }],
          max_tokens: 16, stream: false,
          chat_template_kwargs: { enable_thinking: false }
        })
      });
      const txt = await r.text();
      test = r.status === 200 ? { ok: true } : { ok: false, error: 'HTTP ' + r.status + ': ' + txt.replace(/\s+/g, ' ').slice(0, 160) };
    } catch (e) {
      test = { ok: false, error: 'شبكة: ' + String((e && e.message) || e).slice(0, 160) };
    }
    if (!test.ok) return json({ ok: false, error: 'المفتاح ما خدمش عند التجربة', detail: test.error }, 400);

    await kvSet(env, NV_KV_KEY, key);
    if (expires) await kvSet(env, NV_KV_EXP, expires);
    await kvSet(env, NV_KV_AT, new Date().toISOString());

    const pushed = await nvPushToScript_(env, key, expires);
    return json({ ok: true, mask: nvMask_(key), expires: expires || 'غير محدّد', pushedToScript: pushed });
  }

  /* 3) دفع المفتاح المخزّن للسكريبت فورًا */
  if (type === 'nvidia_key_push') {
    const key = await nvidiaKeyOf_(env);
    if (!key) return json({ ok: false, error: 'ماكاش مفتاح مخزّن' }, 404);
    const expires = String((await kvGet(env, NV_KV_EXP)) || '');
    const res = await nvPushToScript_(env, key, expires);
    return json({ ok: !!res, pushedToScript: res, mask: nvMask_(key) });
  }
  return null;
}

/* يدفع المفتاح لـApps Script: {token:'KOROVA_RELAY_SECRET', action:'nvidia_key_sync', key, expires} */
async function nvPushToScript_(env, key, expires) {
  const target = String(env.APPS_SCRIPT_RELAY_URL || '');
  const secret = String(env.KOROVA_RELAY_SECRET || '');
  if (!target || !secret) return null;   /* ماشي مضبوط = الحارس اليومي في Apps Script يجيبو بوحدو */
  try {
    const r = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: secret, action: 'nvidia_key_sync', key: key, expires: expires || '' })
    });
    const t = await r.text();
    if (r.status !== 200) return { ok: false, error: 'HTTP ' + r.status + ': ' + t.slice(0, 160) };
    try { return JSON.parse(t); } catch (e) { return { ok: true, raw: t.slice(0, 160) }; }
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e).slice(0, 160) };
  }
}
/* ═══ نهاية خزنة مفتاح NVIDIA ═══ */

/* ═══════════════════════════════════════════════════════════════════════
   📱 صفحة تليفون لتجديد المفتاح (nvidia_key_ui) — تحفظها في المفضلة مرة وحدة
   -----------------------------------------------------------------------
   تفتحها من التليفون → تلصق المفتاح الجديد → Save → خلاص.
   الصفحة تحميها بالتوكن (نفس NVIDIA_VAULT_TOKEN).
   ═══════════════════════════════════════════════════════════════════════ */
function nvTokenFromUrl_(url) {
  return String(url.searchParams.get('token') || url.searchParams.get('key') || '');
}
function nvUiPage_(token, current, expires, updatedAt, msg) {
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const masked = current ? String(current).slice(0, 7) + '••••••' + String(current).slice(-4) : 'ماكاش';
  return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>⚡ كوروفا — مفتاح NVIDIA</title>' +
    '<style>' +
    'body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:18px}' +
    '.card{max-width:520px;margin:0 auto;background:#1e293b;border:1px solid #334155;border-radius:16px;padding:18px}' +
    'h1{font-size:19px;margin:0 0 4px} p{color:#94a3b8;font-size:13px;line-height:1.7;margin:6px 0}' +
    '.cur{background:#0f172a;border:1px dashed #475569;border-radius:10px;padding:10px;font-size:13px;margin:10px 0}' +
    'label{display:block;font-size:13px;margin:14px 0 6px;color:#cbd5e1}' +
    'input{width:100%;box-sizing:border-box;background:#0f172a;border:1px solid #475569;border-radius:10px;color:#e2e8f0;padding:12px;font-size:14px;direction:ltr}' +
    'button{width:100%;margin-top:16px;background:#16a34a;border:0;border-radius:10px;color:#fff;font-size:16px;padding:14px;font-weight:700}' +
    'button.alt{background:#334155;margin-top:8px;font-size:14px;font-weight:500}' +
    'button:disabled{opacity:.6}' +
    '.out{margin-top:14px;font-size:14px;white-space:pre-wrap;line-height:1.8}' +
    '.ok{color:#4ade80}.bad{color:#f87171}.note{color:#94a3b8;font-size:12px;margin-top:14px;border-top:1px solid #334155;padding-top:10px}' +
    'a{color:#60a5fa}' +
    '</style></head><body><div class="card">' +
    '<h1>⚡ مفتاح NVIDIA — كوروفا</h1>' +
    '<p>الصق المفتاح الجديد واضغط حفظ. ما تحتاجش لا كود لا Cloudflare.</p>' +
    '<div class="cur"><b>المفتاح الحالي:</b> ' + esc(masked) +
    '<br><b>ينتهي:</b> ' + esc(expires || 'غير محدّد') +
    (updatedAt ? ('<br><b>آخر تحديث:</b> ' + esc(String(updatedAt).slice(0, 10))) : '') + '</div>' +
    '<label>المفتاح الجديد (nvapi-…)</label>' +
    '<input id="k" placeholder="nvapi-..." autocomplete="off" autocapitalize="off" spellcheck="false">' +
    '<label>تاريخ الانتهاء (اختياري — مثال 2027-06-01)</label>' +
    '<input id="e" placeholder="2027-06-01" autocomplete="off">' +
    '<button id="s" onclick="save()">💾 حفظ وتفعيل</button>' +
    '<button class="alt" onclick="push()">📤 ادفعو للسكريبت دابا</button>' +
    '<div class="out" id="o">' + esc(msg || '') + '</div>' +
    '<div class="note">🔐 هذي الصفحة محمية بالتوكن تاعك — لا تشارك رابطها مع أي واحد.<br>' +
    '💡 خزّنها في المفضلة (Add to Home Screen) باش تلقاها فورًا كي يجي التذكير.<br>' +
    '🔗 مفتاح جديد من: <a href="https://build.nvidia.com/settings/api-keys" target="_blank">build.nvidia.com/settings/api-keys</a> ' +
    '— وإذا لقيت خيار <b>Never expire</b> اختارو وتتهنى!</div>' +
    '</div>' +
    '<script>var TOK=' + JSON.stringify(token) + ';' +
    'var o=document.getElementById("o");' +
    'function show(t,ok){o.textContent=t;o.className="out "+(ok?"ok":"bad");}' +
    'async function save(){var k=document.getElementById("k").value.trim();var e=document.getElementById("e").value.trim();' +
    'if(!k){show("⛔ الصق المفتاح أول.",false);return;}' +
    'document.getElementById("s").disabled=true;show("⏳ كنتحقق من المفتاح عند NVIDIA…",true);' +
    'try{var r=await fetch("?type=nvidia_key_set",{method:"POST",headers:{"Content-Type":"application/json","x-kh-news-op-key":TOK},body:JSON.stringify({key:k,expires:e})});' +
    'var j=await r.json();' +
    'if(j.ok){show("✅ تصحّح! المفتاح "+j.mask+" تسجّل"+(j.expires?" · ينتهي "+j.expires:"")+(j.pushedToScript?" · واندفع للسكريبت":"")+".\\nخلاص — ما تحتاجش تدير والو آخر.",true);document.getElementById("k").value="";}' +
    'else{show("❌ "+(j.error||"فشل")+(j.detail?("\\n"+j.detail):""),false);}}' +
    'catch(err){show("⚠️ مشكل شبكة: "+err,false);}' +
    'document.getElementById("s").disabled=false;}' +
    'async function push(){show("⏳ ندفعو للسكريبت…",true);try{var r=await fetch("?type=nvidia_key_push&token="+encodeURIComponent(TOK));var j=await r.json();' +
    'show(j.ok?"✅ اندفع للسكريبت ("+(j.mask||"")+")":"❌ "+(j.error||"فشل"),!!j.ok);}catch(e){show("⚠️ "+e,false);}}' +
    '</script></body></html>';
}

/* ═══ المدخل ═══ */
/* ═══════════════════════════════════════════════════════════════════════
   ⚽ كابتير التشكيلات — منقول من Google Apps Script إلى ووركر راي
   ───────────────────────────────────────────────────────────────────────
   ⚠️ دابا: **مطفي افتراضيًا** (الكابتير مازال يخدم في Apps Script كيما كان).
   هذا الكود حاضر باش ينفعك نهار تجيب التوكنات: LINEUP_CAPTURE_ENABLED=1 → يخدم.
   علاش موجود؟ باش التشكيلة تولّي كاملة في كلاودفلير كان حبّيت: راي يقرا الطابور ←
   يصوّر صفحة المباراة بـBrowser Run (نفس الـCSS والتأطير تاع السكريبت حرفيًا) ←
   يرفع الـPNG للووركر تاع المباريات ← ووركر فيسبوك ينشر (باب 45 دقيقة محفوظ).

   الشروط كيما هي (ما تبدّل والو):
     • نلتقطو غير في آخر 60 دقيقة قبل الانطلاق، وما بعد ما تبدا المباراة
     • اللي عندها صورة موقع (/media/lineup/*.png) ما نعاودوهاش
     • «too_early» = نستناو الدورة الجاية (ما نقتلوهاش!) — بخلاف السكريبت القديم
   الأسرار في راي (Settings → Variables and Secrets):
     LINEUP_ADMIN_KEY          ← نفس القيمة اللي في ووركر المباريات (korovasa)
     CLOUDFLARE_ACCOUNT_ID     ← نفس القيمة اللي كانت في Script Properties
     CLOUDFLARE_BROWSER_TOKEN  ← نفس التوكن (صلاحية Browser Rendering Write)
   اختياري: LINEUP_WORKER_URL · TELEGRAM_BOT_TOKEN · TELEGRAM_CHAT_ID · LINEUP_CAPTURE_ENABLED=0
   ═══════════════════════════════════════════════════════════════════════ */
const LU_DEFAULT_WORKER_ = 'https://korovasa.hakimziour762.workers.dev';
const LU_MAX_PER_RUN_ = 3;        /* كيما السكريبت: 3 بطاقات في الدورة */
const LU_WINDOW_MIN_ = 60;        /* آخر 60 دقيقة قبل الانطلاق */
const LU_COOLDOWN_SEC_ = 180;     /* ما نعاودوش نفس البطاقة قبل 3 دقايق */
const LU_ID_RX_ = /^lineup:\d{4,12}:[a-z0-9]+$/;
const LU_CAPTURE_CSS = [
      '.korova-lineup-capture-stage{position:fixed!important;left:0!important;top:0!important;width:800px!important;height:auto!important;overflow:visible!important;opacity:0!important;visibility:visible!important;pointer-events:none!important;z-index:-999999!important}',
      'html.korova-lineup-capture-mode,body.korova-lineup-capture-mode,.korova-lineup-capture-mode{width:800px!important;min-width:800px!important;background:#101419!important}',
      '.lu-pitch-view{display:block!important;width:800px!important;max-width:800px!important;margin:0!important;padding:0!important}',
      '.lu-pitch-view .pitch-wrap,.pitch-wrap{display:block!important;width:800px!important;max-width:800px!important;min-width:800px!important;height:auto!important;max-height:none!important;overflow:hidden!important;padding:16px 20px 14px!important;margin:0!important;box-sizing:border-box!important;background:#101419!important;direction:rtl!important;border:0!important;border-radius:0!important}',
      '.lu-pitch-view .pitch-wrap:before,.pitch-wrap:before{content:"التشكيلة الرسمية  •  " attr(data-home) " × " attr(data-away)!important;display:flex!important;align-items:center!important;justify-content:center!important;height:52px!important;line-height:52px!important;margin:0 0 12px!important;padding:0 16px!important;box-sizing:border-box!important;color:#fff!important;background:#171c22!important;border:1.5px solid rgba(231,170,32,.6)!important;border-radius:12px!important;text-align:center!important;direction:rtl!important;font-family:Tahoma,Arial,sans-serif!important;font-size:22px!important;font-weight:800!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}',
      '.lu-pitch-view .pitch-wrap:after,.pitch-wrap:after{content:"KOROVA  •  FOOTBALL"!important;display:flex!important;align-items:center!important;justify-content:center!important;height:32px!important;line-height:32px!important;margin-top:10px!important;color:#e7aa20!important;text-align:center!important;direction:ltr!important;font-family:Arial,sans-serif!important;font-size:15px!important;font-weight:800!important;letter-spacing:.5px!important}',
      '.lu-pitch-view .lineup-pitch,.lineup-pitch{position:relative!important;display:flex!important;flex-direction:column!important;width:760px!important;min-width:760px!important;max-width:760px!important;height:940px!important;min-height:940px!important;max-height:940px!important;overflow:hidden!important;box-sizing:border-box!important;border:3px solid rgba(231,170,32,.45)!important;border-radius:14px!important;background:repeating-linear-gradient(180deg,rgba(255,255,255,.03) 0px,rgba(255,255,255,.03) 40px,transparent 40px,transparent 80px),linear-gradient(180deg,#0d2b16,#0a2211)!important}',
      '.lu-pitch-view .lineup-pitch:before,.lineup-pitch:before{content:""!important;position:absolute!important;top:50%!important;bottom:auto!important;left:0!important;right:0!important;inset-inline-start:0!important;inset-inline-end:0!important;width:100%!important;height:2px!important;background:rgba(255,255,255,.35)!important;z-index:1!important}',
      '.lu-pitch-view .lineup-pitch:after,.lineup-pitch:after{content:""!important;position:absolute!important;top:50%!important;left:50%!important;width:130px!important;height:130px!important;margin:-65px 0 0 -65px!important;border:2px solid rgba(255,255,255,.35)!important;border-radius:50%!important;z-index:1!important}',
      '.lu-pitch-view .pitch-half,.pitch-half{display:flex!important;flex:1 1 50%!important;flex-direction:column!important;width:100%!important;min-width:0!important;min-height:0!important;height:50%!important;padding:10px 4px!important;gap:0!important;overflow:visible!important;box-sizing:border-box!important;position:relative!important;z-index:2!important}',
      '.lu-pitch-view .pitch-col,.pitch-col{display:flex!important;flex:1 1 0!important;flex-direction:row!important;width:100%!important;min-width:0!important;min-height:0!important;align-items:center!important;justify-content:space-evenly!important;padding:2px 4px!important;gap:2px!important;overflow:visible!important;box-sizing:border-box!important}',
      '.lu-pitch-view .pitch-player,.pitch-player{display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;flex:0 1 auto!important;width:auto!important;min-width:0!important;max-width:130px!important;overflow:visible!important;gap:2px!important;text-align:center!important;position:relative!important}',
      '.lu-pitch-view .pitch-player .korova-player-photo,.pitch-player .korova-player-photo{width:58px!important;height:58px!important;min-width:58px!important;max-width:58px!important;border-radius:50%!important;border:2.5px solid #e7aa20!important;background:#101419!important;box-shadow:0 3px 10px rgba(0,0,0,.6)!important;display:block!important;object-fit:cover!important;object-position:top center!important;transform:none!important;box-sizing:border-box!important}',
      '.lu-pitch-view .pitch-player.has-korova-photo .pitch-num-wrap,.pitch-player.has-korova-photo .pitch-num-wrap{margin-top:-16px!important;z-index:3!important;position:relative!important}',
      '.lu-pitch-view .pitch-player.has-korova-photo .pitch-num,.pitch-player.has-korova-photo .pitch-num{width:22px!important;height:22px!important;min-width:22px!important;font-size:11px!important;font-weight:800!important;border:1.5px solid #e7aa20!important;background:#101419!important;color:#fff!important;border-radius:50%!important;display:flex!important;align-items:center!important;justify-content:center!important;box-sizing:border-box!important}',
      '.lu-pitch-view .pitch-player:not(.has-korova-photo) .pitch-num,.pitch-player:not(.has-korova-photo) .pitch-num{width:44px!important;height:44px!important;min-width:44px!important;font-size:14px!important;font-weight:800!important;border:2px solid #e7aa20!important;background:#101419!important;color:#fff!important;border-radius:50%!important;display:flex!important;align-items:center!important;justify-content:center!important;box-sizing:border-box!important}',
      '.lu-pitch-view .pitch-name-row,.pitch-name-row{display:flex!important;width:100%!important;max-width:124px!important;min-width:0!important;justify-content:center!important}',
      '.lu-pitch-view .pitch-player .pitch-name,.pitch-player .pitch-name{display:block!important;width:auto!important;max-width:118px!important;padding:2px 6px!important;box-sizing:border-box!important;color:#fff!important;background:rgba(0,0,0,.8)!important;border-radius:6px!important;font-family:Tahoma,Arial,sans-serif!important;font-size:12px!important;line-height:1.15!important;font-weight:700!important;text-align:center!important;direction:rtl!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}',
      '.lu-pitch-view .pitch-cap,.pitch-cap{position:absolute!important;top:-2px!important;inset-inline-end:2px!important;width:18px!important;height:18px!important;border-radius:50%!important;background:#e7aa20!important;color:#000!important;font-size:10px!important;font-weight:900!important;display:flex!important;align-items:center!important;justify-content:center!important;z-index:4!important}',
      '.lu-pitch-view .pitch-badge,.pitch-badge{min-width:16px!important;height:16px!important;font-size:9px!important}'
    ].join('');

function luBase_(env) {
  return String((env && (env.LINEUP_WORKER_URL || env.LINEUP_WORKER)) || LU_DEFAULT_WORKER_).replace(/\/+$/, '');
}
function luAdminKey_(env) {
  return String((env && (env.LINEUP_ADMIN_KEY || env.LINEUP_ADMIN_GATE || env.ADMIN_KEY || env.KOROVA_ADMIN_KEY)) || '').trim();
}
/* 🔐 نفس توكن الخزنة: NVIDIA_VAULT_TOKEN ولا KH_NEWS_OP_KEY ولا مفتاح الطابور */
function luTokenOk_(env, url, request) {
  const headerKey = request && request.headers && request.headers.get ? String(request.headers.get('x-kh-news-op-key') || '') : '';
  const given = headerKey || String(url.searchParams.get('token') || url.searchParams.get('key') || '');
  if (!given) return false;
  const allowed = [env.NVIDIA_VAULT_TOKEN, env.KH_NEWS_OP_KEY, luAdminKey_(env)]
    .map(function (v) { return String(v || '').trim(); }).filter(Boolean);
  return allowed.indexOf(given) >= 0;
}
/* الجزائر = UTC+1 بلا تغيير توقيت → نحوّلو الوقت المحلي لـUTC بلا مكتبات */
function luKickoffMs_(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})[-\/](\d{2})[-\/](\d{2})(?:[T\s]+(\d{2}):(\d{2}))?/);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || '00') - 1, Number(m[5] || '00'));
  const t = Date.parse(s);
  return isFinite(t) ? t : null;
}
function luTiming_(it) {
  const kickoff = luKickoffMs_(it && (it.match_date || it.kickoff || ''));
  if (kickoff === null) return { ok: false, reason: 'kickoff_unknown' };
  const diff = kickoff - Date.now();
  if (diff <= 0) return { ok: false, reason: 'match_started', kickoff: kickoff };
  if (diff > LU_WINDOW_MIN_ * 60000) return { ok: false, reason: 'too_early', remaining_minutes: Math.round(diff / 60000), kickoff: kickoff };
  return { ok: true, kickoff: kickoff, remaining_minutes: Math.round(diff / 60000) };
}
function luHasSiteImage_(it) {
  return /^https:\/\/[^\s]+\/media\/lineup\/.+\.png(?:[?&].*)?$/i.test(String((it && it.image) || ''));
}
/* نفس التطبيع اللي كان في السكريبت: رابط صورة الموقع ولا «بلا صورة» */
function luQueueItem_(it) {
  it = it || {};
  it.id = String(it.id || '').trim();
  it.parseId = it.id;
  it.format = 'lineup'; it.kind = 'lineup';
  const m = String(it.image || '').match(/[?&]type=lineup_image&(?:amp;)?id=([^&]+)/i);
  if (m) { let imageId = ''; try { imageId = decodeURIComponent(m[1]); } catch (e) { imageId = m[1]; } it.image = luBase_(it._env) + '/media/lineup/' + encodeURIComponent(imageId) + '.png'; }
  it._hasSiteImage = luHasSiteImage_(it);
  if (!it._hasSiteImage) it.image_source = 'missing_site_pitch_capture';
  return it;
}
/* 📥 قراءة الطابور: HTTP بالمفتاح (المسار الرسمي) وإلا KV مباشرة (إذا نفس الـnamespace) */
async function luQueueRead_(env) {
  const out = { items: [], via: '', error: '' };
  const key = luAdminKey_(env);
  if (key) {
    try {
      const r = await fetch(luBase_(env) + '/?type=lineup_queue_json&key=' + encodeURIComponent(key) + '&t=' + Date.now());
      if (r.ok) {
        const d = await r.json().catch(function () { return null; });
        const list = Array.isArray(d && d.queue) ? d.queue : [];
        out.via = 'http';
        out.items = list.map(function (it) { it._env = env; const x = luQueueItem_(it); delete x._env; return x; });
        return out;
      }
      out.error = 'queue HTTP ' + r.status;
    } catch (e) { out.error = 'queue http: ' + String((e && e.message) || e); }
  } else {
    out.error = 'LINEUP_ADMIN_KEY ناقص — نجرّبو KV مباشرة';
  }
  try {
    const ns = kv(env);
    if (ns && ns.list) {
      const listed = await ns.list({ prefix: 'lineupfb:', limit: 40 });
      let n = 0;
      for (const k of (listed.keys || [])) {
        if (n >= 30) break;
        const rec = await ns.get(k.name, 'json');
        n++;
        if (rec && String(rec.lineup_facebook_status || '') === 'queued') {
          if (!rec.id) rec.id = String(k.name).slice('lineupfb:'.length);
          rec._env = env; const x = luQueueItem_(rec); delete x._env; out.items.push(x);
        }
      }
      if (!out.via) out.via = 'kv';
      if (out.items.length) out.error = '';
      return out;
    }
  } catch (e) { out.error = (out.error ? out.error + ' | ' : '') + 'kv: ' + String((e && e.message) || e); }
  return out;
}
async function luAction_(env, id, action, err) {
  const key = luAdminKey_(env);
  if (!key) return false;
  try {
    const u = luBase_(env) + '/?type=lineup_queue_action&action=' + encodeURIComponent(action) +
      '&id=' + encodeURIComponent(String(id || '')) + '&key=' + encodeURIComponent(key) +
      (err ? '&error=' + encodeURIComponent(String(err).slice(0, 300)) : '');
    const r = await fetch(u);
    return r.ok;
  } catch (e) { return false; }
}
function luB64_(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
/* 📸 نفس نداء Browser Run تاع السكريبت: نفس الصفحة، نفس المُحدِّد، نفس الـCSS */
async function luCapture_(it, env) {
  const account = String((env && env.CLOUDFLARE_ACCOUNT_ID) || '').trim();
  const token = String((env && env.CLOUDFLARE_BROWSER_TOKEN) || '').trim();
  const pageUrl = String((it && it.source_url) || '').trim();
  if (!account || !token) return { ok: false, error: 'no_browser_creds' };
  if (!/^https:\/\//i.test(pageUrl) || !LU_ID_RX_.test(String(it.id || ''))) return { ok: false, error: 'bad_page_url_or_id' };
  const t0 = Date.now();
  try {
    const url = pageUrl + (pageUrl.indexOf('?') >= 0 ? '&' : '?') + 'korova_capture=server';
    const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' + encodeURIComponent(account) + '/browser-run/screenshot?cacheTTL=0';
    const body = {
      url: url,
      selector: '.lu-pitch-view .pitch-wrap',
      addStyleTag: [{ content: LU_CAPTURE_CSS }],
      viewport: { width: 1100, height: 1800, deviceScaleFactor: 1.25 },
      gotoOptions: { waitUntil: 'networkidle0', timeout: 60000 },
      screenshotOptions: { type: 'png' },
      actionTimeout: 90000
    };
    const shot = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'image/png' },
      body: JSON.stringify(body)
    });
    if (!shot.ok) {
      const detail = await shot.text().catch(function () { return ''; });
      return { ok: false, error: 'browser_http_' + shot.status, detail: String(detail || '').slice(0, 300), ms: Date.now() - t0 };
    }
    const ctype = String(shot.headers.get('content-type') || '').toLowerCase();
    const buf = new Uint8Array(await shot.arrayBuffer());
    const isPng = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    if (!isPng) return { ok: false, error: 'not_png', detail: ctype, ms: Date.now() - t0 };
    const dataUrl = 'data:image/png;base64,' + luB64_(buf);
    const up = await fetch(luBase_(env) + '/?type=lineup_image_upload&id=' + encodeURIComponent(it.id), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dataUrl: dataUrl })
    });
    const upj = await up.json().catch(function () { return null; });
    if (!up.ok || !upj || upj.success !== true) {
      return { ok: false, error: 'upload_http_' + up.status, detail: JSON.stringify(upj || {}).slice(0, 200), ms: Date.now() - t0 };
    }
    return { ok: true, image: String(upj.image || (luBase_(env) + '/media/lineup/' + encodeURIComponent(it.id) + '.png')), bytes: buf.length, ms: Date.now() - t0 };
  } catch (e) {
    return { ok: false, error: 'capture: ' + String((e && e.message) || e), ms: Date.now() - t0 };
  }
}
/* 📣 إشعار تيليغرام (اختياري) — كيما كان السكريبت يبعث بعد الالتقاط */
async function luNotify_(env, it, imageUrl) {
  const tok = String((env && env.TELEGRAM_BOT_TOKEN) || '').trim();
  const chat = String((env && (env.TELEGRAM_CHAT_ID || env.KOROVA_TELEGRAM_CHAT)) || '').trim();
  if (!tok || !chat) return { ok: false, skipped: true };
  try {
    const caption = ('📋 تشكيلة رسمية في كوروفا سبور\n' + String(it.title || '') + (it.source_url ? ('\n' + it.source_url) : '')).slice(0, 1000);
    const r = await fetch('https://api.telegram.org/bot' + tok + '/sendPhoto', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, photo: imageUrl, caption: caption })
    });
    return { ok: r.ok };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}
/* 🔁 الدورة: تقرا الطابور، تختار، تصوّر، ترفع — وتخزّن آخر نتيجة في KV */
async function luSweep_(env, ctx, opt) {
  opt = opt || {};
  env = env || {};
  const out = { ok: true, at: new Date().toISOString(), via: '', queue: 0, captured: 0, waiting: 0, skipped: 0, failed: 0, items: [] };
  if (String(env.LINEUP_CAPTURE_ENABLED || '0') !== '1' && !opt.manual && !opt.force) {
    out.ok = false; out.mode = 'off';
    out.error = 'كابتير راي مطفي (Apps Script هو اللي يصوّر). للتفعيل: LINEUP_CAPTURE_ENABLED=1 في أسرار راي.';
    return out;
  }
  if (!String(env.CLOUDFLARE_ACCOUNT_ID || '').trim() || !String(env.CLOUDFLARE_BROWSER_TOKEN || '').trim()) {
    out.ok = false; out.error = 'no_browser_creds';
    out.hint = 'زيد CLOUDFLARE_ACCOUNT_ID و CLOUDFLARE_BROWSER_TOKEN في أسرار ووركر راي (نفس قيم Script Properties).';
    return out;
  }
  const q = await luQueueRead_(env);
  out.via = q.via; out.queue = q.items.length;
  if (q.error) { out.ok = false; out.error = q.error; }
  const max = Math.max(1, Math.min(Number(opt.max) || LU_MAX_PER_RUN_, 10));
  for (const it of q.items) {
    if (out.captured >= max) break;
    if (!LU_ID_RX_.test(String(it.id || ''))) continue;
    if (it._hasSiteImage) { out.skipped++; continue; }
    const timing = luTiming_(it);
    if (!timing.ok) {
      if (timing.reason === 'match_started' || timing.reason === 'kickoff_unknown') {
        await luAction_(env, it.id, 'skipped', timing.reason);
        out.items.push({ id: it.id, action: 'skipped', reason: timing.reason });
      } else {
        out.waiting++;   /* too_early: ما نلمسوهاش — نستناو الدورة الجاية */
        out.items.push({ id: it.id, action: 'wait', reason: timing.reason, remaining_minutes: timing.remaining_minutes });
      }
      continue;
    }
    if (!opt.force) {
      const lastTry = Number(await kvGet(env, 'korova:rai:lu:try:' + it.id)) || 0;
      if (lastTry && Date.now() - lastTry < LU_COOLDOWN_SEC_ * 1000) { out.skipped++; continue; }
    }
    await kvSet(env, 'korova:rai:lu:try:' + it.id, String(Date.now()));
    const cap = await luCapture_(it, env);
    if (cap.ok) {
      out.captured++;
      out.items.push({ id: it.id, ok: true, ms: cap.ms, bytes: cap.bytes, image: cap.image });
      /* نخليو علامة الوقت (ما نمسحوهاش): باش ما نعاودوش نصوّرو نفس البطاقة
         في نفس الدقايق — والفحص تاع «عندها صورة موقع؟» هو اللي يمنع التكرار بعدها */
      const tg = await luNotify_(env, it, cap.image);
      if (tg && tg.ok) out.items[out.items.length - 1].telegram = true;
      Logger.log('✅ راي التقط تشكيلة: ' + it.id + ' (' + cap.ms + 'ms · ' + cap.bytes + ' بايت)');
    } else {
      out.failed++;
      out.items.push({ id: it.id, ok: false, error: cap.error, detail: cap.detail || '', ms: cap.ms });
      Logger.log('⚠️ راي: التقاط ' + it.id + ' فشل — ' + cap.error + ' ' + String(cap.detail || '').slice(0, 160));
    }
  }
  out.ms = undefined;
  try { await jset(env, 'korova:rai:lu:last', out); } catch (e) {}
  Logger.log('📸 كابتير راي: ' + JSON.stringify({ via: out.via, queue: out.queue, captured: out.captured, waiting: out.waiting, skipped: out.skipped, failed: out.failed, err: out.error || '' }));
  return out;
}
async function luStatus_(env) {
  const account = !!String((env && env.CLOUDFLARE_ACCOUNT_ID) || '').trim();
  const btok = !!String((env && env.CLOUDFLARE_BROWSER_TOKEN) || '').trim();
  const key = !!luAdminKey_(env);
  const q = await luQueueRead_(env);
  const pending = q.items.filter(function (it) { return !it._hasSiteImage; }).length;
  const last = await jget(env, 'korova:rai:lu:last', null);
  return {
    ok: true, enabled: String((env && env.LINEUP_CAPTURE_ENABLED) || '0') === '1',
    mode: String((env && env.LINEUP_CAPTURE_ENABLED) || '0') === '1' ? 'on (راي يصوّر)' : 'off (Apps Script يصوّر — الحالة الحالية)',
    worker: luBase_(env), via: q.via, queueError: q.error || '',
    creds: { account: account, browserToken: btok, adminKey: key },
    queue: q.items.length, pendingImages: pending,
    windowMinutes: LU_WINDOW_MIN_, maxPerRun: LU_MAX_PER_RUN_,
    lastSweep: last
  };
}
function luHealth_(env) {
  return {
    enabled: String((env && env.LINEUP_CAPTURE_ENABLED) || '0') === '1',
    account: !!String((env && env.CLOUDFLARE_ACCOUNT_ID) || '').trim(),
    browserToken: !!String((env && env.CLOUDFLARE_BROWSER_TOKEN) || '').trim(),
    adminKey: !!luAdminKey_(env)
  };
}

/* ═══════════════════════════════════════════════════════════════════════════
   🧩 KHP — بطاقات مراجعة داخلية لملفات الأندية فقط
   ---------------------------------------------------------------------------
   • المرشحون من API-Football وTheSportsDB؛ الاسم الدقيق فقط، ولا تُستخدم معرّفات كيانات.
   • لا كتابة توسعية ولا اعتماد تلقائي؛ كل مخرج Blogger مسودة تحذيرية للمراجعة البشرية.
   • API-Football يحتاج سرّ Worker API_FOOTBALL_KEY؛ لا يُخزن المفتاح في الصف أو السجل.
   • TheSportsDB: المفتاح المجاني التجريبي محدود البحث؛ يمكن ضبط THESPORTSDB_API_KEY سرًا عند توفره.
   • الإيقاع: بطاقة كل KH_NEWS_PROFILE_GAP_H ساعة (افتراضي 5) وبحد KH_NEWS_PROFILE_MAX_DAY يوميًا.
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── 1) الوظائف الصغيرة ──────────────────────────────────────────────────── */
function pfKindOk_(k) { return KHP.KINDS.indexOf(String(k || '').trim()) >= 0; }
function pfSection_(k) { return KHP.SECTION[String(k || '').trim()] || 'ملفات'; }
function pfSuffix_(k) { return KHP.SUFFIX[String(k || '').trim()] || ': الملف التعريفي والمحطات'; }
function pfTitleFor_(name, kind) {
  var display = String(kind || '') === 'نادي' ? pfDisplayName_(name, kind) : String(name || '').trim();
  var suffix = pfSuffix_(kind);
  var t = display + suffix;
  if (t.length > 88) t = display.slice(0, Math.max(24, 88 - suffix.length)) + suffix;
  return t.replace(/\s+/g, ' ').trim().slice(0, 88);
}
function pfMaxDay(env) {
  var v = Number((env && env.KH_NEWS_PROFILE_MAX_DAY));
  return v > 0 ? Math.min(12, v) : KHP.MAX_PER_DAY;
}
function pfGapMs(env) {
  var h = Number((env && env.KH_NEWS_PROFILE_GAP_H));
  if (!(h >= 0)) h = KHP.GAP_HOURS;
  return Math.max(0, Math.min(72, h)) * 3600000;
}
function pfUA_() {
  return { 'User-Agent': 'KorovaRaiBot/1.0 (+https://korovasa.blogspot.com)', 'Accept': 'application/json' };
}
function pfJson_(res) {
  try { return JSON.parse(String((res && res.text) || '')); } catch (e) { return null; }
}
function pfPickStr_(arr, i) { return (arr && arr[i]) ? String(arr[i]) : ''; }

/* ── 2) الطابور (KV) ─────────────────────────────────────────────────────── */
async function pfQueueGet(env) {
  var a = await jget(env, PFK.queue, null);
  if (Array.isArray(a)) return a.filter(x => x && x.n);
  if (a && Array.isArray(a.items)) return a.items.filter(x => x && x.n);
  return [];
}
async function pfQueueSet(env, arr) {
  await jset(env, PFK.queue, arr.slice(0, KHP.QUEUE_MAX));
}
async function pfSeed(env, opt) {
  opt = opt || {};
  var q = opt.reset ? [] : await pfQueueGet(env);
  var have = {};
  q.forEach(x => { have[khKey_(x.n)] = true; });
  var added = 0;
  PF_SEED.forEach(function (pair) {
    var name = String(pair[0] || '').trim(), kind = String(pair[1] || '').trim();
    if (!name || !pfKindOk_(kind)) return;
    var k = khKey_(name);
    if (!k || have[k]) return;
    have[k] = true;
    q.push({ n: name, k: kind, s: '', t: '' });
    added++;
  });
  if (added || opt.reset) await pfQueueSet(env, q);
  return { added: added, total: q.length };
}
async function pfQueueAdd(env, name, kind, opt) {
  opt = opt || {};
  name = String(name || '').trim();
  kind = String(kind || '').trim();
  if (!name) return { ok: false, error: 'الاسم خالي' };
  if (!pfKindOk_(kind)) return { ok: false, error: 'النوع لازم يكون واحد من: ' + KHP.KINDS.join(' · ') };
  var q = await pfQueueGet(env);
  var key = khKey_(name);
  for (var i = 0; i < q.length; i++) {
    if (khKey_(q[i].n) === key) {
      q[i].k = kind;
      if (opt.requeue) { q[i].s = ''; q[i].t = ''; }
      await pfQueueSet(env, q);
      return { ok: true, requeued: !!opt.requeue, total: q.length, at: i };
    }
  }
  q.push({ n: name, k: kind, s: '', t: '' });
  await pfQueueSet(env, q);
  return { ok: true, added: true, total: q.length };
}
async function pfRequeue(env, limit) {
  limit = Math.max(1, Math.min(Number(limit) || 40, 200));
  var q = await pfQueueGet(env), back = 0;
  for (var i = 0; i < q.length && back < limit; i++) {
    if (q[i].s === 'skip' || q[i].s === 'error' || q[i].s === 'fail') { q[i].s = ''; q[i].t = ''; back++; }
  }
  if (back) await pfQueueSet(env, q);
  return back;
}
async function pfMark(env, index, state, why) {
  try {
    var q = await pfQueueGet(env);
    if (!q[index]) return false;
    q[index].s = state;
    q[index].t = new Date().toISOString();
    if (why) q[index].w = String(why).slice(0, 120);
    await pfQueueSet(env, q);
    return true;
  } catch (e) { return false; }
}
async function pfQueueStats(env) {
  var q = await pfQueueGet(env);
  var by = { total: q.length, pending: 0, done: 0, skip: 0, byKind: {}, pendingByKind: {} };
  q.forEach(function (x) {
    var k = x.k || '؟';
    if (x.s === 'done') by.done++;
    else if (x.s === 'skip' || x.s === 'error' || x.s === 'fail') by.skip++;
    else { by.pending++; by.pendingByKind[k] = (by.pendingByKind[k] || 0) + 1; }
    by.byKind[k] = (by.byKind[k] || 0) + 1;
  });
  return by;
}
async function pfPick(env, publishedKeys) {
  var q = await pfQueueGet(env);
  if (!q.length) return null;
  var st = await pfStateGet(env);
  var order = [];
  var start = Math.max(0, Number(st.kindIndex) || 0) % KHP.KINDS.length;
  for (var i = 0; i < KHP.KINDS.length; i++) order.push(KHP.KINDS[(start + i) % KHP.KINDS.length]);
  function pickOf(kind) {
    for (var i = 0; i < q.length; i++) {
      if (q[i].s) continue;
      if (!pfKindOk_(q[i].k)) continue;
      if (kind && q[i].k !== kind) continue;
      if (publishedKeys && publishedKeys[khKey_(pfTitleFor_(q[i].n, q[i].k))]) return { i: i, n: q[i].n, k: q[i].k, already: true };
      return { i: i, n: q[i].n, k: q[i].k };
    }
    return null;
  }
  for (var o = 0; o < order.length; o++) {
    var hit = pickOf(order[o]);
    if (hit) return hit;
  }
  return pickOf('');
}

/* ── 3) الحالة ───────────────────────────────────────────────────────────── */
async function pfStateGet(env) {
  var st = await jget(env, PFK.state, null);
  if (!st || typeof st !== 'object') st = {};
  return st;
}
async function pfSaveState_(env, st) { await jset(env, PFK.state, st || {}); }

/* ── 4) حقائق النادي: API-Football + TheSportsDB، مع مطابقة دقيقة ────────── */
const PF_API_FOOTBALL_DOCS = 'https://www.api-football.com/documentation-v3';
const PF_THESPORTSDB_DOCS = 'https://www.thesportsdb.com/documentation';
function pfApiNameKey_(value) {
  var raw = String(value || '');
  try { raw = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { }
  raw = khNorm_(raw);
  var stop = { 'نادي':1, 'فريق':1, 'fc':1, 'cf':1, 'sc':1, 'ac':1, 'acf':1, 'afc':1, 'as':1, 'ss':1, 'ssc':1, 'sfc':1, 'ca':1, 'sl':1, 'bc':1, 'club':1, 'football':1, 'association':1, 'the':1, 'of':1, 'de':1, 'del':1, 'la':1, 'al':1 };
  var words = raw.split(/\s+/).filter(Boolean).map(function (w) {
    if (/^[\u0600-\u06FF]+$/.test(w) && w.indexOf('ال') === 0) w = w.slice(2);
    return w;
  });
  return words.filter(function (w) { return !stop[w]; }).join('');
}
function pfApiSearchTerm_(value) {
  var stop = { fc:1, cf:1, sc:1, ac:1, acf:1, afc:1, as:1, ss:1, ssc:1, sfc:1, ca:1, sl:1, bc:1, club:1, football:1, association:1, the:1, of:1, de:1, del:1, la:1 };
  return String(value || '').split(/[^A-Za-z\u00C0-\u024F\u1E00-\u1EFF\u0600-\u06FF]+/).filter(function (w) {
    return w && !stop[w.toLowerCase()];
  }).join(' ').trim();
}
function pfApiTeamAlias_(name) {
  var raw = String(name || '').trim(), wanted = pfApiNameKey_(raw);
  if (!wanted) return null;
  for (var i = 0; i < PF_API_TEAM_NAME_SEED.length; i++) {
    var row = PF_API_TEAM_NAME_SEED[i];
    var forms = [row[0], row[1], row[3]].concat(String(row[2] || '').split('|'));
    var matched = forms.some(function (x) { return pfApiNameKey_(x) === wanted; });
    if (matched) return {
      canonical: String(row[0] || ''), english: String(row[1] || ''),
      display: String(row[3] || row[0] || ''), search: pfApiSearchTerm_(row[1]) || String(row[1] || ''),
      forms: forms.filter(Boolean), expectedCountry: String(row[4] || ''), mapped: true
    };
  }
  if (!/[\u0600-\u06FF]/.test(raw)) return {
    canonical: raw, english: raw, display: raw, search: pfApiSearchTerm_(raw) || raw,
    forms: [raw], expectedCountry: '', mapped: false
  };
  return null;
}
function pfDisplayName_(name, kind) {
  if (String(kind || '') !== 'نادي') return String(name || '').trim();
  var alias = pfApiTeamAlias_(name);
  return alias ? alias.display : String(name || '').trim();
}
function pfApiExactName_(candidate, alias) {
  if (!candidate || !alias) return false;
  var allowed = {};
  (alias.forms || []).forEach(function (x) { var k = pfApiNameKey_(x); if (k) allowed[k] = true; });
  var vals = [candidate.name, candidate.shortName].concat(String(candidate.alternate || '').split(/[|,;]/));
  return vals.some(function (x) { var k = pfApiNameKey_(x); return !!(k && allowed[k]); });
}
function pfApiCountryOk_(country, alias) {
  return !alias.expectedCountry || pfApiNameKey_(country) === pfApiNameKey_(alias.expectedCountry);
}
async function pfApiFootballTeam_(env, alias) {
  var key = String((env && (env.API_FOOTBALL_KEY || env.KH_API_FOOTBALL_KEY)) || '').trim();
  if (!key) return { provider:'API-Football', ok:false, status:'missing-key', docs:PF_API_FOOTBALL_DOCS, why:'مفتاح API-Football غير مضبوط في سرّ Worker.' };
  var url = 'https://v3.football.api-sports.io/teams?search=' + encodeURIComponent(alias.search);
  var res = await httpJson(url, { headers: { 'x-apisports-key': key, 'Accept': 'application/json' } });
  if (res.code !== 200) return { provider:'API-Football', ok:false, status:'http-' + res.code, docs:PF_API_FOOTBALL_DOCS, why:'استجابة API-Football غير ناجحة (HTTP ' + res.code + ').' };
  var data = pfJson_(res);
  var list = data && Array.isArray(data.response) ? data.response : null;
  if (!list) return { provider:'API-Football', ok:false, status:'bad-response', docs:PF_API_FOOTBALL_DOCS, why:'استجابة API-Football غير مفهومة.' };
  var exact = list.filter(function (x) {
    var t = x && x.team || {};
    if (t.national === true) return false;
    return pfApiExactName_({ name:t.name, shortName:t.code, alternate:'' }, alias) && pfApiCountryOk_(t.country, alias);
  });
  if (exact.length !== 1) return { provider:'API-Football', ok:false, status:exact.length ? 'ambiguous' : 'no-exact-match', docs:PF_API_FOOTBALL_DOCS, count:exact.length, why:exact.length ? 'أكثر من سجل يطابق الاسم؛ يحتاج اختيارًا بشريًا.' : 'لم يظهر سجل واحد مطابق للاسم والبلد.' };
  return { provider:'API-Football', ok:true, status:'exact-match', docs:PF_API_FOOTBALL_DOCS, item:exact[0] };
}
async function pfTheSportsDbTeam_(env, alias) {
  var key = String((env && env.THESPORTSDB_API_KEY) || '123').trim();
  if (!key) key = '123';
  if (key === '123' && pfApiNameKey_(alias.search) !== 'arsenal') return {
    provider:'TheSportsDB', ok:false, status:'free-search-limited', docs:PF_THESPORTSDB_DOCS,
    why:'البحث المجاني محدود؛ لم يُجرَ بحث لأسماء أخرى بالمفتاح التجريبي.'
  };
  var url = 'https://www.thesportsdb.com/api/v1/json/' + encodeURIComponent(key) + '/searchteams.php?t=' + encodeURIComponent(alias.search);
  var res = await httpJson(url, { headers: { 'Accept':'application/json' } });
  if (res.code !== 200) return { provider:'TheSportsDB', ok:false, status:'http-' + res.code, docs:PF_THESPORTSDB_DOCS, why:'استجابة TheSportsDB غير ناجحة (HTTP ' + res.code + ').' };
  var data = pfJson_(res);
  var list = data && Array.isArray(data.teams) ? data.teams : [];
  var exact = list.filter(function (x) {
    return pfApiExactName_({ name:x && x.strTeam, shortName:x && x.strTeamShort, alternate:x && x.strTeamAlternate }, alias) &&
      pfApiCountryOk_(x && x.strCountry, alias);
  });
  if (exact.length !== 1) return { provider:'TheSportsDB', ok:false, status:exact.length ? 'ambiguous' : 'no-exact-match', docs:PF_THESPORTSDB_DOCS, count:exact.length, why:exact.length ? 'أكثر من سجل يطابق الاسم؛ يحتاج اختيارًا بشريًا.' : 'لم يظهر سجل واحد مطابق للاسم والبلد.' };
  return { provider:'TheSportsDB', ok:true, status:'exact-match', docs:PF_THESPORTSDB_DOCS, item:exact[0] };
}
function pfComparable_(a, b) {
  var x = khNorm_(a).replace(/\s+/g, ''), y = khNorm_(b).replace(/\s+/g, '');
  return !!x && x === y;
}
function pfMergeFact_(label, a, b, sourceA, sourceB) {
  a = String(a || '').trim(); b = String(b || '').trim();
  if (a && b) {
    if (pfComparable_(a, b)) return { label:label, value:a, source:sourceA + ' + ' + sourceB, agreement:true };
    return { label:label, value:'', source:sourceA + ' / ' + sourceB, agreement:false, conflict:{ label:label, apiFootball:a, theSportsDB:b } };
  }
  if (a) return { label:label, value:a, source:sourceA, agreement:false };
  if (b) return { label:label, value:b, source:sourceB, agreement:false };
  return null;
}
async function pfFactsFor_(name, kind, env) {
  var out = { ok:false, why:'', facts:[], conflicts:[], sources:[], src:'', image:'', desc:'' };
  if (String(kind || '') !== 'نادي') { out.why = 'هذا المسار مخصص لملفات الأندية فقط.'; return out; }
  var alias = pfApiTeamAlias_(name);
  if (!alias) { out.why = 'الاسم العربي غير موجود في قاموس المطابقة المحلي؛ أضف بديلًا دقيقًا قبل البحث.'; return out; }
  var results = await Promise.all([pfApiFootballTeam_(env, alias), pfTheSportsDbTeam_(env, alias)]);
  out.sources = results.map(function (x) { return { provider:x.provider, ok:!!x.ok, status:x.status, docs:x.docs, why:x.why || '' }; });
  var af = results[0] && results[0].ok ? results[0].item : null;
  var sd = results[1] && results[1].ok ? results[1].item : null;
  if (!af && !sd) { out.why = results.map(function (x) { return x.provider + ': ' + x.why; }).join(' · ').slice(0, 240); return out; }
  var at = af && af.team || {}, av = af && af.venue || {};
  var fields = [
    pfMergeFact_('البلد', at.country, sd && sd.strCountry, 'API-Football', 'TheSportsDB'),
    pfMergeFact_('سنة التأسيس', at.founded, sd && sd.intFormedYear, 'API-Football', 'TheSportsDB'),
    pfMergeFact_('المدينة', av.city, '', 'API-Football', 'TheSportsDB'),
    pfMergeFact_('الملعب', av.name, sd && sd.strStadium, 'API-Football', 'TheSportsDB'),
    pfMergeFact_('الموقع كما ورد في TheSportsDB', '', sd && sd.strLocation, 'API-Football', 'TheSportsDB'),
    pfMergeFact_('الدوري المذكور في TheSportsDB', '', sd && sd.strLeague, 'API-Football', 'TheSportsDB')
  ].filter(Boolean);
  fields.forEach(function (x) { if (x.conflict) out.conflicts.push(x.conflict); if (x.value) out.facts.push(x); });
  out.image = String((at.logo) || (sd && sd.strBadge) || '');
  out.src = JSON.stringify({ name:alias.canonical, facts:out.facts, conflicts:out.conflicts, sources:out.sources });
  out.desc = out.facts.length + ' حقول مرشحة؛ غير معتمدة للمراجعة البشرية.';
  out.ok = true;
  return out;
}

/* ── 5) بطاقة مراجعة فقط: لا توسّع آليًا ولا تُعتمد أي حقيقة ─────────────── */
function pfReviewHtml_(art) {
  var rows = (art.facts || []).map(function (f) {
    var state = f.agreement ? 'تطابق في المصدرين' : 'مصدر واحد فقط — يلزم تحقق بشري';
    return '<tr><th>' + khEsc_(f.label) + '</th><td>' + khEsc_(f.value) + '</td><td>' + khEsc_(f.source) + '</td><td>' + khEsc_(state) + '</td></tr>';
  }).join('');
  var conflicts = (art.conflicts || []).map(function (c) {
    return '<li><strong>' + khEsc_(c.label) + ':</strong> API-Football = ' + khEsc_(c.apiFootball) + '؛ TheSportsDB = ' + khEsc_(c.theSportsDB) + ' — تُرك الحقل فارغًا.</li>';
  }).join('');
  var sources = (art.sources || []).map(function (s) {
    var status = s.ok ? 'نتيجة اسم مطابق، غير معتمدة' : (s.why || s.status);
    return '<li><strong>' + khEsc_(s.provider) + ':</strong> ' + khEsc_(status) + ' — <a href="' + khAttr_(s.docs) + '" rel="nofollow noopener">الوثائق</a></li>';
  }).join('');
  var css = '<style>.kpr{direction:rtl;max-width:980px;margin:16px auto;padding:24px;background:#111823;color:#edf2f7;border:1px solid #344256;border-radius:16px;font:16px/1.85 Arial,sans-serif}.kpr h1,.kpr h2{color:#8cc8ff}.kpr .warn{padding:14px;background:#38271a;border:1px solid #b97827;border-radius:10px;color:#ffe4b8}.kpr table{width:100%;border-collapse:collapse;margin:16px 0}.kpr th,.kpr td{border:1px solid #3a4656;padding:9px;text-align:right;vertical-align:top}.kpr th{background:#1d2a3a}.kpr a{color:#9bd0ff}.kpr .meta{color:#b9c4d1;font-size:14px}</style>';
  return css + '<article class="kpr" dir="rtl">' + KHP.MARKER + '<h1>مراجعة داخلية: ' + khEsc_(art.entity) + '</h1>' +
    '<p class="warn"><strong>مسودة مراجعة فقط — لا تُنشر ولا تُعامل كحقائق معتمدة.</strong> طابقت نتائج المزوّدين بالاسم والبلد عند توفره؛ لا تُستعمل معرّفات خارجية. الحقول ذات المصدر الواحد أو المتعارضة تحتاج تحققًا بشريًا.</p>' +
    (rows ? '<h2>حقول مرشحة</h2><table><thead><tr><th>الحقل</th><th>القيمة المرشحة</th><th>المصدر</th><th>الحالة</th></tr></thead><tbody>' + rows + '</tbody></table>' : '<p>لم تتوفر حقول مرشحة؛ راجع نتيجة المطابقة يدويًا.</p>') +
    (conflicts ? '<h2>اختلافات يجب مراجعتها</h2><ul>' + conflicts + '</ul>' : '<p>لم يظهر اختلاف بين القيم المتاحة؛ هذا لا يعني اعتمادها.</p>') +
    '<h2>سجل المصادر</h2><ul>' + sources + '</ul>' +
    '<p class="meta">بُنيت هذه البطاقة: ' + khEsc_(new Date().toISOString()) + ' · المصدران هما API-Football وTheSportsDB. لا تُولّد الألقاب أو المدربين أو التاريخ غير الموجود في الاستجابة.</p></article>';
}
function pfReviewCheck_(art) {
  var html = String(art && art.html || ''), text = khPlain_(html);
  if (!/مراجعة داخلية/.test(text) || !/لا تُنشر/.test(text)) return { ok:false, reason:'بطاقة المراجعة تفتقد تحذير عدم النشر.' };
  if (!(art.sources || []).some(function (x) { return x && x.ok; })) return { ok:false, reason:'لا يوجد سجل مطابق من أي مصدر.' };
  return { ok:true, words:text.split(/\s+/).filter(Boolean).length, facts:(art.facts || []).length, conflicts:(art.conflicts || []).length };
}
function pfCompose(env, name, kind, f) {
  if (String(kind || '') !== 'نادي') throw new Error('بطاقات مراجعة الأندية فقط.');
  var displayName = pfDisplayName_(name, kind);
  var title = pfTitleFor_(name, kind);
  var section = pfSection_(kind);
  var art = {
    title:title, entity:displayName, sourceName:name, kind:kind, section:section, kindLabel:section,
    facts:(f.facts || []).slice(0, 12), conflicts:(f.conflicts || []).slice(0, 12), sources:(f.sources || []).slice(0, 4),
    keywords:[section, displayName], labels:[KHP.LABEL_MAIN, 'ملفات مراجعة', section],
    image:'', source:'API-Football + TheSportsDB (غير معتمد)', sourceUrl:PF_API_FOOTBALL_DOCS + ' | ' + PF_THESPORTSDB_DOCS,
    key:khKey_(title), desc:'مسودة داخلية لمراجعة بيانات النادي؛ جميع القيم مرشحة وغير معتمدة.', srcText:f.src || ''
  };
  art.html = pfReviewHtml_(art);
  var check = pfReviewCheck_(art);
  if (!check.ok) { var e = new Error('REVIEW_GUARD|' + check.reason); e.art = art; throw e; }
  art.check = check;
  return art;
}

/* ── 8) الدورة ───────────────────────────────────────────────────────────── */
async function pfStatus(env) {
  var qs = await pfQueueStats(env), st = await pfStateGet(env);
  var gapMs = pfGapMs(env), maxDay = pfMaxDay(env);
  var last = await jget(env, PFK.last, null);
  var nextInMin = null;
  if (st.lastAt) nextInMin = Math.max(0, Math.ceil((gapMs - (Date.now() - Date.parse(st.lastAt))) / 60000));
  var pending = await pfQueueGet(env);
  var nextNames = pending.filter(x => !x.s).slice(0, 6).map(x => x.n + '(' + x.k + ')');
  return {
    build: KHP.BUILD, on: String(env.KH_NEWS_PROFILE_OFF || '') !== '1',
    mode: String(env.KH_NEWS_PROFILE_PUBLISH_LIVE || '') === '1' ? 'live-opt-in' : 'draft-only',
    sources: { apiFootballKeyConfigured: !!String(env.API_FOOTBALL_KEY || env.KH_API_FOOTBALL_KEY || '').trim(),
      sportsDbKeyConfigured: !!String(env.THESPORTSDB_API_KEY || '').trim(), sportsDbFreeSearch: !String(env.THESPORTSDB_API_KEY || '').trim() },
    queue: qs, pendingSample: nextNames,
    state: { day: st.day || '', dayCount: st.dayCount || 0, maxDay: maxDay, gapHours: Math.round(gapMs / 3600000),
      lastAt: st.lastAt || '', nextInMin: nextInMin, kindIndex: Number(st.kindIndex) || 0, nextKind: KHP.KINDS[(Number(st.kindIndex) || 0) % KHP.KINDS.length] },
    last: last || st.last || null,
    thresholds: { reviewOnly: true, exactNameMatch: true, autoApproval: false }
  };
}
async function pfTick(env, ctx, opt) {
  opt = opt || {};
  var out = { build: KHP.BUILD, at: new Date().toISOString(), attempted: 0, drafted: 0, livePublished: 0, tries: [] };
  if (String(env.KH_NEWS_PROFILE_OFF || '') === '1') { out.reason = 'off'; return out; }
  if (String((await kvGet(env, K.paused)) || '') === '1' && !opt.force) { out.reason = 'paused'; return out; }
  var st = await pfStateGet(env);
  var today = khToday_();
  if (st.day !== today) { st.day = today; st.dayCount = 0; }
  var maxDay = pfMaxDay(env), gapMs = pfGapMs(env);
  if (!opt.force) {
    if (maxDay > 0 && Number(st.dayCount || 0) >= maxDay) { st.last = Object.assign({}, st.last, { why: 'daily-cap', at: new Date().toISOString() }); await pfSaveState_(env, st); out.reason = 'daily-cap'; return out; }
    var since = st.lastAt ? (Date.now() - Date.parse(st.lastAt)) : Infinity;
    if (since < gapMs) { out.reason = 'gap'; out.nextInMin = Math.ceil((gapMs - since) / 60000); return out; }
  }
  try {
    var busy = await kvGet(env, PFK.lock);
    if (busy && (Date.now() - Number(busy) < 10 * 60000) && !opt.force) { out.reason = 'busy'; return out; }
    await kvSet(env, PFK.lock, String(Date.now()));
  } catch (eLk) { }
  try {
    var keys = {};
    try { keys = await bloggerPublishedKeys(env); } catch (eK) { }
    try { await pfSeed(env, {}); } catch (eS) { }
    for (var t = 0; t < KHP.MAX_TOPICS_PER_TICK; t++) {
      var pick = await pfPick(env, keys);
      if (!pick) {
        var back = await pfRequeue(env, 60);
        if (back) { pick = await pfPick(env, keys); }
        if (!pick) { out.reason = back ? 'queue-empty' : 'queue-empty'; out.requeued = back; break; }
      }
      if (pick.already) { await pfMark(env, pick.i, 'done', 'منشور من قبل'); continue; }
      out.attempted++;
      var name = pick.n, kind = pick.k, title = pfTitleFor_(name, kind);
      if (!khNTitleOk_(title)) { await pfMark(env, pick.i, 'skip', 'عنوان غير صالح'); out.tries.push({ name: name, kind: kind, why: 'عنوان غير صالح' }); continue; }
      var f = null;
      try { f = await pfFactsFor_(name, kind, env); } catch (eF) { f = { ok: false, why: String((eF && eF.message) || eF).slice(0, 140) }; }
      if (!f || !f.ok) { await pfMark(env, pick.i, 'skip', (f && f.why) || 'بلا حقائق'); out.tries.push({ name: name, kind: kind, why: 'بلا حقائق: ' + ((f && f.why) || '') }); continue; }
      var art = null;
      try { art = await pfCompose(env, name, kind, f); }
      catch (eC) {
        var why = String((eC && eC.message) || eC).slice(0, 200);
        await pfMark(env, pick.i, 'skip', why);
        out.tries.push({ name: name, kind: kind, why: why });
        continue;
      }
      var liveOptIn = String(env.KH_NEWS_PROFILE_PUBLISH_LIVE || '') === '1' && !opt.draft;
      var pub = await publish(env, art, { draft: !liveOptIn });
      var isDraft = pub.via === 'blogger-draft';
      await pfMark(env, pick.i, 'done', isDraft ? 'أُنشئت مسودة مراجعة غير معتمدة' : 'نُشر بعد تفعيل opt-in صريح');
      st.dayCount = Number(st.dayCount || 0) + 1;
      st.lastAt = new Date().toISOString();
      st.kindIndex = (KHP.KINDS.indexOf(kind) + 1) % KHP.KINDS.length;
      st.last = { name: name, kind: kind, title: title, url: pub.url, via: pub.via, reviewOnly: true, at: st.lastAt };
      await pfSaveState_(env, st);
      await jset(env, PFK.last, st.last);
      out.drafted = isDraft ? 1 : 0; out.livePublished = isDraft ? 0 : 1;
      out.reason = 'ok'; out.name = name; out.kind = kind; out.title = title;
      out.url = pub.url; out.reviewOnly = true; out.dayCount = st.dayCount;
      return out;
    }
    if (!out.reason) out.reason = 'no-valid-topic';
    st.last = Object.assign({}, st.last, { why: out.reason, at: new Date().toISOString(), tries: out.tries.slice(0, 4) });
    await pfSaveState_(env, st);
    await jset(env, PFK.last, st.last);
    return out;
  } finally {
    try { await kvDel(env, PFK.lock); } catch (eUn) { }
  }
}

const KH_AUDIT_CURSOR_KEY_ = 'korova:rai:fact_audit:cursor';
const KH_AUDIT_REPORTS_KEY_ = 'korova:rai:fact_audit:reports';
function khAuditDayKey_() { return 'korova:rai:fact_audit:day:' + khToday_(); }
function khAuditSafeKey_(value) { return encodeURIComponent(String(value || '')).slice(0, 120); }
async function khNRecordEvidence_(env, item, art, sink) {
  const key = 'korova:rai:evidence:' + khAuditSafeKey_(item && (item.key || item.title));
  const record = {
    schema: 'korova-official-evidence-v1', status: sink && sink.via === 'blogger-draft' ? 'draft_review' : 'verified_publish',
    title: String(art.title || ''), articleUrl: String((sink && sink.url) || ''), postId: String((sink && sink.id) || ''),
    sourceUrl: String(art.sourceUrl || ''), sourceHost: String(art.sourceHost || ''), fetchedAt: String(art.sourceFetchedAt || ''),
    sourceChars: String(art.srcText || '').length, facts: (art.facts || []).slice(0, 8),
    factCheck: { status: art.verification && art.verification.status || '', reason: art.verification && art.verification.reason || '',
      claims: (art.verification && art.verification.items || []).slice(0, 30) },
    checks: art.check || {}, recordedAt: new Date().toISOString(), liveUpdatesApplied: false
  };
  await jset(env, key, record);
  return record;
}
/* ✅ v7: نكتب حالة النشر في سجل KV نفسه (news:<id>) — قبل، المعرفة كانت في
   «seen» تاع راي وحدو، فووركر فيسبوك ما كانش عارف بلي القصة تنشرت على الموقع. */
async function khNMarkSitePublished_(env, item, sink) {
  const ns = kv(env);
  if (!ns || typeof ns.put !== 'function') return false;
  const rid = String((item && (item.fbId || item.id || '')) || '').replace(/^fb:/, '').trim();
  if (!rid) return false;
  const key = 'news:' + rid;
  let rec = null;
  try { rec = await ns.get(key, 'json'); } catch (e) { return false; }
  if (!rec || typeof rec !== 'object') return false;
  const isDraft = String((sink && sink.via) || '') === 'blogger-draft';
  rec.site_publication_status = isDraft ? 'draft_blogger' : 'published_blogger';
  rec.blogger_post_id = String((sink && sink.id) || rec.blogger_post_id || '');
  rec.blogger_url = String((sink && sink.url) || rec.blogger_url || '');
  rec.site_published_at = new Date().toISOString();
  try { await ns.put(key, JSON.stringify(rec)); } catch (e) { return false; }
  return true;
}
async function khNRecordRejectedCandidate_(env, item, status, reason) {
  const candidate = String(item && item.link || '').trim();
  const publisher = String(item && (item.sourceUrl || item.publisherUrl) || '').trim();
  const key = 'korova:rai:evidence:rejected:' + khAuditSafeKey_(item && (item.key || item.title));
  const record = {
    schema:'korova-official-evidence-v1', status:String(status || 'rejected_source'),
    title:String(item && item.title || ''), candidateUrl:candidate, publisherUrl:publisher,
    sourceUrl:khNIsOfficialUrl_(candidate, env) ? candidate : (khNIsOfficialUrl_(publisher, env) ? publisher : ''),
    sourceHost:khNSourceHost_(khNIsOfficialUrl_(candidate, env) ? candidate : publisher),
    reason:String(reason || '').slice(0, 500), recordedAt:new Date().toISOString(),
    liveUpdatesApplied:false
  };
  await jset(env, key, record);
  return record;
}

function khNPublishedSourceUrl_(html, env) {
  const s = String(html || '');
  const markers = [/KOROVA_OFFICIAL_SOURCE_URL:([^;\s<]+)/i, /KOROVA_ORIGIN_URL:([^;\s<]+)/i];
  for (const rx of markers) {
    const m = rx.exec(s);
    if (m && m[1]) {
      let u = String(m[1]).replace(/&amp;/g, '&');
      try { u = decodeURIComponent(u); } catch (e) { }
      if (khNIsOfficialUrl_(u, env)) return u;
    }
  }
  const links = s.match(/<a\b[^>]*href=[\"']https:\/\/[^\"']+[\"'][^>]*>/gi) || [];
  for (const a of links) {
    const m = /href=[\"']([^\"']+)[\"']/i.exec(a);
    if (m && khNIsOfficialUrl_(m[1], env)) return m[1];
  }
  return '';
}
async function khNAuditPublishedOne_(env, post, options) {
  options = options || {};
  const html = String(post && post.content || '');
  const articleText = khPlain_(html).slice(0, 10000);
  const sourceUrl = khNPublishedSourceUrl_(html, env);
  const base = { postId: String(post && post.id || ''), title: String(post && post.title || ''),
    articleUrl: String(post && post.url || ''), sourceUrl: sourceUrl, auditedAt: new Date().toISOString(), liveUpdateApplied: false };
  if (!sourceUrl) return Object.assign(base, { status: 'needs_official_source', findings: [], reason: 'لا يوجد رابط مصدر رسمي محفوظ/ظاهر؛ لا يُخمن المصدر.' });
  const page = await fetchPage(sourceUrl, env);
  if (page.code < 200 || page.code >= 300 || !khNIsOfficialUrl_(page.url || sourceUrl, env))
    return Object.assign(base, { status: 'source_unavailable_or_redirected', findings: [], reason: 'تعذر جلب المصدر الرسمي أو انتهى التحويل خارج النطاق المسموح.' });
  const sourceText = pageTextOf(page.html);
  if (sourceText.length < 240) return Object.assign(base, { status: 'source_text_insufficient', findings: [], reason: 'نص الصفحة الرسمية قصير/محجوب.' });
  const review = await khNVerifyArticleClaims_(env, { title: base.title, body: articleText, srcText: sourceText,
    sourceUrl: page.url || sourceUrl, sourceHost: khNSourceHost_(page.url || sourceUrl) });
  const findings = (review.items || []).filter(x => x && x.verdict === 'contradicted').map(x => ({
    articleQuote: x.segment, correctionProposal: x.correction, sourceQuote: x.sourceQuote, sourceUrl: page.url || sourceUrl
  }));
  const status = review.status === 'supported' ? 'checked_supported' : (review.status === 'correction_needed' ? 'correction_proposed_for_review' : 'unresolved');
  const result = Object.assign(base, { sourceUrl: page.url || sourceUrl, sourceHost: khNSourceHost_(page.url || sourceUrl), sourceFetchedAt:new Date().toISOString(), sourceChars: sourceText.length,
    status: status, reason: review.reason || '', findings: findings, claimChecks: (review.items || []).slice(0, options.includeEvidence === true ? 80 : 30) });
  if (options.includeEvidence === true) {
    result.sourceText = String(sourceText || '').slice(0, 12000);
    result.articleText = articleText;
    result.corrections = review.corrections || [];
  }
  return result;
}
async function khNAuditPublishedBatch_(env) {
  const cap = Math.max(1, Math.min(30, Number(KHN.AUDIT_MAX_PER_DAY || 10)));
  const count = Number(await kvGet(env, khAuditDayKey_()) || 0);
  if (count >= cap) return { ok: true, audited: 0, dayCount: count, cap: cap, reason: 'daily_cap' };
  const cursor = String(await kvGet(env, KH_AUDIT_CURSOR_KEY_) || '');
  const path = '/posts?status=live&maxResults=1&fetchBodies=true' + (cursor ? '&pageToken=' + encodeURIComponent(cursor) : '');
  const page = await blogger(env, path, 'GET');
  const post = (page.items || [])[0];
  if (!post) { await kvDel(env, KH_AUDIT_CURSOR_KEY_); return { ok: true, audited: 0, dayCount: count, cap: cap, reason: 'no_posts' }; }
  let result;
  try { result = await khNAuditPublishedOne_(env, post); }
  catch (e) { result = { postId: String(post.id || ''), title: String(post.title || ''), articleUrl: String(post.url || ''),
      sourceUrl: '', status: 'unresolved', reason: String((e && e.message) || e).slice(0, 220), findings: [], auditedAt: new Date().toISOString(), liveUpdateApplied: false }; }
  const old = await jget(env, KH_AUDIT_REPORTS_KEY_, []);
  const reports = Array.isArray(old) ? old : [];
  reports.push(result); while (reports.length > 150) reports.shift();
  await jset(env, KH_AUDIT_REPORTS_KEY_, reports);
  if (page.nextPageToken) await kvSet(env, KH_AUDIT_CURSOR_KEY_, String(page.nextPageToken));
  else await kvDel(env, KH_AUDIT_CURSOR_KEY_);
  await kvSet(env, khAuditDayKey_(), String(count + 1));
  return { ok: true, audited: 1, dayCount: count + 1, cap: cap, result: result, nextPage: !!page.nextPageToken, liveUpdateApplied: false };
}
const KH_CORR_CURSOR_KEY_ = 'korova:rai:fact_correction:cursor';
const KH_CORR_DAY_PREFIX_ = 'korova:rai:fact_correction:day:';
const KH_CORR_REPORTS_KEY_ = 'korova:rai:fact_correction:reports';
const KH_CORR_LOCK_KEY_ = 'korova:rai:fact_correction:lock';
let KH_CORR_ACTIVE_ = false;
function khNCorrectionDayKey_() { return KH_CORR_DAY_PREFIX_ + khToday_(); }
function khNCorrectionCronEnabled_(env) {
  return KHN.ENABLE_CORRECTION_CRON === true;
}
function khNCorrectionFingerprint_(value) {
  const s = String(value || ''); let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return ('00000000' + h.toString(16)).slice(-8);
}
function khNCorrectionDecode_(s) {
  return String(s || '').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}
function khNCorrectionEntity_(html, title) {
  const s = String(html || '');
  const meta = s.match(/<meta\b[^>]*\bitemprop=["']name["'][^>]*\bcontent=["']([^"']+)/i) ||
    s.match(/<meta\b[^>]*\bcontent=["']([^"']+)["'][^>]*\bitemprop=["']name["']/i) ||
    s.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const decoded = meta ? khNCorrectionDecode_(meta[1]) : '';
  return khNText_(decoded || String(title || '').split(/[:|—–-]/)[0]).trim().slice(0, 120) || 'كوروفا';
}
function khNCorrectionImages_(html, limit) {
  const out = [], seen = {};
  const re = /<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const url = safeQueuedImage_(khNCorrectionDecode_(m[1] || m[2] || m[3] || ''));
    if (!url || seen[url]) continue;
    seen[url] = true; out.push(url);
    if (out.length >= Math.max(1, Number(limit) || 4)) break;
  }
  return out;
}
function khNCorrectionSourceMarker_(sourceUrl, fetchedAt) {
  return '<!-- KOROVA_FACT_CORRECTED_BY_WORKER_V1;KOROVA_OFFICIAL_SOURCE_URL:' + encodeURIComponent(String(sourceUrl || '')) +
    ';KOROVA_SOURCE_FETCHED_AT:' + encodeURIComponent(String(fetchedAt || '')) + ' -->';
}
function khNRenderOldGenericCorrection_(post, corrected, sourceUrl, sourceHost, fetchedAt) {
  const oldHtml = String(post && post.content || '');
  const classMatch = oldHtml.match(/<article\b[^>]*\bclass=["']([^"']+)["']/i);
  const rawClasses = classMatch ? classMatch[1].split(/\s+/) : [];
  const rootClass = rawClasses.find(x => /^korova-(?:club|national|player|coach|trophy|history|achievement)$/.test(x));
  if (!rootClass) throw new Error('CORRECTION_TEMPLATE|قالب المقال القديم غير معروف؛ لم يُعدّل.');
  const styleMatch = oldHtml.match(/<style\b[^>]*>[\s\S]*?<\/style>/i);
  const style = styleMatch ? styleMatch[0] : '<style>.korova-fallback{background:#0b1119;color:#edf3fb;padding:20px;border-radius:18px}.korova-fallback h2{color:#e7aa20}.korova-fallback p{line-height:2}</style>';
  const name = khNCorrectionEntity_(oldHtml, post.title);
  const images = khNCorrectionImages_(oldHtml, 4);
  const body = String(corrected && corrected.body || '').trim();
  const blocks = [];
  body.split(/\n+/).forEach(line => {
    line = String(line || '').trim(); if (!line) return;
    if (/^#{1,4}\s+/.test(line)) blocks.push('<h2>' + khEsc_(line.replace(/^#{1,4}\s+/, '').trim()) + '</h2>');
    else blocks.push('<p>' + khEsc_(line) + '</p>');
  });
  if (!blocks.length) throw new Error('CORRECTION_TEMPLATE|المتن المصحح فارغ.');
  const hero = images[0] ? '<header class="k-hero"><figure><img src="' + khAttr_(images[0]) + '" alt="' + khAttr_(name) + '" loading="lazy" decoding="async"><div class="k-overlay"><span class="k-label">KOROVA | تحقق موثق</span><h1>' + khEsc_(name) + '</h1></div></figure></header>' :
    '<header class="k-no-photo"><span class="k-label">KOROVA | تحقق موثق</span><h1>' + khEsc_(name) + '</h1></header>';
  const extraImages = images.slice(1).map((u, i) => '<figure class="k-mid k-mid-' + (i % 2 ? 'one' : 'two') + '"><img src="' + khAttr_(u) + '" alt="' + khAttr_(name) + '" loading="lazy"><figcaption>صورة محفوظة من المقال الأصلي.</figcaption></figure>').join('');
  const sourceBlock = '<div class="k-seo"><strong>المصدر الرسمي</strong><br>تمت مطابقة الوقائع مع <a href="' + khAttr_(sourceUrl) + '" rel="nofollow noopener" target="_blank">' + khEsc_(sourceHost) + '</a>.</div>';
  const marker = khNCorrectionSourceMarker_(sourceUrl, fetchedAt);
  return marker + '<article class="' + rootClass + '" dir="rtl">' + style +
    '<meta content="' + khAttr_(name) + '" itemprop="name">' + hero + '<section class="k-body"><main class="k-content">' +
    blocks.join('\n') + extraImages + sourceBlock + '</main></section></article>';
}
function khNRenderCorrectedOldArticle_(env, post, corrected, audit, finalReview) {
  const oldHtml = String(post && post.content || '');
  const sourceUrl = String(audit && audit.sourceUrl || '');
  const sourceHost = String(audit && audit.sourceHost || khNSourceHost_(sourceUrl) || '');
  const fetchedAt = String(audit && audit.sourceFetchedAt || new Date().toISOString());
  if (!khNIsOfficialUrl_(sourceUrl, env) || !sourceHost) throw new Error('CORRECTION_SOURCE|الرابط الرسمي غير صالح.');
  const labels = Array.isArray(post && post.labels) ? post.labels : [];
  const images = khNCorrectionImages_(oldHtml, 1);
  const imageBlock = images[0] ? '<figure class="kh-fig"><img src="' + khAttr_(images[0]) + '" alt="' + khAttr_(corrected.title) + '" loading="lazy" decoding="async" style="width:100%;height:auto;border-radius:12px;display:block"><figcaption>صورة محفوظة من المقال الأصلي.</figcaption></figure>' : '';
  const isWorkerArticle = /class=["'][^"']*\bkh-art\b|KOROVA_NEWS_ORIGINAL_V1/i.test(oldHtml);
  if (!isWorkerArticle) {
    return { html:khNRenderOldGenericCorrection_(post, corrected, sourceUrl, sourceHost, fetchedAt), labels:labels,
      searchDescription:khNText_(corrected.title + ' — ' + String(corrected.body || '').split(/\n+/)[0]).slice(0, KHN.SEO_DESC_MAX) };
  }
  const facts = (finalReview && finalReview.items || []).filter(x => x && x.verdict === 'supported').slice(0, 6)
    .map(x => ({ label:'ادعاء مطابق', value:String(x.segment || '').slice(0, 240) }));
  const body = String(corrected.body || '');
  const desc = khNText_(corrected.title + ' — ' + body.split(/\n+/)[0]).replace(/\s+/g, ' ').slice(0, KHN.SEO_DESC_MAX);
  const art = { title:String(corrected.title || ''), body:body, desc:desc || String(corrected.title || ''),
    entity:khNCorrectionEntity_(oldHtml, post.title), facts:facts, kind:'correction', kindLabel:'تصحيح بعد مطابقة المصدر الرسمي',
    image:images[0] || '', imageBlock:imageBlock, labels:labels, keywords:['كوروفا','تصحيح موثق'], source:sourceHost,
    sourceUrl:sourceUrl, sourceHost:sourceHost, sourceFetchedAt:fetchedAt,
    srcText:String(audit && audit.sourceText || ''), datePublished:String(post && (post.published || post.publishedAt) || ''),
    dateModified:new Date().toISOString() };
  art.html = khNHtml_(art);
  const check = khNCheck_(art);
  if (!check.ok) throw new Error('CORRECTION_GUARD|' + check.reason);
  art.html = art.html.replace(KHN.MARKER, KHN.MARKER + khNCorrectionSourceMarker_(sourceUrl, fetchedAt));
  return { html:art.html, labels:labels, searchDescription:art.desc, check:check };
}
async function khNAppendCorrectionSummary_(env, summary) {
  const ns = kv(env);
  if (!ns || typeof ns.put !== 'function') return false;
  const old = await jget(env, KH_CORR_REPORTS_KEY_, []);
  const arr = Array.isArray(old) ? old : [];
  arr.push(summary || {}); while (arr.length > 150) arr.shift();
  await ns.put(KH_CORR_REPORTS_KEY_, JSON.stringify(arr));
  return true;
}
async function khNSaveCorrectionBackup_(env, record) {
  const ns = kv(env);
  if (!ns || typeof ns.put !== 'function') return { ok:false, reason:'لا يوجد ربط KV دائم؛ أُوقف Blogger PATCH حتى لا نفقد النسخة قبل/بعد.' };
  const oldHtml = String(record.oldHtml || ''), newHtml = String(record.newHtml || '');
  const max = Number(KHN.CORRECTION_MAX_BACKUP_CHARS || 180000);
  if (oldHtml.length > max || newHtml.length > max) return { ok:false, reason:'النسخة قبل/بعد تتجاوز حد KV الآمن؛ لم يُعدّل Blogger.' };
  const id = String(record.postId || 'post') + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  const key = 'korova:rai:fact_correction:backup:' + encodeURIComponent(id).slice(0, 150);
  const saved = Object.assign({}, record, { schema:'korova-fact-correction-backup-v1', correctionId:id,
    backupKey:key, oldHtml:oldHtml, newHtml:newHtml, oldFingerprint:khNCorrectionFingerprint_(oldHtml),
    newFingerprint:khNCorrectionFingerprint_(newHtml), backupSavedAt:new Date().toISOString() });
  const summary = { correctionId:id, backupKey:key, status:saved.status, postId:saved.postId, articleUrl:saved.articleUrl,
    oldTitle:saved.oldTitle, newTitle:saved.newTitle, sourceUrl:saved.sourceUrl, sourceHost:saved.sourceHost,
    sourceFetchedAt:saved.sourceFetchedAt, findings:saved.findings || [], claimChecks:saved.claimChecks || [],
    oldFingerprint:saved.oldFingerprint, newFingerprint:saved.newFingerprint, liveUpdateApplied:false, updatedAt:saved.backupSavedAt };
  try {
    await ns.put(key, JSON.stringify(saved));
    const oldReports = await jget(env, KH_CORR_REPORTS_KEY_, []);
    const reports = Array.isArray(oldReports) ? oldReports : [];
    reports.push(summary); while (reports.length > 150) reports.shift();
    await ns.put(KH_CORR_REPORTS_KEY_, JSON.stringify(reports));
    return { ok:true, key:key, record:saved };
  } catch (e) { return { ok:false, reason:'تعذر حفظ النسخة/السجل في KV قبل التحديث: ' + String((e && e.message) || e).slice(0,180) }; }
}
async function khNUpdateCorrectionBackup_(env, key, record) {
  const ns = kv(env);
  if (!ns || typeof ns.put !== 'function') throw new Error('KV binding غير متاح لتحديث سجل التصحيح.');
  await ns.put(key, JSON.stringify(record));
  const old = await jget(env, KH_CORR_REPORTS_KEY_, []), reports = Array.isArray(old) ? old : [];
  for (let i = reports.length - 1; i >= 0; i--) if (reports[i] && reports[i].backupKey === key) {
    reports[i] = Object.assign({}, reports[i], { status:record.status, liveUpdateApplied:record.liveUpdateApplied,
      liveUpdateVerified:record.liveUpdateVerified, liveUpdateMayHaveApplied:record.liveUpdateMayHaveApplied, updatedAt:new Date().toISOString(), reason:record.reason || '' }); break;
  }
  await ns.put(KH_CORR_REPORTS_KEY_, JSON.stringify(reports));
}
function khNCorrectionSnapshotMatches_(expected, current) {
  if (!expected || !current || String(current.status || '').toUpperCase() !== 'LIVE') return false;
  if (String(expected.id || '') !== String(current.id || '') || String(expected.title || '') !== String(current.title || '')) return false;
  if (String(expected.content || '') !== String(current.content || '')) return false;
  const beforePublished = String(expected.published || expected.publishedAt || '');
  const nowPublished = String(current.published || current.publishedAt || '');
  return !beforePublished || !nowPublished || beforePublished === nowPublished;
}
async function khNCorrectOldPublishedOne_(env, post, apply) {
  const html = String(post && post.content || ''), plain = khPlain_(html);
  const base = { postId:String(post && post.id || ''), articleUrl:String(post && post.url || ''), title:String(post && post.title || ''),
    auditedAt:new Date().toISOString(), liveUpdateApplied:false, liveUpdateVerified:false };
  const finish = async (result) => {
    const out = Object.assign({}, base, result || {});
    try { await khNAppendCorrectionSummary_(env, out); } catch (e) { Logger.log('⚠️ تعذر حفظ ملخص التصحيح في KV: ' + String(e).slice(0,120)); }
    return out;
  };
  if (!post || !post.id || !plain) return finish({ status:'skipped_empty_post', reason:'المقال فارغ أو بلا ID.' });
  if (String(post.status || '').toUpperCase() !== 'LIVE') return finish({ status:'not_confirmed_live', reason:'تعذر تأكيد أن المنشور LIVE؛ لا مراجعة تشغيل ولا تحديث.' });
  if (plain.length > Number(KHN.CORRECTION_MAX_TEXT_CHARS || 9000)) return finish({ status:'skipped_article_too_long', reason:'المقال أطول من حد فحص/تصحيح AI الآمن؛ لا تحديث.' });
  if (khNSplitClaimSegments_(post.title, plain).length > Number(KHN.CORRECTION_MAX_SEGMENTS || 40))
    return finish({ status:'skipped_too_many_claims', reason:'عدد الادعاءات يتجاوز حد المراجعة الواحدة؛ لا تحديث.' });
  const audit = await khNAuditPublishedOne_(env, post, { includeEvidence:true });
  if (audit.status !== 'correction_proposed_for_review') return finish(Object.assign({}, audit, { liveUpdateApplied:false }));
  if (!Array.isArray(audit.corrections) || !audit.corrections.length || !audit.sourceText)
    return finish({ status:'unresolved', reason:'لا توجد تصحيحات مسندة قابلة للتطبيق من المصدر الرسمي.', findings:audit.findings || [] });

  let corrected;
  try {
    corrected = await khNCorrectArticleFromSource_(env, { title:String(post.title || ''), body:audit.articleText || plain,
      srcText:audit.sourceText, sourceUrl:audit.sourceUrl, sourceHost:audit.sourceHost }, { corrections:audit.corrections });
  } catch (e) {
    return finish({ status:'correction_generation_rejected', reason:String((e && e.message) || e).slice(0,260),
      sourceUrl:audit.sourceUrl, sourceHost:audit.sourceHost, findings:audit.findings || [], claimChecks:audit.claimChecks || [] });
  }
  const correctedArt = { title:corrected.title, body:corrected.body, srcText:audit.sourceText,
    sourceUrl:audit.sourceUrl, sourceHost:audit.sourceHost };
  const finalReview = await khNVerifyArticleClaims_(env, correctedArt);
  if (finalReview.status !== 'supported')
    return finish({ status:'correction_not_reverified', reason:String(finalReview.reason || finalReview.status), newTitle:corrected.title,
      sourceUrl:audit.sourceUrl, sourceHost:audit.sourceHost, findings:audit.findings || [], claimChecks:finalReview.items || [] });
  const oldWords = khWordCount_('<p>' + plain + '</p>'), newWords = khWordCount_('<p>' + corrected.body + '</p>');
  const minWords = Math.max(Number(KHN.MIN_WORDS || 300), Math.min(800, Math.floor(oldWords * 0.75)));
  if (newWords < minWords)
    return finish({ status:'correction_too_short', reason:'النص المصحح (' + newWords + ') أقصر من حد الحفاظ على المقال (' + minWords + ')؛ لا تحديث.',
      newTitle:corrected.title, sourceUrl:audit.sourceUrl, sourceHost:audit.sourceHost, claimChecks:finalReview.items || [] });

  let rendered;
  try { rendered = khNRenderCorrectedOldArticle_(env, post, corrected, audit, finalReview); }
  catch (e) { return finish({ status:'unsupported_template_or_guard', reason:String((e && e.message) || e).slice(0,280),
      newTitle:corrected.title, sourceUrl:audit.sourceUrl, sourceHost:audit.sourceHost, claimChecks:finalReview.items || [] }); }
  const newHtml = String(rendered.html || '');
  if (!newHtml || newHtml.replace(/&amp;/g, '&').indexOf(String(audit.sourceUrl || '')) < 0)
    return finish({ status:'source_link_missing', reason:'رابط المصدر الرسمي غير موجود في النسخة المصححة؛ لا تحديث.',
      newTitle:corrected.title, sourceUrl:audit.sourceUrl, sourceHost:audit.sourceHost, claimChecks:finalReview.items || [] });
  const correctionPath = '/posts/' + encodeURIComponent(String(post.id));
  let preflightPost = null;
  if (apply) {
    try { preflightPost = await blogger(env, correctionPath + '?fetchBodies=true', 'GET'); }
    catch (e) { return finish({ status:'pre_update_read_failed', reason:'تعذر إعادة قراءة Blogger قبل الحفظ/التحديث: ' + String((e && e.message) || e).slice(0,180),
      sourceUrl:audit.sourceUrl, sourceHost:audit.sourceHost, liveUpdateApplied:false }); }
    if (!khNCorrectionSnapshotMatches_(post, preflightPost))
      return finish({ status:'concurrent_change_detected', reason:'تغير عنوان/محتوى المنشور أو لم يعد LIVE أثناء الفحص؛ أُوقف التحديث.',
        sourceUrl:audit.sourceUrl, sourceHost:audit.sourceHost, currentTitle:String(preflightPost && preflightPost.title || ''), liveUpdateApplied:false });
  }
  const record = { status:apply ? 'BACKUP_SAVED_PENDING_PATCH' : 'PROPOSED_NO_BLOGGER_PATCH', postId:String(post.id),
    articleUrl:String(post.url || ''), oldTitle:String(post.title || ''), newTitle:String(corrected.title || ''),
    oldHtml:html, newHtml:newHtml, sourceUrl:String(audit.sourceUrl || ''), sourceHost:String(audit.sourceHost || ''),
    sourceFetchedAt:String(audit.sourceFetchedAt || ''), sourceExcerpt:String(audit.sourceText || '').slice(0,3500), sourceText:String(audit.sourceText || '').slice(0,12000),
    preflightEtag:String(preflightPost && preflightPost.__httpEtag || ''),
    findings:audit.findings || [], claimChecks:finalReview.items || [], liveUpdateApplied:false, liveUpdateVerified:false, liveUpdateMayHaveApplied:false,
    reason:apply ? 'حُفظت النسخة قبل/بعد قبل Blogger PATCH.' : 'اقتراح تصحيح محفوظ؛ لم يُرسل Blogger PATCH.' };
  const saved = await khNSaveCorrectionBackup_(env, record);
  if (!saved.ok) return finish({ status:'backup_failed', reason:saved.reason, newTitle:corrected.title,
    sourceUrl:audit.sourceUrl, sourceHost:audit.sourceHost, liveUpdateApplied:false });
  if (!apply) return Object.assign({}, base, { status:'correction_proposed', reason:record.reason, newTitle:corrected.title,
    sourceUrl:audit.sourceUrl, sourceHost:audit.sourceHost, sourceFetchedAt:audit.sourceFetchedAt,
    findings:audit.findings || [], claimChecks:finalReview.items || [], backupKey:saved.key, liveUpdateApplied:false });

  const path = correctionPath;
  const abortBeforePatch = async (status, reason) => {
    const aborted = Object.assign({}, saved.record, { status:status, liveUpdateApplied:false, liveUpdateVerified:false,
      liveUpdateMayHaveApplied:false, reason:reason, updatedAt:new Date().toISOString() });
    try { await khNUpdateCorrectionBackup_(env, saved.key, aborted); }
    catch (e) { Logger.log('⚠️ تعذر تحديث سجل الإيقاف قبل PATCH: ' + String(e).slice(0,140)); }
    const out = Object.assign({}, base, { status:status.toLowerCase(), reason:reason, sourceUrl:audit.sourceUrl, sourceHost:audit.sourceHost,
      backupKey:saved.key, liveUpdateApplied:false, liveUpdateVerified:false, liveUpdateMayHaveApplied:false });
    try { await khNAppendCorrectionSummary_(env, out); } catch (e) {}
    return out;
  };
  let currentPost = null;
  try { currentPost = await blogger(env, path + '?fetchBodies=true', 'GET'); }
  catch (e) { return abortBeforePatch('ABORTED_PREPATCH_READ_FAILURE', 'تعذر التحقق من المنشور مباشرة قبل Blogger PATCH: ' + String((e && e.message) || e).slice(0,180)); }
  if (!khNCorrectionSnapshotMatches_(post, currentPost))
    return abortBeforePatch('ABORTED_CONCURRENT_CHANGE', 'تغير المنشور أو لم يعد LIVE بعد حفظ النسخة؛ لم يُرسل Blogger PATCH.');

  const patchEtag = String(currentPost && currentPost.__httpEtag || '');
  const patchRecord = Object.assign({}, saved.record, { patchMethod:'PATCH', patchEtag:patchEtag,
    conditionalWriteUsed:!!patchEtag, status:'PATCH_READY', updatedAt:new Date().toISOString() });
  try { await khNUpdateCorrectionBackup_(env, saved.key, patchRecord); }
  catch (e) { return abortBeforePatch('ABORTED_BACKUP_STATUS_WRITE_FAILURE', 'تعذر تثبيت حالة النسخة قبل PATCH؛ أُوقف التحديث: ' + String((e && e.message) || e).slice(0,160)); }

  /* PATCH changes only title/content; it leaves published, labels and LIVE status untouched. */
  const payload = { title:String(corrected.title), content:newHtml };
  let patchResult = null, patchError = null;
  try { patchResult = await blogger(env, path, 'PATCH', payload, patchEtag ? { 'If-Match':patchEtag } : {}); }
  catch (e) { patchError = e; }
  let verifiedPost = null, verifyError = null;
  try { verifiedPost = await blogger(env, path + '?fetchBodies=true', 'GET'); }
  catch (e) { verifyError = e; }
  const verified = !!(verifiedPost && String(verifiedPost.status || '').toUpperCase() === 'LIVE' &&
    String(verifiedPost.title || '') === String(corrected.title || '') &&
    khNVerifyNorm_(khPlain_(verifiedPost.content || '')) === khNVerifyNorm_(khPlain_(newHtml)));
  const preconditionRejected = !!(patchError && /Blogger 412/.test(String((patchError && patchError.message) || patchError)));
  const finalStatus = verified ? 'UPDATED_VERIFIED' : (preconditionRejected ? 'UPDATE_REJECTED_CONCURRENT_CHANGE' : (patchResult ? 'UPDATE_SENT_NOT_VERIFIED' : 'UPDATE_UNCERTAIN'));
  const finalReason = verified ? 'قُبل Blogger PATCH ثم أكّد GET مستقل العنوان والمحتوى وحالة LIVE.' :
    (preconditionRejected ? 'رفض Blogger If-Match بسبب تغيير متزامن؛ لا يُعاد الإرسال تلقائيًا.' :
      (patchResult ? 'قُبل PATCH لكن تعذّر تأكيد الحالة من GET مستقل؛ راجع النسخة الاحتياطية.' :
        String((patchError && patchError.message) || (verifyError && verifyError.message) || 'تعذر تأكيد نتيجة PATCH؛ راجع النسخة الاحتياطية قبل أي إجراء.').slice(0,500)));
  const finalRecord = Object.assign({}, patchRecord, { status:finalStatus,
    liveUpdateApplied:!!patchResult || verified, liveUpdateVerified:verified,
    liveUpdateMayHaveApplied:!patchResult && !!patchError && !verified && !preconditionRejected, updatedAt:new Date().toISOString(), reason:finalReason });
  try { await khNUpdateCorrectionBackup_(env, saved.key, finalRecord); }
  catch (e) { Logger.log('⚠️ فشل تحديث حالة سجل النسخة الاحتياطية: ' + String(e).slice(0,140)); }
  const result = Object.assign({}, base, { status:finalStatus.toLowerCase(), reason:finalReason, newTitle:corrected.title,
    sourceUrl:audit.sourceUrl, sourceHost:audit.sourceHost, sourceFetchedAt:audit.sourceFetchedAt,
    findings:audit.findings || [], claimChecks:finalReview.items || [], backupKey:saved.key,
    liveUpdateApplied:finalRecord.liveUpdateApplied, liveUpdateVerified:verified, liveUpdateMayHaveApplied:finalRecord.liveUpdateMayHaveApplied,
    conditionalWriteUsed:!!patchEtag });
  try { await khNAppendCorrectionSummary_(env, result); } catch (e) {}
  return result;
}
async function khNCorrectionKVGetStrict_(env, key) {
  const ns = kv(env);
  if (!ns || typeof ns.get !== 'function') throw new Error('KOROVA_NEWS KV binding غير متاح لقراءة حالة التصحيح.');
  return await ns.get(key);
}
async function khNCorrectionKVPutStrict_(env, key, value) {
  const ns = kv(env);
  if (!ns || typeof ns.put !== 'function') throw new Error('KOROVA_NEWS KV binding غير متاح لكتابة حالة التصحيح.');
  await ns.put(key, String(value));
  MEM.set(key, String(value));
}
async function khNCorrectionKVDelStrict_(env, key) {
  const ns = kv(env);
  if (!ns || typeof ns.delete !== 'function') throw new Error('KOROVA_NEWS KV binding غير متاح لحذف حالة التصحيح.');
  await ns.delete(key);
  MEM.delete(key);
}
async function khNCorrectPublishedBatch_(env, options) {
  options = options || {};
  const apply = options.apply === true;
  const ns = kv(env);
  if (apply && (!ns || typeof ns.get !== 'function' || typeof ns.put !== 'function' || typeof ns.delete !== 'function'))
    return { ok:false, reason:'KOROVA_NEWS KV binding مع get/put/delete مطلوب قبل أي تحديث مباشر.', liveUpdatesApplied:0 };
  if (KH_CORR_ACTIVE_) return { ok:false, reason:'correction_busy', liveUpdatesApplied:0 };
  KH_CORR_ACTIVE_ = true;
  let lockAcquired = false, lockToken = '';
  const cap = Math.max(1, Math.min(50, Number(KHN.CORRECTION_MAX_PER_DAY || 35)));
  try {
    if (apply) {
      const oldLock = String(await khNCorrectionKVGetStrict_(env, KH_CORR_LOCK_KEY_) || '');
      const lockMatch = /^(\d+)/.exec(oldLock);
      const busyAt = lockMatch ? Number(lockMatch[1]) : 0;
      if (busyAt && Date.now() - busyAt < 8 * 60000)
        return { ok:false, reason:'correction_lock_active', liveUpdatesApplied:0 };
      lockToken = String(Date.now()) + '-' + Math.random().toString(36).slice(2, 9);
      await khNCorrectionKVPutStrict_(env, KH_CORR_LOCK_KEY_, lockToken);
      lockAcquired = true;
    }
    const dayKey = khNCorrectionDayKey_();
    const dayRaw = apply ? await khNCorrectionKVGetStrict_(env, dayKey) : null;
    let count = dayRaw == null || dayRaw === '' ? 0 : Number(dayRaw);
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('عداد التصحيح اليومي في KV غير صالح؛ أُوقف التشغيل.');
    if (apply && count >= cap) return { ok:true, processed:0, dayCount:count, cap:cap, reason:'daily_cap', liveUpdatesApplied:0 };

    const postId = String(options.postId || '').trim();
    let post = null, page = null, token = '';
    if (postId) {
      post = await blogger(env, '/posts/' + encodeURIComponent(postId) + '?fetchBodies=true', 'GET');
      if (!post || String(post.status || '').toUpperCase() !== 'LIVE')
        return { ok:true, processed:0, reason:'post_not_confirmed_live', postId:postId, liveUpdatesApplied:0 };
    } else {
      token = apply ? String(await khNCorrectionKVGetStrict_(env, KH_CORR_CURSOR_KEY_) || '') : '';
      const path = '/posts?status=live&maxResults=1&fetchBodies=true' + (token ? '&pageToken=' + encodeURIComponent(token) : '');
      page = await blogger(env, path, 'GET');
      post = (page.items || [])[0] || null;
      if (!post) {
        if (apply) await khNCorrectionKVDelStrict_(env, KH_CORR_CURSOR_KEY_);
        return { ok:true, processed:0, reason:'no_posts', dayCount:count, cap:cap, liveUpdatesApplied:0 };
      }
      if (apply && String(post.status || '').toUpperCase() !== 'LIVE')
        return { ok:true, processed:0, reason:'post_not_confirmed_live', postId:String(post.id || ''), liveUpdatesApplied:0 };
    }

    /* Reserve the daily attempt before model calls/patch. Failed attempts consume the cap; empty scans do not. */
    if (apply) {
      count += 1;
      await khNCorrectionKVPutStrict_(env, dayKey, String(count));
    }
    /* One correction article is one model-call cycle; persist provider usage after it. */
    GEM_CYCLE = 0; GROQ_CYCLE = 0; NVIDIA_CYCLE = 0;
    let result;
    try { result = await khNCorrectOldPublishedOne_(env, post, apply); }
    catch (e) { result = { status:'error', postId:String(post && post.id || ''), title:String(post && post.title || ''),
      reason:String((e && e.message) || e).slice(0,400), liveUpdateApplied:false }; }
    try { await gemFlush(env); } catch (e) { Logger.log('⚠️ تعذر حفظ استهلاك Gemini بعد مراجعة المقال: ' + String(e).slice(0,120)); }
    try { await groqFlush(env); } catch (e) { Logger.log('⚠️ تعذر حفظ استهلاك Groq بعد مراجعة المقال: ' + String(e).slice(0,120)); }
    try { await nvidiaFlush(env); } catch (e) { Logger.log('⚠️ تعذر حفظ استهلاك NVIDIA بعد مراجعة المقال: ' + String(e).slice(0,120)); }
    if (apply && !postId) {
      if (page && page.nextPageToken) await khNCorrectionKVPutStrict_(env, KH_CORR_CURSOR_KEY_, String(page.nextPageToken));
      else await khNCorrectionKVDelStrict_(env, KH_CORR_CURSOR_KEY_);
    }
    return { ok:true, processed:1, dayCount:apply ? count : 0, cap:cap, result:result,
      nextPage:!!(page && page.nextPageToken), apply:apply, liveUpdatesApplied:result && result.liveUpdateApplied ? 1 : 0,
      liveUpdatesMayHaveApplied:result && result.liveUpdateMayHaveApplied ? 1 : 0 };
  } finally {
    if (lockAcquired) {
      try {
        const currentLock = String(await khNCorrectionKVGetStrict_(env, KH_CORR_LOCK_KEY_) || '');
        if (currentLock === lockToken) await khNCorrectionKVDelStrict_(env, KH_CORR_LOCK_KEY_);
      } catch (e) { Logger.log('⚠️ تعذر تحرير قفل التصحيح؛ ينتهي تلقائيًا بعد مهلة القفل: ' + String(e).slice(0,100)); }
    }
    KH_CORR_ACTIVE_ = false;
  }
}
async function khNCorrectionStatus_(env) {
  return { enabled:khNCorrectionCronEnabled_(env), dailyCap:Math.max(1, Math.min(50, Number(KHN.CORRECTION_MAX_PER_DAY || 35))),
    today:Number(await kvGet(env, khNCorrectionDayKey_()) || 0), cursorPresent:!!(await kvGet(env, KH_CORR_CURSOR_KEY_)),
    reports:(await jget(env, KH_CORR_REPORTS_KEY_, [])).slice(-10), liveUpdatesApplied:'only after authorized correction_run or opted-in correction Cron' };
}

function authorizedHeaderOnly_(env, request) {
  const need = String((env && (env[KHN.OP_KEY] || env.KH_NEWS_OP_KEY)) || '');
  const given = request && request.headers && request.headers.get ? String(request.headers.get('x-kh-news-op-key') || '') : '';
  return !!need && given === need;
}

export default {
  async fetch(request, env, ctx) {
    env = env || {};
    /* v7.1: نضيف قائمة النطاقات تاع KV على env قبل أي قرار */
    try { env.KH_NEWS_OFFICIAL_DOMAINS = String(env.KH_NEWS_OFFICIAL_DOMAINS || '') + ',' + String(await kvGet(env, OFFICIAL_DOMAINS_KV_) || ''); } catch (eOd) {}
    const url = new URL(request.url);
    /* 🔑 خزنة مفتاح NVIDIA: type=nvidia_key · nvidia_key_set · nvidia_key_push */
    if (String(url.searchParams.get('type') || '').toLowerCase().indexOf('nvidia_key') === 0) {
      try {
        const nv = await korovaNvidiaVault_(request, env, url);
        if (nv) return nv;
      } catch (eNv) {
        return json({ ok: false, error: String((eNv && eNv.message) || eNv) }, 500);
      }
    }
    const type = (url.searchParams.get('type') || 'health').toLowerCase();
    if(type==='mobile_drafts' || type==='mobile_ack'){
      if(!authorizedHeaderOnly_(env,request))return json({ok:false,error:'مفتاح الربط مطلوب في Header فقط.'},403);
      if(kvKind(env)!=='namespace')return json({ok:false,error:'KV durable binding required.'},503);
      try{
        if(type==='mobile_drafts'){
          if(request.method!=='GET')return json({ok:false,error:'GET required'},405);
          return json(await mobileList33_(env));
        }
        if(request.method!=='POST')return json({ok:false,error:'POST required'},405);
        return json(await mobileAck33_(env,await request.json()));
      }catch(e){return json({ok:false,error:String(e.message || e)},400);}
    }
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (type === 'correction_status') {
        if (request.method !== 'GET') return json({ ok:false, error:'correction_status يقبل GET فقط' }, 405);
        if (!authorizedHeaderOnly_(env, request)) return json({ ok:false, error:'استعمل x-kh-news-op-key في Header.' }, 403);
        return json(await khNCorrectionStatus_(env));
      }
      if (type === 'correction_reports') {
        if (request.method !== 'GET') return json({ ok:false, error:'correction_reports يقبل GET فقط' }, 405);
        if (!authorizedHeaderOnly_(env, request)) return json({ ok:false, error:'استعمل x-kh-news-op-key في Header.' }, 403);
        return json({ reports:(await jget(env, KH_CORR_REPORTS_KEY_, [])).slice(-30), liveUpdatesApplied:false });
      }
      if (type === 'correction_backup') {
        if (request.method !== 'POST') return json({ ok:false, error:'correction_backup يقبل POST فقط' }, 405);
        if (!authorizedHeaderOnly_(env, request)) return json({ ok:false, error:'استعمل x-kh-news-op-key في Header.' }, 403);
        let data = {}; try { data = await request.json(); } catch (e) { data = {}; }
        const key = String(data && data.backupKey || '');
        if (!key.startsWith('korova:rai:fact_correction:backup:')) return json({ ok:false, error:'backupKey غير صالح.' }, 400);
        const ns = kv(env);
        if (!ns || typeof ns.get !== 'function') return json({ ok:false, error:'KOROVA_NEWS KV binding غير متاح.' }, 503);
        const record = await ns.get(key, 'json');
        return record ? json({ ok:true, record:record }) : json({ ok:false, error:'نسخة التصحيح غير موجودة في KV.' }, 404);
      }
      if (type === 'correction_preview' || type === 'correction_run') {
        if (request.method !== 'POST') return json({ ok:false, error:type + ' يقبل POST فقط' }, 405);
        if (!authorizedHeaderOnly_(env, request)) return json({ ok:false, error:'استعمل x-kh-news-op-key في Header؛ لا ترسل السر في URL.' }, 403);
        let data = {}; try { data = await request.json(); } catch (e) { data = {}; }
        const apply = type === 'correction_run';
        const postId = String(data && data.postId || '').trim();
        if (!postId) return json({ ok:false, error:'correction_preview وcorrection_run يتطلبان postId صريحًا؛ لا تُفحص أول نتيجة تلقائيًا.' }, 400);
        const result = await khNCorrectPublishedBatch_(env, { apply:apply, postId:postId });
        return json(Object.assign({ correctionMode:apply ? 'authorized_direct_update' : 'preview_no_blogger_patch' }, result));
      }
      if (type === 'audit_status') return json({ enabled: KHN.ENABLE_AUDIT_CRON === true, dailyCap: KHN.AUDIT_MAX_PER_DAY,
        today: Number(await kvGet(env, khAuditDayKey_()) || 0), cursorPresent: !!(await kvGet(env, KH_AUDIT_CURSOR_KEY_)), liveUpdatesApplied: false });
      if (type === 'audit_reports') return json({ reports: (await jget(env, KH_AUDIT_REPORTS_KEY_, [])).slice(-30), liveUpdatesApplied: false });
      if (type === 'audit_run') {
        if (request.method !== 'POST') return json({ ok: false, error: 'audit_run يقبل POST فقط' }, 405);
        if (!authorizedHeaderOnly_(env, request)) return json({ ok: false, error: 'استخدم x-kh-news-op-key في Header؛ لا ترسل السر في URL.' }, 403);
        return json(await khNAuditPublishedBatch_(env));
      }
      if ((type === 'probe' || type === 'draft' || type === 'nvidia-test') && !authorized(env, url, request))
        return json({ ok: false, error: 'KH_NEWS_OP_KEY مطلوب في x-kh-news-op-key (أو ?key=)' }, 403);
      /* 📋 v7.1: قائمة المصادر المسموحة — قراءة وتعديل (محمي بمفتاح العمليات).
         ?type=domains                        ⇒ شوف القائمة الفعّالة
         ?type=domains_set&list=a.com,b.com   ⇒ بدّلها (تسري فورًا بلا redeploy) */
      if (type === 'domains' || type === 'domains_set') {
        if (!khNManageAuthorized_(env, request, url)) return json({ ok: false, error: 'توكن غير صالح: استعمل x-kh-news-op-key ولا ?token=' }, 403);
        if (type === 'domains') return json(await khNOfficialDomainsReport_(env));
        let list = String(url.searchParams.get('list') || '');
        if (!list && (request.method === 'POST')) {
          let d = {}; try { d = await request.json(); } catch (e) { d = {}; }
          list = String(d && (d.list || d.domains) || '');
        }
        if (!list) return json({ ok: false, error: 'مرّر ?list=domain1,domain2 أو JSON {list:"..."}' }, 400);
        return json(await khNOfficialDomainsSet_(env, list));
      }
      /* 🖼️ v7.17: غلاف كوروفا المولّد (SVG داخلي — بلا حقوق خارجية) */
      if (type === 'cover') {
        const t = String(url.searchParams.get('t') || 'أخبار كوروفا').slice(0, 90);
        const lb = String(url.searchParams.get('label') || 'أخبار').slice(0, 30);
        const d = String(url.searchParams.get('d') || new Date().toISOString().slice(0, 10));
        const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">' +
          '<rect width="1200" height="630" fill="#0d1420"/>' +
          '<circle cx="1050" cy="110" r="190" fill="#d1490f" opacity="0.16"/>' +
          '<circle cx="140" cy="560" r="230" fill="#2563a6" opacity="0.12"/>' +
          '<rect x="70" y="76" width="230" height="56" rx="28" fill="#d1490f"/>' +
          '<text x="185" y="113" font-family="Segoe UI, Tahoma, sans-serif" font-size="30" fill="#ffffff" text-anchor="middle">' + esc(lb) + '</text>' +
          '<text x="1130" y="112" font-family="Segoe UI, Tahoma, sans-serif" font-size="26" fill="#8fa3b8" text-anchor="end">' + esc(d) + '</text>' +
          '<text x="1130" y="340" font-family="Segoe UI, Tahoma, sans-serif" font-size="54" font-weight="700" fill="#ffffff" text-anchor="end">' + esc(t) + '</text>' +
          '<text x="1130" y="560" font-family="Segoe UI, Tahoma, sans-serif" font-size="30" fill="#e7aa20" text-anchor="end">KOROVA · كوروفا</text>' +
          '</svg>';
        return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=86400' } });
      }
      /* 🚀 v7.17: نشر مباشر بلا مكتب — محمي بمفتاح العمليات
         ?type=autopub&key=…          ⇒ انشر أقدم مسودة معلقة
         ?type=autopub&key=…&n=3      ⇒ انشر حتى 3
         ?type=autopub&key=…&dry=1    ⇒ عرض بلا نشر */
      if (type === 'autopub') {
        if (!authorized(env, url, request)) return json({ ok: false, error: 'KH_NEWS_OP_KEY مطلوب في x-kh-news-op-key (أو ?key=)' }, 403);
        const n = Math.max(1, Math.min(5, Number(url.searchParams.get('n') || '1') || 1));
        const dry = url.searchParams.get('dry') === '1';
        return json(await khAutopub_(env, n, dry));
      }
      /* 🚑 v7: فك الحبس بنداء واحد — محمي بمفتاح العمليات (Header فقط).
         ?type=unstick  ⇒ حرّر المرشحين المرفوضين لينًا + دورة نشر فورًا.
         ?type=stall    ⇒ تقرير فقط، بلا أي نشر (للتشخيص). */
      if (type === 'unstick' || type === 'stall') {
        if (request.method !== 'GET' && request.method !== 'POST') return json({ ok: false, error: type + ' يقبل GET أو POST' }, 405);
        if (!khNManageAuthorized_(env, request, url)) return json({ ok: false, error: 'توكن غير صالح: استعمل x-kh-news-op-key ولا ?token=' }, 403);
        if (type === 'stall') {
          const pickNow = await jget(env, K.pick, null);
          const arrNow = await jget(env, K.seen, []);
          const pendingNow = await khNPendingSiteMap_(env);
          const liveNow = await bloggerPublishedKeys(env);
          let held = 0, publishedKeys = 0;
          (Array.isArray(arrNow) ? arrNow : []).forEach(k => { if (khNKeyPublished_(k, liveNow, pendingNow)) publishedKeys++; else held++; });
          return json({ ok: true, seenTotal: (Array.isArray(arrNow) ? arrNow : []).length,
            seenPermanentPublished: publishedKeys, seenReleasable: held,
            sitePendingRecords: Object.keys(pendingNow).length,
            lastPublishAt: (pickNow && pickNow.at) || '', lastTitle: (pickNow && pickNow.title) || '',
            lastCycle: await jget(env, K.cycle, null), retryHours: seenRetryHours(env), stallHours: stallHours(env) });
        }
        return json(await khNUnstick_(env));
      }
      if (type === 'health') return json({ v: 'rai-news-nemotron-auto33-draft-bridge + hourly-latest-v7.23', ok: true, service: 'KOROVA NEWS NEMOTRON AUTO-30 (queue fix + Google News RSS)', source: sourceMode(env).name, kv: kvKind(env) === 'namespace', kvType: kvKind(env), kvErr: KV_ERR, kv_backend: env.VALKEY_URL ? 'valkey' : 'cf-kv', seenRetryHours: seenRetryHours(env), stallHours: stallHours(env), officialDomainsTotal: (await khNOfficialDomainsReport_(env)).total, officialDomainsExtra: (await khNOfficialDomainsReport_(env)).kvExtra,
      provider: llmProvider(env), gemini: !!env.GEMINI_API_KEY, groq: !!env.GROQ_API_KEY, nvidia: !!env.NVIDIA_API_KEY,
      model: llmProvider(env) === 'groq' ? String(env.KH_NEWS_GROQ_MODEL || KHN.GROQ_MODEL) : (llmProvider(env) === 'nvidia' ? String(env.KH_NEWS_NVIDIA_MODEL || NEMOTRON_MODEL_) : (env.KH_NEWS_MODEL || KHN.GEMINI_MODEL)),
      nvidiaCallCap: nvidiaCaps(env).cycle, nvidiaDailyCallCap: nvidiaCaps(env).day,
      nvKeyVault: !!String((await nvidiaKeyOf_(env)) || ''),
      /* 🧭 v7.7: متابعة الكتّاب + حالة الكتابة في KV */
      writerChain: { order: await khNChain_(env), ok: KHN_WRITER.ok, lastFallbackAt: KHN_WRITER.lastFallbackAt, lastErrors: KHN_WRITER.errs },
      verifyMode: String((env && env.KH_NEWS_VERIFY_MODE) || 'soft').toLowerCase().trim(),
      readerFetches: READER_USED_, readerOn: khNReaderOn_(env),
      kvWrites: { ok: KV_WRITES, failed: KV_WFAIL },
      seenPending: SEEN_DIRTY_, seenFlushes: SEEN_FLUSHES_,
      kvNote: KV_LIMIT_ ? 'سقف الكتابات اليومي (1000/يوم · Free) — الكتابة محبوسة، القراءة خدّامة ⇒ النشر كيكمل بلا تخزين الحالة' : (KV_ERR ? ('آخر خطأ KV: ' + KV_ERR + ' — الحدّ المجاني 1000 كتابة/اليوم') : 'كتابات KV مريڤلة'),
      kvLimit: KV_LIMIT_,
      gemKeys: gemKeys(env).length, tz: KH.TIMEZONE,
      lineup: luHealth_(env),
      profile: { build: String(env.KH_NEWS_PROFILE_OFF || '') === '1' ? 'off' : KHP.BUILD, everyHours: Math.round(pfGapMs(env) / 3600000), maxPerDay: pfMaxDay(env), last: await jget(env, PFK.last, null) },
      cronEnabled: KHN.ENABLE_CRON === true, auditCronEnabled: KHN.ENABLE_AUDIT_CRON === true,
      correctionCronEnabled: khNCorrectionCronEnabled_(env), oldCorrectionDailyCap: KHN.CORRECTION_MAX_PER_DAY,
      oldCorrectionsToday: Number(await kvGet(env, khNCorrectionDayKey_()) || 0),
      officialSourcesRequired: true, liveCorrectionsApplied: false, groqCallCap: groqCaps(env).cycle,
      maxPerDay: await dailyCap(env), publishLive: KH.PUBLISH_LIVE,
      draftOverride: String(env.KH_NEWS_DRAFT || '') === '1',
      publishMode: (KH.PUBLISH_LIVE && String(env.KH_NEWS_DRAFT || '') !== '1') ? 'live' : 'draft' });
      if (type === 'nvidia-test') {
        if (request.method !== 'POST') return json({ ok: false, error: 'nvidia-test يقبل POST فقط' }, 405);
        if (llmProvider(env) !== 'nvidia' || !(await nvidiaKeyOf_(env)))
          return json({ ok: false, error: 'اختر KH_NEWS_AI_PROVIDER=nvidia وأضف NVIDIA_API_KEY كـSecret' }, 400);
        let data = {};
        try { data = await request.json(); } catch (e) { data = {}; }
        const source = String((data && data.source) || '').trim();
        if (source.length < 80) return json({ ok: false, error: 'ألصق نص مصدر كافٍ (80 حرفًا على الأقل).' }, 400);
        if (source.length > 18000) return json({ ok: false, error: 'المصدر أطول من حد الاختبار (18000 حرف).' }, 413);
        NVIDIA_CYCLE = 0;
        try {
          const draft = await nvidiaRaw(env,
            'أنت محرر أخبار كرة قدم بالعربية. استخدم المصدر فقط. لا تخترع اسمًا أو نتيجة أو تاريخًا أو إحصائية. إذا لم يكف المصدر لخبر أمين من 300 كلمة، صرّح بذلك ولا تحشو.',
            'اكتب مسودة خبر عربية من المصدر التالي فقط. اطلب 300 كلمة عند كفاية المادة، وإلا اذكر أن المصدر غير كافٍ. لا تنشر ولا تستخدم معلومات خارجية.\n\nالمصدر:\n' + source,
            2048);
          await nvidiaFlush(env);
          return json({ ok: true, provider: 'nvidia', model: String(env.KH_NEWS_NVIDIA_MODEL || NEMOTRON_MODEL_), calls: 1, published: false, draft: draft });
        } catch (e) {
          await nvidiaFlush(env);
          return json({ ok: false, provider: 'nvidia', error: String((e && e.message) || e || 'NVIDIA request failed').slice(0, 260), published: false }, 502);
        }
      }
      /* ⚽ كابتير التشكيلات (منقول من Apps Script): ?type=lineup_capture · ?type=lineup_status */
      if (type === 'lineup_capture' || type === 'lineup_status') {
        if (!luTokenOk_(env, url, request))
          return json({ ok: false, error: 'توكن مطلوب: x-kh-news-op-key ولا ?token= (NVIDIA_VAULT_TOKEN / KH_NEWS_OP_KEY / LINEUP_ADMIN_KEY)' }, 403);
        if (type === 'lineup_status') return json(await luStatus_(env));
        return json(await luSweep_(env, ctx, { max: Number(url.searchParams.get('n')) || 0, manual: true, force: url.searchParams.get('force') === '1' }));
      }
      if (type === 'probe') return json(await probe(env));
      if (type === 'doctor') return json(await doctor(env));
      if (type === 'preview') return json(await preview(env, url.searchParams.get('all') === '1'));
      if (type === 'backlog') {
        const list = await fbPool(env);
        list.sort((a, b) => (Number(b.ts || 0) - Number(a.ts || 0)));   // الأحدث فوق
        return json({ source: fbBase(env), order: 'الأحدث أولاً', state: await jget(env, K.fbState, {}), pending: list.map(x => ({ id: x.fbId, title: x.title.slice(0, 70), date: x.dateLabel, age: ageLabel(x.ts), src: x.source })).slice(0, 25) });
      }
      if (type === 'draft') {
        if (!authorized(env, url, request)) return json({ ok: false, error: 'مفتاح التشغيل مرفوض — زيد KH_NEWS_OP_KEY في x-kh-news-op-key أو ?key=' }, 403);
        if (url.searchParams.get('exec') === '1' || url.searchParams.get('sync') === '1')
          return json(await runTick(env, ctx, { draft: true }));
        const rd = await khNKickAsync_(env, ctx, request, url, { draft: true });
        return json(rd.ok ? { ok: true, started: true, mode: 'async', draft: true, note: 'الكاتب كيكتب مسودة فوراء — شوف ?type=doctor.' } : rd, rd.ok ? 202 : 409);
      }
      if (type === 'run') {
        if (!authorized(env, url, request)) return json({ ok: false, error: 'مفتاح التشغيل مرفوض — زيد KH_NEWS_OP_KEY في x-kh-news-op-key أو ?key=' }, 403);
        /* 🛠️ v7.13: التنفيذ الفعلي (النداء الداخلي) — هادا اللي كينتظر الدورة كاملة. */
        if (url.searchParams.get('exec') === '1' || url.searchParams.get('sync') === '1') {
          if (TICK_ACTIVE) return json({ ok: false, error: 'كاينة دورة خدّامة (الكرون) — عاود من بعد بش ما يتكرّرش النشر' }, 409);
          return json(await runTick(env, ctx, { manual: true }));
        }
        /* 🛠️ v7.13: بلا انتظار — المتصفّح كان كيدور حتى 10 دقايق. دابا نرجّعو دغيا
           ونشغّلو الدورة فوراء (self-fetch + waitUntil). شوف ?type=doctor من بعد. */
        const r = await khNKickAsync_(env, ctx, request, url, { draft: false });
        return json(r.ok ? { ok: true, started: true, mode: 'async',
            note: 'الدورة راه كتخدم فوراء (بلا ما تستنّى). شوف ?type=doctor بعد 1–5 دقايق.',
            doctor: String(url.origin) + '/?type=doctor' } : r, r.ok ? 202 : 409);
      }
      if (type === 'retry') {
        if (!authorized(env, url, request)) return json({ ok: false, error: 'KH_NEWS_OP_KEY مطلوب في x-kh-news-op-key أو ?key=' }, 403);
        const a = await seenList(env), kept = a.filter(x => String(x).indexOf('fb:') !== 0);
        await jset(env, K.seen, kept); seenCacheReset_(); await kvDel(env, K.fbState);
        const wasFail = (await failInfo(env)).why.slice(0, 120);
        await kvDel(env, K.fail); await kvDel(env, K.gkeys);
        return json({ ok: true, cleared: a.length - kept.length, seen: kept.length,
          writerRest: 0, restCleared: !!wasFail, wasFail: wasFail });
      }
      if (type === 'pause' || type === 'resume') {
        if (!authorized(env, url, request)) return json({ ok: false, error: 'KH_NEWS_OP_KEY مطلوب في x-kh-news-op-key أو ?key=' }, 403);
        if (type === 'pause') await kvSet(env, K.paused, '1'); else await kvDel(env, K.paused);
        return json({ ok: true, paused: type === 'pause' });
      }
      /* 🧩 خط الملفات التعريفية (أندية/بطولات/قصص/منتخبات/لاعبون/مدربون) */
      if (type === 'profile_status') return json(await pfStatus(env));
      if (type === 'profile_queue') {
        if (!authorized(env, url, request)) return json({ ok: false, error: 'KH_NEWS_OP_KEY مطلوب في x-kh-news-op-key أو ?key=' }, 403);
        const q = await pfQueueGet(env);
        const nm = String(url.searchParams.get('q') || '');
        const list = q.map((x, i) => ({ i: i, n: x.n, k: x.k, s: x.s || 'بانتظار', t: x.t || '', w: x.w || '' }))
          .filter(x => !nm || x.n.indexOf(nm) >= 0);
        return json({ ok: true, total: q.length, shown: list.slice(0, 60) });
      }
      if (type === 'profile_seed') {
        if (!authorized(env, url, request)) return json({ ok: false, error: 'KH_NEWS_OP_KEY مطلوب في x-kh-news-op-key أو ?key=' }, 403);
        const add = String(url.searchParams.get('add') || '').trim();
        const kind = String(url.searchParams.get('kind') || '').trim();
        const act = String(url.searchParams.get('action') || url.searchParams.get('do') || '').trim();
        if (add) return json(await pfQueueAdd(env, add, kind || 'نادي', { requeue: url.searchParams.get('requeue') === '1' }));
        const seeded = await pfSeed(env, { reset: url.searchParams.get('reset') === '1' });
        let back = 0;
        if (act === 'requeue' || url.searchParams.get('requeue') === '1') back = await pfRequeue(env, Number(url.searchParams.get('n')) || 60);
        return json({ ok: true, seeded: seeded, requeued: back, queue: await pfQueueStats(env) });
      }
      if (type === 'profile_next' || type === 'profile_run') {
        if (!authorized(env, url, request)) return json({ ok: false, error: 'KH_NEWS_OP_KEY مطلوب في x-kh-news-op-key أو ?key=' }, 403);
        if (TICK_ACTIVE) return json({ ok: false, error: 'كاينة دورة أخبار خدّامة — عاود من بعد شوية' }, 409);
        return json(await pfTick(env, ctx, { manual: true, force: url.searchParams.get('force') === '1', draft: url.searchParams.get('draft') === '1' }));
      }
      return json({ ok: false, error: 'نوع ما نعرفوش: ' + type, endpoints: 'health · audit_status · audit_reports · audit_run · correction_status · correction_reports · correction_preview · correction_run · correction_backup · probe · doctor · preview · backlog · draft · run · retry · pause · resume · profile_status · profile_next · profile_seed · profile_queue' }, 404);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e || '').slice(0, 400) }, 500);
    }
  },

  /* Cron Trigger: */
  async scheduled(controller, env, ctx) {
    env = env || {};
    ctx = ctx || {};
    try { env.KH_NEWS_OFFICIAL_DOMAINS = String(env.KH_NEWS_OFFICIAL_DOMAINS || '') + ',' + String(await kvGet(env, OFFICIAL_DOMAINS_KV_) || ''); } catch (eOd) {}
    /* 🧠 v7.18: حارة التحليل التكتيكي — عداء منفصل (detached) ما يحجبش السيرفر */
    try {
      if (String(env.KT_TACTICS_AUTOPUB || '') === '1' && !TICK_KT_ACTIVE_) {
        const everyMin = Math.max(10, Number(env.KT_TACTICS_EVERY_MIN || 30));
        const nowMin = Math.floor(Date.now() / 60000);
        const lastKt = Number(await kvGet(env, 'kt:cron:last') || 0);
        if (nowMin - lastKt >= everyMin) {
          await kvSet(env, 'kt:cron:last', String(nowMin));
          TICK_KT_ACTIVE_ = true;
          const ktCp = await import('node:child_process');
          const ktPath = String(env.KT_RUNNER_PATH || '/app/tactics-runner.mjs');
          const ktCwd = String(env.KT_RUNNER_CWD || '/app');
          const ktEnv = Object.assign({}, process.env, { KT_LOG_FILE: String(env.KT_LOG_FILE || process.env.KT_LOG_FILE || '/app/data/tactics.log') });
          ktCp.execFile(process.execPath, [ktPath], { detached: true, stdio: 'ignore', env: ktEnv, cwd: ktCwd }, () => { TICK_KT_ACTIVE_ = false; });
          Logger.log('🧠 التحليل التكتيكي: انطلق العداء المنفصل ← ' + ktPath);
        }
      }
    } catch (eKt) { TICK_KT_ACTIVE_ = false; Logger.log('⚠️ حارة التحليل: ' + String((eKt && eKt.message) || eKt).slice(0, 160)); }
    if (KHN.ENABLE_CRON !== true) {
      Logger.log('⏸️ Cron النشر غير مفعّل في نسخة المراجعة المحلية.');
      if (KHN.ENABLE_AUDIT_CRON === true && !khNCorrectionCronEnabled_(env) && !TICK_ACTIVE) {
        TICK_ACTIVE = true;
        const auditOnly = Promise.resolve(khNAuditPublishedBatch_(env))
          .then(r => { Logger.log('🔎 تدقيق قديم قراءة فقط: ' + JSON.stringify({ audited: r.audited, reason: r.reason || (r.result && r.result.status), liveUpdateApplied: false })); return r; })
          .catch(e => { Logger.log('⚠️ فشل تدقيق المقالات القديمة: ' + String((e && e.message) || e).slice(0, 180)); return null; })
          .then(r => { TICK_ACTIVE = false; return r; }, e => { TICK_ACTIVE = false; throw e; });
        if (ctx.waitUntil) ctx.waitUntil(auditOnly); else await auditOnly;
      }
      if (khNCorrectionCronEnabled_(env)) {
        const correctionOnly = Promise.resolve(khNCorrectPublishedBatch_(env, { apply:true }))
          .then(r => { Logger.log('🛠️ تصحيح قديم بالـWorker: ' + JSON.stringify({ processed:r.processed, liveUpdatesApplied:r.liveUpdatesApplied, status:r.result && r.result.status })); return r; })
          .catch(e => { Logger.log('⚠️ فشل تصحيح المنشورات القديمة: ' + String((e && e.message) || e).slice(0, 180)); return null; });
        if (ctx.waitUntil) ctx.waitUntil(correctionOnly); else await correctionOnly;
      }
      return;
    }
    if (TICK_ACTIVE) return;                       /* نفس الـisolate: دورتان مع بعض = نشر مزدوج */
    TICK_ACTIVE = true;                            /* قبل أي await — باش يحمي بجد */
    /* 🛠️ v7.14: ما نمسحوش القفل (الحذف كيتحسب كتابة تانِي): القفل كيتجاهل وحدو بعد 8 دقايق. */
    const release = async () => { TICK_ACTIVE = false; };
    try {
      const busy = await kvGet(env, K.lock);
      if (busy && (Date.now() - Number(busy) < 8 * 60000)) { TICK_ACTIVE = false; return; }   /* isolate آخر يخدم */
      await kvSet(env, K.lock, String(Date.now()));
    } catch (e) { }
    const done = Promise.resolve(runTick(env, ctx, {}))
      .catch(e => { Logger.log('❌ دورة الكرون طاحت: ' + ((e && e.message) || e)); return null; })
      .then(async (r) => {
        release();
        try {
          const ap = await khAutopubAuto_(env);
          if (ap) Logger.log('🚀 autopub تلقائي: ' + JSON.stringify(ap).slice(0, 240));
        } catch (e) { Logger.log('⚠️ autopub تلقائي فشل: ' + String((e && e.message) || e).slice(0, 160)); }
        return r;
      }, release);
    if (ctx.waitUntil) ctx.waitUntil(done); else await done;
    if (KHN.ENABLE_AUDIT_CRON === true && !khNCorrectionCronEnabled_(env)) {
      const auditTask = Promise.resolve(khNAuditPublishedBatch_(env)).catch(e => { Logger.log('⚠️ التدقيق القديم: ' + String((e && e.message) || e).slice(0, 180)); return null; });
      if (ctx.waitUntil) ctx.waitUntil(auditTask); else { try { await auditTask; } catch (eAudit) {} }
    }
    if (false && khNCorrectionCronEnabled_(env)) {
      const correctionTask = Promise.resolve(khNCorrectPublishedBatch_(env, { apply:true }))
        .catch(e => { Logger.log('⚠️ تصحيح المقالات القديمة: ' + String((e && e.message) || e).slice(0, 180)); return null; });
      if (ctx.waitUntil) ctx.waitUntil(correctionTask); else { try { await correctionTask; } catch (eCorrection) {} }
    }

    /* 🧩 خط الملفات التعريفية: يخدم في الخلفية من بعد الأخبار (وحدة كل KH_NEWS_PROFILE_GAP_H سوايع) */
    try {
      const pfdone = Promise.resolve({skipped:true,reason:'mobile-bridge: profile auto-publishing disabled'})
        .catch(e => { Logger.log('⚠️ دورة الملفات طاحت: ' + ((e && e.message) || e)); return null; });
      if (ctx.waitUntil) ctx.waitUntil(pfdone); else { try { await pfdone; } catch (ePf) {} }
    } catch (ePf2) { Logger.log('⚠️ خط الملفات: ' + ((ePf2 && ePf2.message) || ePf2)); }
    /* ⚽ كابتير التشكيلات: يخدم في الخلفية (ما يوقّفش النشر). ?type=lineup_status للتشخيص */
    if (String(env.LINEUP_CAPTURE_ENABLED || '0') === '1') {
      const luop = Promise.resolve(luSweep_(env, ctx, {}))
        .catch(e => { Logger.log('⚠️ كابتير التشكيلات طاح: ' + ((e && e.message) || e)); return null; });
      if (ctx.waitUntil) ctx.waitUntil(luop); else { try { await luop; } catch (eLu) {} }
    }
  }
};


/* ═══ الدوال النقية: منقولة حرفيًا من راي.txt ═══ */
var KHN_QUERIES = [
  'المنتخب الجزائري when:3d',
  'محاربو الصحراء when:3d',
  'الاتحادية الجزائرية لكرة القدم when:7d',
  'الرابطة الجزائرية المحترفة when:5d',
  'بيان رسمي نادي كرة القدم when:2d',
  'رسميا تعاقد نادي كرة القدم when:2d',
  'نادي يعلن ضم لاعب when:2d',
  'فسخ عقد لاعب كرة القدم when:7d',
  'تمديد عقد لاعب when:7d',
  'صفقة انتقال لاعب الميركاتو when:2d',
  'إقالة مدرب فريق كرة القدم when:7d',
  'تعيين مدرب منتخب when:7d',
  'إصابة لاعب وغياب عن المباريات when:3d',
  'قائمة المستدعين للمنتخب when:3d',
  'لجنة الانضباط عقوبة كرة القدم when:7d',
  'احتجاج على التحكيم تقنية الفيديو when:7d',
  'انتخابات اتحاد الكرة when:14d',
  'ميزانية ديون نادي كرة القدم when:14d',
  'حقوق بث الدوري قناة ناقل when:14d',
  'استاد أشغال ملعب نادي when:14d',
  'قرعة دوري أبطال أفريقيا when:5d',
  'كأس أمم أفريقيا برنامج المباريات when:3d',
  'تأجيل مباراة قرار اللجنة when:7d',
  'المنتخب الجزائري النسوي when:14d',
  'كأس العالم للناشئين when:7d',
  'دوري أبطال أوروبا أخبار when:2d',
  'فيفا كاف بيان قرار when:7d'
];

var KHN_NEWS_MARKER_RX_ = new RegExp([
  'رسمي', 'رسمًا', 'رسميا', 'يعلن', 'تعلن', 'تُعلن', 'اعلن', 'أعلن', 'اعلان', 'إعلان', 'بيان', 'تأكيد', 'أكّد', 'أكد',
  'نشر', 'نشرت', 'كشف', 'كشفت', 'أوضح', 'بيّن', 'نفي', 'نفى', 'اتفاقية', 'بروتوكول', 'صادق',
  'تعاقد', 'انضم', 'انتقل', 'صفقة', 'ميركاتو', 'توقيع', 'امضاء', 'تمديد', 'تجديد عقد', 'فسخ', 'اعارة', 'إعارة',
  'يقترب', 'يريد', 'عرض رسمي', 'شرط جزائي', 'قيمة العقد', 'ضم', 'يضم', 'اتفق مع',
  'اقالة', 'إقالة', 'اقيل', 'استقال', 'تعيين', 'عيّن', 'عينه', 'مدرب جديد', 'طاقم فني', 'مدير فني', 'مدير رياضي',
  'اصابة', 'إصابة', 'اصيب', 'تعرض', 'غياب', 'سيغيب', 'يغيب', 'عملية', 'جراحة', 'تعافي', 'جاهزية',
  'قائمة', 'المستدعون', 'استدعاء', 'استدعاه',
  'عقوبة', 'توقيف', 'ايقاف', 'إيقاف', 'غرامة', 'انضباط', 'احتجاج', 'تظلم', 'اعتراض', 'قرار', 'لجنة', 'تحقيق', 'قضية',
  'تقنية الفيديو', 'VAR',
  'انتخابات', 'ترشح', 'جمعية عمومية', 'ميزانية', 'ديون', 'عجز', 'حسابات', 'استحواذ', 'شراء النادي', 'رعاية', 'راعي',
  'حقوق بث', 'نقل تلفزيوني',
  'قرعة', 'جدول المباريات', 'موعد المباراة', 'تاجيل', 'تأجيل', 'تقديم مباراة', 'ملعب محايد', 'تغيير ملعب',
  'نسوي', 'السيدات', 'سيدات', 'الناشئين', 'ناشئين', 'الأولمبي', 'الاولمبي', 'أولمبياد', 'اولمبياد',
  'قصة', 'حكاية', 'حوار', 'مقابلة', 'تقرير', 'وثائقي', 'اعتزال', 'وداعية', 'تكريم', 'وفاة', 'رحيل', 'تشييع',
  'صرّح', 'صرح', 'تصريحات'
].join('|'), 'i');

var KHN_SCORE_RX_ = /(?:^|[^\d])\d{1,2}\s*[-–:—]\s*\d{1,2}(?:\s*[-–:—]\s*\d{1,2})?(?:\s*(?:بنتيجة|بركلات|ركلات الترجيح|بضربات))?(?:$|[^\d])/;

var KHN_RESULT_RX_ = new RegExp([
  'تعادل', 'تعادلات', 'فاز', 'فوز', 'انتصر', 'تغلب', 'تغلّب', 'سحق', 'اكتسح', 'خسر', 'خسارة', 'هزيمة', 'هدف قاتل',
  'ثنائية', 'ثلاثية', 'رباعية', 'هاتريك', 'ملخص', 'اهداف', 'أهداف', 'شاهد', 'بث مباشر', 'مباشر', 'تغطية مباشرة',
  'جدول الترتيب', 'الترتيب', 'الصدارة', 'الوصافة', 'نقاط', 'فارق الأهداف', 'الجولة', 'الدور', 'قبل النهائي',
  'ربع النهائي', 'نصف النهائي', 'النهائي', 'موقعة', 'قمة نارية', 'مباراة مثيرة', 'يستقبل', 'يستضيف', 'يواجه',
  'المواجهة', 'اللقاء', 'الديربي', 'الكلاسيكو', 'النتيجة', 'النتائج', 'تأهل', 'خطف', 'اقتلع', 'قلب الطاولة', 'انتهت'
].join('|'), 'i');

var KHN_JUNK_RX_ = new RegExp([
  'شاهد فيديو', 'بالفيديو', 'فيديو:', 'صور:', 'برمجة', 'القناة الناقلة', 'بث مباشر', 'أبراج', 'حظك اليوم',
  'يانصيب', 'رهان', 'مراهنات', 'casino', 'كازينو', 'نتائج البكالوريا', 'نتائج الشهادة', 'وظائف', 'توظيف',
  'أسعار اليوم', 'يوتيوب', 'تيك توك', 'انستغرام', 'واتساب', 'ملخص كامل', 'مجانية', 'تحميل'
].join('|'), 'i');

var KHN_KINDS = [
  { kind: 'official', label: 'إعلان رسمي', weight: 100, rx: /رسمي|رسمًا|رسميا|يعلن|تُعلن|اعلن|أعلن|بيان|تأكيد|أكّد|اتفاقية|بروتوكول|مجلس الإدارة|جمعية عمومية/ },
  { kind: 'transfer', label: 'ميركاتو وصفقات', weight: 96, rx: /صفقة|ميركاتو|انتقال|تعاقد|انضم|يقترب|شرط جزائي|تمديد|تجديد عقد|فسخ|اعارة|إعارة|امضاء|ضمّ|ضم / },
  { kind: 'coach', label: 'مدربون وأطقم', weight: 92, rx: /مدرب|اقالة|إقالة|اقيل|استقال|تعيين|عيّن|طاقم فني|مدير فني|مدير رياضي/ },
  { kind: 'discipline', label: 'انضباط وقرارات', weight: 90, rx: /عقوبة|توقيف|ايقاف|إيقاف|غرامة|انضباط|احتجاج|تظلم|اعتراض|لجنة|قرار|تحقيق|قضية|VAR|تقنية الفيديو/ },
  { kind: 'squad', label: 'إصابات وقوائم', weight: 86, rx: /اصابة|إصابة|اصيب|تعرض|غياب|سيغيب|قائمة|المستدعون|استدعاء|تعافي|عملية|جراحة|جاهزية/ },
  { kind: 'institution', label: 'اتحادات وأندية', weight: 82, rx: /اتحاد|اتحادية|الفاف|الرابطة|فيفا|كاف|يويفا|انتخابات|ترشح|رئيس|ميزانية|ديون|عجز|استحواذ|رعاية|استاد|حقوق بث/ },
  { kind: 'national', label: 'المنتخب الوطني', weight: 80, rx: /المنتخب|الخضر|محاربو الصحراء|الوطني|معسكر|تصفيات/ },
  { kind: 'competition', label: 'بطولات ومواقيت', weight: 74, rx: /قرعة|جدول المباريات|موعد|تأجيل|تاجيل|تقديم مباراة|نقل تلفزيوني|برنامج|ملعب محايد/ },
  { kind: 'story', label: 'قصص وتحقيقات', weight: 66, rx: /قصة|حكاية|حوار|مقابلة|تقرير|وثائقي|ذكرى|اعتزال|وداعية|تكريم|رحيل/ },
  { kind: 'youth', label: 'فئات شابة ونسوي', weight: 62, rx: /نسوي|السيدات|الناشئين|الأولمبي|مواليد|موهبة|تحت 20|تحت 17/ }
];

/* 🛠️ v7.12: قائمة **صلبة** — عنف/حرب/كراهية حقيقية ⇒ ترفض دايمًا. */
var KH_UNSAFE_ = [
  'قتل', 'مقتل', 'اغتيال', 'ذبح', 'مجزرة', 'انفجار', 'إرهاب', 'تعذيب',
  'كراهية', 'عنصري', 'إبادة'
];
/* 🛠️ v7.12: قائمة **ناعمة** — كلمات عادية فالرياضة («تهديدات بفصل المدرب»،
   «قصف المرمى بثلاثية»). كترفض غير إلا كانت بلا عبارة رياضية معروفة فالسياق.
   علاش؟ دورة 16 أكتوبر 12:49Z ضاعت كاملة بسبب «تهديدات بفصل جيسوس». */
var KH_UNSAFE_SOFT_ = [
  { w: 'تهديد', rx: /تهديد(?:ات|ين|ًا|اً)?\s*(?:ب|و)?\s*(?:ال)?(?:فصل|إقالة|اقالة|استقالة|رحيل|مقاطعة|انسحاب|ترك|فسخ|إضراب|اضراب|تجميد|خصم|شكوى|تظلم|لجوء|اجراءات|إجراءات|عقوبات|بيع|تعليق|مغادرة|تسريح|انتقال)/ },
  { w: 'وعيد',   rx: /وعيد(?:ات)?\s*(?:ب|و)?\s*(?:ال)?(?:فصل|إقالة|اقالة|استقالة|رحيل|مقاطعة|انسحاب|ترك)/ },
  { w: 'قصف',    rx: /قصف\s*(?:ال)?(?:مرمى|شباك|شبكة|دفاع|خط|حراسة|منطقة|حارس|الفريق)/ },
  { w: 'دمار',   rx: /دمار\s*(?:ال)?(?:دفاع|خط|منطقة|معنويات)/ }
];

function khPlain_(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/&[^;\s]+;/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

function khArabicRatio_(text) {
  var ar = (String(text || '').match(/[\u0600-\u06FF]/g) || []).length;
  var la = (String(text || '').match(/[A-Za-z]/g) || []).length;
  return (ar + la) ? ar / (ar + la) : 0;
}

function khNorm_(s) {
  return String(s || '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[ؤئ]/g, 'ء')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ').trim().toLowerCase();
}

function khKey_(name) {
  var t = khNorm_(name).replace(/^ال/, '').replace(/\s+/g, '');
  return t ? t.slice(0, 60) : '';
}

function khNumbersIn_(text) {
  var m = String(text || '').match(/\d+/g) || [];
  var set = {};
  m.forEach(function (x) { set[x] = true; });
  return set;
}

function khSafe_(text) {
  var t = String(text || '');
  for (var i = 0; i < KH_UNSAFE_.length; i++) {
    if (t.indexOf(KH_UNSAFE_[i]) >= 0) return { ok: false, reason: 'مصطلح خطر للنشر: ' + KH_UNSAFE_[i] };
  }
  /* 🛠️ v7.12: الناعمة كترفض غير إلا كان كل ظهور ديالها بلا سياق رياضي مسموح
     (مهما كان عدد الظهورات). */
  for (var j = 0; j < KH_UNSAFE_SOFT_.length; j++) {
    var sw = KH_UNSAFE_SOFT_[j], dp = 0, bad = false;
    while ((dp = t.indexOf(sw.w, dp)) >= 0) {
      var win = t.slice(Math.max(0, dp - 4), Math.min(t.length, dp + 44));
      if (!sw.rx.test(win)) { bad = true; break; }
      dp += sw.w.length;
    }
    if (bad) return { ok: false, reason: 'مصطلح خطر للنشر: ' + sw.w };
  }
  return { ok: true };
}

function khWordCount_(html) {
  var t = khPlain_(html);
  return t ? t.split(/\s+/).length : 0;
}

function khAttr_(s) { return khEsc_(s); }

function khNHost_(u) {
  var m = String(u || '').match(/^https?:\/\/([^/:?#]+)/i);
  return m ? String(m[1]).toLowerCase().replace(/^www\./, '') : '';
}

function khNText_(t) {
  return ' ' + String(t == null ? '' : t).replace(/[\u0640]/g, '').replace(/\s+/g, ' ').trim() + ' ';
}

function khNIsResult_(text) {
  var t = khNText_(text);
  if (t.trim().length < 5) return true;
  if (KHN_NEWS_MARKER_RX_.test(t)) return false;
  if (KHN_SCORE_RX_.test(t)) return true;
  return KHN_RESULT_RX_.test(t);
}

function khNIsJunk_(text) {
  var s = String(text || '').trim();
  if (s.length < 20) return true;
  return KHN_JUNK_RX_.test(s);
}

function khNClassify_(title, extra) {
  var head = khNText_(title);
  var both = head + khNText_(extra || '');
  if (khNIsJunk_(both)) return { kind: 'junk', label: 'مرفوض', weight: -1 };
  if (khNIsResult_(head)) return { kind: 'result', label: 'نتيجة مباراة', weight: 5 };
  var best = null;
  for (var i = 0; i < KHN_KINDS.length; i++) {
    var k = KHN_KINDS[i];
    if (!k.rx.test(both)) continue;
    if (!best || k.weight > best.weight) best = k;
  }
  if (best) return { kind: best.kind, label: best.label, weight: best.weight };
  return { kind: 'general', label: 'خبر رياضي', weight: 34 };
}

function khNStripBrand_(title) {
  var brands = ['النهار', 'الشروق', 'الخبر', 'المساء', 'الهداف', 'كووورة', 'في الجول', 'يلا كورة', 'سكاي نيوز عربية',
    'سكاي نيوز', 'الشرق الأوسط', 'هسبريس', 'العربية نت', 'الجزيرة نت', 'فرانس24', 'روسيا اليوم', 'CNN عربي',
    'بي ان سبورت', 'بي إن سبورت', 'رويترز', 'أ ف ب', 'AFP', 'Reuters', 'BBC', 'ESPN', 'Goal', 'FilGoal', 'ماركا',
    'موندو ديبورتيفو', 'سبورت 360', 'FIFA', 'UEFA'];
  var t = String(title || '').trim(), original = t;
  for (var pass = 0; pass < 3; pass++) {
    var m = t.match(/^([\s\S]+?)\s*[-–—|]\s*([^-–—|]{2,45})$/);
    if (!m) break;
    var tail = m[2].trim().replace(/[.\s]+$/, '');
    var hit = false;
    for (var i = 0; i < brands.length; i++) { if (tail.toLowerCase() === brands[i].toLowerCase()) { hit = true; break; } }
    if (!hit) break;
    t = m[1].trim();
  }
  return t || original;
}

function khNPhraseRun_(sourceText, genText) {
  var a = khNorm_(sourceText).split(/\s+/).filter(function (x) { return x.length > 2; });
  var b = khNorm_(genText).split(/\s+/).filter(function (x) { return x.length > 2; });
  if (!a.length || !b.length) return 0;
  var pos = {};
  b.forEach(function (w, i) { (pos[w] = pos[w] || []).push(i); });
  var best = 0;
  for (var i = 0; i < a.length; i++) {
    var where = pos[a[i]];
    if (!where) continue;
    for (var q = 0; q < where.length; q++) {
      var run = 1, j = i + 1, p = where[q] + 1;
      while (j < a.length && p < b.length && a[j] === b[p]) { run++; j++; p++; }
      if (run > best) best = run;
    }
  }
  return best;
}

function khNAllowedNumbers_(src) {
  /* لا نضيف السنة الحالية أو أرقامًا عامة: الرقم مسموح فقط إذا ظهر في المصدر الرسمي. */
  return khNumbersIn_(khDig_(src));
}

function khNJson_(raw) {
  var s = String(raw || '').replace(/```json/gi, '').replace(/```/g, '').trim();
  var a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
}

function khNGarbled_(t) {
  var toks = String(t == null ? '' : t).split(/\s+/);
  var ALLOW = /^(VAR|UEFA|FIFA|BBC|CNN|RT|GOAL|OPTA|MLS|LALIGA|SERIEA)$/i;
  var bad = 0;
  for (var i = 0; i < toks.length; i++) {
    var w = String(toks[i]).replace(/[^\u0600-\u06FFA-Za-z0-9]/g, '');
    if (!w || !/[\u0600-\u06FF]/.test(w) || !/[A-Za-z]{3,}/.test(w)) continue;
    if (ALLOW.test(w.replace(/[\u0600-\u06FF0-9]/g, ''))) continue;
    bad++;
  }
  return bad;
}

/* ✂️ v7.10 — قطع العنوان عند **كلمة كاملة** (بلا ما نقطعو كلمة فنصّها).
   الهدف: title tag تاع الصفحة = «Korova: » + العنوان ⇒ يبقى تحت 70 حرف. */
function khNFitTitle_(s, env) {
  const max = Math.max(22, Number((env && env.KH_NEWS_TITLE_MAX) || KHN.TITLE_MAX) || 60);
  let t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  t = t.slice(0, max).trim();
  const cut = t.lastIndexOf(' ');
  if (cut >= Math.floor(max * 0.6)) t = t.slice(0, cut).trim();
  return t.replace(/[،,؛;:\-–—]+$/, '').trim();
}
function khNTitleOk_(t) {
  var s = String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
  if (s.length < 22 || s.length > KHN.TITLE_MAX) return false;
  if (khNGarbled_(s) > Math.max(0, Number(KHN.FB_MAX_GARBLED || 0))) return false;
  if (KHN_SCORE_RX_.test(' ' + s + ' ')) return false;
  if (/تعادل|فاز|خسر|هزيمة|ملخص|أهداف|اهداف|ثنائية|هاتريك|جدول الترتيب/i.test(s)) return false;
  if (/تحليل|تكتيك/.test(s)) return false;          /* القالب يستبعد العناوين التحليلية من شريط الأخبار */
  if (/[<>]|https?:|&amp;|\|/.test(s)) return false;
  if (khArabicRatio_(s) < KHN.ARABIC_MIN) return false;
  return true;
}

function khNLocalTitle_(item, ledger) {
  var lead = {
    official: 'تطوّر رسمي في', transfer: 'حركة في سوق الانتقالات حول', coach: 'تغيير على المستوى الفني داخل',
    discipline: 'قرار جديد يهمّ', squad: 'مستجد في ملف الجاهزية داخل', institution: 'مستجد إداري في',
    national: 'جديد المنتخب الوطني:', competition: 'تعديل في برنامج المنافسة:', story: 'قصة من كواليس الكرة:',
    youth: 'مستجد في الفئات الشابة:', general: 'خبر رياضي:', result: 'محطة في الرابطة:'
  }[String(item.newsKind || 'general')] || 'خبر رياضي:';
  var subject = String((ledger && ledger.entity) || khNStripBrand_(item.title)).replace(/\s+/g, ' ').trim();
  subject = subject.slice(0, 52);
  var t = lead + ' ' + subject;
  if (t.length < 22) t = t + ' — تفاصيل ومستجدات داخل البطولة';
  t = t.replace(/النتائج|نتيجة مباراة/g, 'المحطة');
  return khNFitTitle_(t, null);
}

function khNHtml_(art) {
  var lines = String(art.body || '').split(/\n{2,}/);
  var blocks = [];
  for (var i = 0; i < lines.length; i++) {
    var ln = String(lines[i] || '').trim();
    if (!ln) continue;
    if (/^##\s+/.test(ln)) blocks.push('<h2>' + khEsc_(ln.replace(/^##\s+/, '').trim()) + '</h2>');
    else blocks.push('<p>' + khEsc_(ln.replace(/\n+/g, ' ').trim()) + '</p>');
  }
  var rows = art.facts.map(function (f) {
    return '<tr><td>' + khEsc_(f.label) + '</td><td>' + khEsc_(f.value) + '</td></tr>';
  }).join('');
  var stamp = Utilities.formatDate(new Date(), KH.TIMEZONE, 'yyyy-MM-dd');
  var sourceUrl = String(art.sourceUrl || '').trim();
  var sourceHost = String(art.sourceHost || khNSourceHost_(sourceUrl) || '').trim();
  var sourceMarker = sourceUrl ? '<!-- KOROVA_OFFICIAL_SOURCE_V1;KOROVA_OFFICIAL_SOURCE_URL:' + encodeURIComponent(sourceUrl) + ' -->' : '';
  var sourceBlock = '<section class=\"kh-source\"><h2>تحرير كوروفا الأصلي</h2><p>مادة من إنتاج تحرير كوروفا؛ بُنيت وقائعها وصيغت أصلًا، وجرت مطابقتها مقابل مصادر رسمية قبل النشر.</p></section>';

  var publishedAt = Date.parse(String(art.datePublished || '')) ? new Date(art.datePublished).toISOString() : new Date().toISOString();
  var modifiedAt = Date.parse(String(art.dateModified || '')) ? new Date(art.dateModified).toISOString() : new Date().toISOString();

  var css = '<style>' +
    '.kh-lead{margin:0 0 14px}.kh-lead strong{color:#2563a6}' +
    '.kh-tbl{width:100%;border-collapse:collapse;font-size:15px;margin:10px 0 18px}' +
    '.kh-tbl th,.kh-tbl td{border:1px solid #334;padding:8px;text-align:right}' +
    '.kh-tbl th{background:#101c2a;color:#fff}' +
    '.khn-badge{display:inline-block;padding:6px 12px;border-radius:999px;background:#d1490f;color:#fff;font-size:13px;margin:0 0 12px}' +
    '.kh-fig{margin:14px 0}.kh-fig figcaption{font-size:12px;color:#667;margin-top:6px}' +
    '.kh-author{margin-top:22px;padding:14px;border:1px solid #22303f;border-radius:12px;background:#0f1620;font-size:14px}' +
    '.kh-author p{margin:4px 0}.kh-note{color:#8a97a6}.kh-source{margin:18px 0;padding:12px;border:1px solid #445;border-radius:10px}.kh-source a{color:#e7aa20;text-decoration:underline}' +
    '</style>';

  var jsonld = '<script type="application/ld+json">' + JSON.stringify({
    '@context': 'https://schema.org', '@type': 'NewsArticle',
    headline: String(art.title).slice(0, 110), description: String(art.desc).slice(0, 150),
    articleSection: KHN.LABEL, keywords: art.keywords.join(', '),
    datePublished: publishedAt, dateModified: modifiedAt,
    author: { '@type': 'Organization', name: 'كوروفا' },
    publisher: { '@type': 'Organization', name: 'كوروفا' },
    mainEntityOfPage: KH.SITE_URL
  }) + '</script>';

  var html = '<article class="kh-art" dir="rtl">' + css + jsonld + KHN.MARKER + sourceMarker + '\n' +
    '<p class="khn-badge">' + khEsc_(art.kindLabel || 'خبر رياضي') + '</p>\n' +
    '<p class="kh-lead"><strong>' + khEsc_(art.entity) + ' · ' + khEsc_(KHN.LABEL) + '</strong></p>\n' +
    blocks.join('\n') + '\n' +
    '<h2>دفتر ما تحقّقنا منه</h2>\n' +
    '<table class="kh-tbl"><tr><th>البند</th><th>المعلومة المؤكدة</th></tr>' + rows + '</table>\n' +
    sourceBlock + art.imageBlock +
    '<div class="kh-author"><p><strong>إعداد وتحرير:</strong> فريق كوروفا — قسم المتابعة الإخبارية.</p>' +
    '<p><strong>تاريخ التحقق:</strong> ' + stamp + ' · روجعت الوقائع مقابل الصفحة الرسمية المرتبطة أدناه؛ الإشارة الآلية ليست ضمانًا معصومًا من الخطأ.</p>' +
    '<p class="kh-note">ما لم نستطع التحقق منه لم يُذكر. للمتابعة اليومية لأخبار المنتخب والبطولات تصفّح قسم «' + khEsc_(KHN.LABEL) + '» في كوروفا.</p></div>' +
    '</article>';
  return html;
}

/* v7.8: نفس الحارس، بأرضيات قابلة للتعديل (المسار العادي = KHN). */
function khNCheckEx_(art, floors) {
  var F = floors || {};
  var minWords = Number(F.words) || KHN.MIN_WORDS;
  var minHead = (F.headings === undefined ? KHN.MIN_HEADINGS : Number(F.headings));
  var minPar = (F.paragraphs === undefined ? KHN.MIN_PARAGRAPHS : Number(F.paragraphs));
  var html = String(art.html || '');
  var text = khPlain_(html);
  var words = text ? text.split(/\s+/).length : 0;
  var headings = (html.match(/<h[23]\b/gi) || []).length;
  var paragraphs = (html.match(/<p\b/gi) || []).length;
  var links = (html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<img\b[^>]*>/gi, ' ').match(/https?:\/\/[^\s"'<>]+/gi) || []).length;
  var imgs = (html.match(/<img\b/gi) || []).length;

  if (!/^https:\/\//i.test(String(art.sourceUrl || '')) || !art.sourceHost) return { ok: false, reason: 'رابط المصدر الرسمي مفقود أو غير صالح.' };
  if (!khNTitleOk_(art.title)) return { ok: false, reason: 'العنوان ماشي خبر نظيف (رقم نتيجة/طول/عربية).' };
  if (words < minWords) return { ok: false, reason: 'الكلمات ' + words + ' تحت ' + minWords + '.' };
  if (headings < minHead) return { ok: false, reason: 'عناوين فرعية ناقصة (' + headings + '/' + minHead + ').' };
  if (paragraphs < minPar) return { ok: false, reason: 'فقرات ناقصة (' + paragraphs + '/' + minPar + ').' };
  if (links > KHN.MAX_LINKS) return { ok: false, reason: 'روابط خارجية (' + links + ') مسموح ' + KHN.MAX_LINKS + '.' };
  if (imgs > KHN.MAX_IMAGES) return { ok: false, reason: 'صور كثيرة (' + imgs + ').' };
  if (khArabicRatio_(text) < KHN.ARABIC_MIN) return { ok: false, reason: 'نسبة العربية ' + Math.round(khArabicRatio_(text) * 100) + '%.' };
  var copy = khNPhraseRun_(art.srcText, text);
  if (copy > KHN.MAX_PHRASE_COPY) return { ok: false, reason: 'نسخ حرفي من المصدر (' + copy + ' كلمة متتابعة).' };
  var allowed = khNAllowedNumbers_(art.srcText), unknown = [];
  var factText = String(art.title || '') + ' ' + String(art.body || '') + ' ' +
    (art.facts || []).map(function (f) { return String(f && f.value || ''); }).join(' ');
  var nums = khNumbersIn_(khDig_(factText));
  for (var n in nums) { if (!allowed[n] && unknown.indexOf(n) < 0) unknown.push(n); }
  if (unknown.length > Math.max(0, Number(KHN.MAX_UNKNOWN_NUMBERS || 0))) {
    return { ok: false, reason: 'أرقام ما تثبتش فالسند: ' + unknown.slice(0, 5).join('، ') };
  }
  var safe = khSafe_(text);
  if (!safe.ok) return safe;
  return { ok: true, words: words, headings: headings, paragraphs: paragraphs, images: imgs, copyRun: copy };
}
function khNCheck_(art) { return khNCheckEx_(art, null); }
/* أرضيات المقال المنقّى من الجمل غير المسندة (المضمون كامل مسند، الحجم أصغر). */
function khNCheckPruned_(env, art) {
  return khNCheckEx_(art, {
    words: Math.max(60, Number((env && env.KH_NEWS_MIN_WORDS_VERIFIED) || 140)),
    headings: Math.max(0, Number((env && env.KH_NEWS_MIN_HEADINGS_VERIFIED) || 0)),
    paragraphs: Math.max(1, Number((env && env.KH_NEWS_MIN_PARAGRAPHS_VERIFIED) || 2))
  });
}

function khEsc_(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
