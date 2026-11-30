/* tactics-engine.mjs — محرك التحليل التكتيكي على Render (مبني من النسخة المصلّحة v7.16-fix) */
import { UrlFetchApp, Utilities, Logger, PropertiesService, CacheService, ScriptApp, Session } from './tactics-compat.mjs';

var CONFIG = {
  BLOG_ID: '5853455550669758392',
  SHEET_URL: 'https://docs.google.com/spreadsheets/d/15gPDtqnlbLIrMAbHSOgOnKDOQRPfP7ez-2NX_5XmIjc/edit',
  SHEET_NAME: 'المقالات',
  QUEUE_NAME: 'الطابور',

  PUBLISH_LIVE: true,          // ينشر فقط المحتوى الذي اجتاز الحارس
  AUTO_PUBLISH_DRAFTS: true,   // ما ننشروش حتى مسودة وحدها
  AUTO_GENERATE: false,     /* 🛑 مقفول نهائيًا: التوليد من ويكيبيديا/RSS حرفيًا
                                 هو اللي جاب رفض AdSense («Scraped content»).
                                 النشر الحي يبقى غير للمحتوى المبني من بياناتنا. */
  AUTO_GENERATE_WAS: true,  /* 🛑
                                 testKorovaAiWriterNoUI() و previewNewsArticle()/
                                 previewTournamentArticle() وتتأكد أن الكاتب الآلي
                                 (Gemini) يخدم ونسبة التشابه مع المصدر منخفضة.
                                 المحتوى دابا ما يتبنّاش من ويكيبيديا/RSS حرفيًا —
                                 كوروفا AI هو لي يكتب النص الأصلي، وهاد الدوال
                                 تتحقق بعدها من التشابه والأرقام قبل ما تسمح بالنشر. */
  MAX_PER_RUN: 1,             // المقالات الدائمة: واحد فقط في الدورة
  MAX_PER_DAY: 15,             // 0 = بلا حد يومي
  // لا يتفعل إلا يدوياً بـ enableTestModeToday() وينتهي وحده مع نهاية اليوم.
  TEST_MAX_PER_RUN: 5,
  TEST_MAX_PER_DAY: 30,
  TRIGGER_HOURS: 6,          // احتياط: المقالات غير الإخبارية كل 6 ساعات
  MIN_WORDS: 800,
  MIN_WORDS_NEWS: 600,   // مقالات الأخبار أقصر من الملفات التعريفية
  MIN_WORDS_STORY: 800,  // 📏 قصص/تواريخ: 800+ كلمة كيما طلب الزائر
  MAX_LABELS: 5,
  MAX_IMAGES: 3,
  SEO_MAX_DESC: 144,
  TIMEZONE: 'Africa/Algiers',

  // صور مختلفة داخل جسم المقال، وليست صورة مكررة في المقدمة.
  INCLUDE_IMAGE: true,

  /* ───────── 🧠 كاتب كوروفا الأصلي (Gemini) — يكتب، ما ينسخش ─────────
     المصادر (ويكيبيديا/RSS) تُستعمل فقط لاستخراج حقائق (أسماء/أرقام/تواريخ)
     والتحقق من صحتها. الكتابة الفعلية بأسلوب كوروفا الخاص عبر Gemini،
     وبعدها حارس آلي يرفض أي نص يتشابه كثير مع المصدر أو فيه رقم ما
     تثبتش وجوده في المصدر. المفتاح لا يوضع هنا: أضفه في
     Project Settings → Script Properties باسم GEMINI_API_KEY. */
  GEMINI_MODEL: 'gemini-3.8-flash',
  /* 🔀 المزوّد الافتراضي: 'nvidia' (Nemotron على integrate.api.nvidia.com) أو
     'gemini'. يُقرأ من Script Properties باسم KOROVA_AI_PROVIDER وهو اللي
     يتقدّم. شغّل korovaNvidiaSetup() باش الكاتب يتحوّل لـNVIDIA، ومعه الحارس
     اللي يجدّد المفتاح وحدو (بركة مفاتيح + تنبيهات قبل الانتهاء). */
  /* لا تُعتمد نتائج البحث آليًا؛ كل صف يحتاج مراجعة بشرية للمصدر. */
  KOROVA_FACTS_AUTO_VERIFY: false,
  /* 🗓️ صيانة شهرية (korovaSetupMonthlyFactsRefresh): كي تتغيّر حقائق موثقة
     لكيان عندو مقال منشور (لقب جديد مثلًا)، نضيف/نبدّل فقرة "آخر تحديث"
     قصيرة فآخر ذاك المقال تلقائيًا (نفس حراس التشابه/الأرقام، بلا ما نلمس
     باقي المقال). بدّلها false إذا تفضّل مراجعة يدوية من ورقة
     «تحديثات الحقائق KOROVA» بدل التحديث المباشر. */
  KOROVA_AUTO_UPDATE_PUBLISHED: true,
  /* 🗑️ repairLatestCleanArticles(): شحال من محاولة فاشلة متتالية (عبر تشغيلات
     مختلفة، محفوظة فـScript Properties) قبل ما نحذفو المقال نهائيًا من Blogger.
     2 = بعد ثاني فشل متتالي (ماشي من أول مرة، تفاديًا لحذف بسبب عطل API مؤقت). */
  REPAIR_DELETE_AFTER_FAILS: 2,
  AI_MAX_OVERLAP_PCT: 20,     /* تشابه حرفي ≥ هذا مع المصدر = رفض النشر */
  AI_MIN_FACT_HITS_PCT: 100   /* % الأرقام/السنوات في النص لازم تكون موجودة بالمصدر */
};
var KOROVA_RELAY_SECRET = 'ضع_هنا_رمزا_سريا_طويلا_مثل_Kv9xLm2Qz7W';
var TELEGRAM_CFG = {
  CHAT: '@korovasport',
  MAX_CAPTION: 1000
};
var KOROVA_AI_ = {
  DEFAULT_PROVIDER: 'nvidia',
  NVIDIA_URL: 'https://integrate.api.nvidia.com/v1/chat/completions',
  NVIDIA_MODELS_URL: 'https://integrate.api.nvidia.com/v1/models',
  /* سلسلة الموديلات: الأول هو الأساسي، والباقي احتياطي عند الازدحام/العطل. */
  MODELS: [
    'nvidia/nemotron-3-ultra-550b-a55b',
    'nvidia/nemotron-3-super-120b-a12b',
    'nvidia/nemotron-3.5-lightning-30b-a3b',
    'nvidia/llama-3.1-nemotron-ultra-253b-v1'
  ],
  TEMPERATURE: 0.65,
  TOP_P: 0.95,
  MAX_OUTPUT: 4096,
  ATTEMPTS_PER_MODEL: 2,
  MAX_SLEEP_MS: 6000,
  REFRESH_COOLDOWN_MS: 20 * 60 * 1000,   /* ما نجيبوش مفاتيح جديدة أكثر من مرة كل 20 دقيقة */
  ALERT_DAYS: [30, 21, 14, 7, 5, 3, 2, 1, 0],   /* تنبيهات قبل الانتهاء */
  REMIND_EVERY_DAYS: 3,                  /* + تذكير متكرر كل 3 أيام كي يوصل 30 يوم */
  REMIND_WINDOW_DAYS: 30,                /* نبداو التذكير من 30 يوم قبل */
  RENEW_COOLDOWN_MS: 6 * 60 * 60 * 1000  /* ما نعاودوش تنبيه نفس السبب قبل 6 سوايع */
};
var KOROVA_AI_REQUIRED_SECTIONS_ = [1, 2, 3, 4, 6];
var KOROVA_GEMINI_FALLBACK_MODELS_ = ['gemini-3.8-flash', 'gemini-3.1-pro-preview', 'gemini-3.5-flash', 'gemini-2.5-flash'];
var KTN_CFG = {
  WORKER: 'https://noisy-lake-f72a.hkym25608.workers.dev',
  /* Worker المباريات يخزّن طابور التشكيلات؛ لا نخلطو مع طابور الأخبار. */
  LINEUP_WORKER: 'https://korovasa.hakimziour762.workers.dev',
  LABEL: 'أخبار',
  INTERVAL_MINUTES: 30   /* مقال موقع جديد كل نصف ساعة؛ Facebook يبقى من Worker كل 15 دقيقة */
};
var COL = {
  STATUS: 1, TYPE: 2, NAME: 3, NICK: 4, IMAGE: 5, DESC: 6,
  LABELS: 7, FIELDS: 8, STATS: 9, CONTENT: 10, QUOTE: 11,
  TIMELINE: 12, ACHIEVE: 13, POST_URL: 14, LOG: 15
};

function scriptProps_() { return PropertiesService.getScriptProperties(); }

/* ═══════════════════════════════════════════════════════════════════
   🧠 KOROVA AI WRITER — يكتب بأسلوبه، المصادر للتحقق فقط لا للنسخ
   ---------------------------------------------------------------------
   المشكلة التي فلاڤتها AdSense: المقالات كانت تنسخ نص ويكيبيديا/RSS
   حرفيًا (autoContentText_ / buildNewsContent_ قبل هذا التعديل). الحل
   هنا: نستخرج من المصدر حقائق مجردة (أسماء/أرقام/سنوات) بـ regex كيما
   دايمًا، ثم نعطيها لـ Gemini ليكتب نصًا عربيًا أصليًا بأسلوب كوروفا —
   بلا نسخ جملة واحدة. بعدها حارسان آليان قبل القبول:
     1) kcOverlap_/korovaOverlapWithSource_ — نسبة التطابق الحرفي مع
        المصدر، ترفض أي نص قريب جدًا (نفس منطق تدقيق AdSense تحت).
     2) korovaFactsCheck_ — كل رقم/سنة ذكرها Gemini لازم يكون موجود
        فعلاً في نص المصدر؛ وإلا نعتبره اختلاقًا ونرفض المقال كاملاً
        (يترك الموضوع ويروح للي بعدو، بلا ما ينشر معلومة غير مؤكدة).
   الإعداد: Project Settings → Script Properties → GEMINI_API_KEY
   (مفتاح مجاني من Google AI Studio: aistudio.google.com/apikey).
   ═══════════════════════════════════════════════════════════════════ */

function geminiApiKey_() {
  return String(scriptProps_().getProperty('GEMINI_API_KEY') || '').trim();
}

function korovaSanitizeAiText_(raw) {
  var t = String(raw == null ? '' : raw)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/^\s*#\s+/gm, '')          // لا عنوان رئيسي داخل المتن، العنوان يتحط لوحدو
    .replace(/^\s*(#{4,})\s*/gm, '## ')
    .replace(/[*_`]{1,3}/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return t;
}

function korovaAutomationStopped_() {
  return scriptProps_().getProperty('KOROVA_AUTOMATION_STOPPED') === '1';
}

function cleanCaption_(text) {
  var s = String(text == null ? '' : text);
  s = s.replace(/https?:\/\/\S+/g, ' ');
  s = s.replace(/[=<>{}[\]]+/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

function telegramBotToken_() {
  return String(scriptProps_().getProperty('TELEGRAM_BOT_TOKEN') || '').trim();
}

function korovaPostToTelegram_(it) {
  var token = telegramBotToken_();
  if (!token) { Logger.log('📡 تيليغرام: التوكن ناقص — تخطى. (TELEGRAM_BOT_TOKEN في بانيل الخدمات)'); return false; }
  var title = String(it.title || '').trim();
  var text = String(it.text || '').trim();
  var link = String(it.url || '').trim();
  var body = (text && text !== title ? '\n\n' + text : '') + (link ? '\n\n🔗 ' + link : '');
  /* 1) بصورة (الكابسيون 1024 كحد) */
  if (it.image) {
    try {
      var r1 = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendPhoto', {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        payload: JSON.stringify({ chat_id: TELEGRAM_CFG.CHAT, photo: it.image, caption: (title + body).slice(0, TELEGRAM_CFG.MAX_CAPTION) })
      });
      var d1 = JSON.parse(r1.getContentText());
      if (d1.ok) { Logger.log('📡 تيليغرام: تنشر بالصور ✅ — ' + title.slice(0, 40)); return true; }
      Logger.log('⚠️ تيليغرام (صور): ' + (d1.description || 'HTTP ' + r1.getResponseCode()));
    } catch (e) { Logger.log('⚠️ تيليغرام (صور): ' + e); }
  }
  /* 2) الصورة ما فتحتش → نص بلاصور */
  try {
    var r2 = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      payload: JSON.stringify({ chat_id: TELEGRAM_CFG.CHAT, text: (title + body).slice(0, 4000) })
    });
    var d2 = JSON.parse(r2.getContentText());
    if (d2.ok) { Logger.log('📡 تيليغرام: تنشر (نص) ✅ — ' + title.slice(0, 40)); return true; }
    Logger.log('⚠️ تيليغرام (نص): ' + (d2.description || 'HTTP ' + r2.getResponseCode()));
  } catch (e) { Logger.log('⚠️ تيليغرام (نص): ' + e); }
  return false;
}

function korovaTelegramMatchDate_() {
  return Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');
}

function korovaTelegramFetchMatches_() {
  var base = String(KTN_CFG.LINEUP_WORKER || '').replace(/\/+$/, '');
  var altBase = String(KTN_CFG.WORKER || '').replace(/\/+$/, '');
  var dateStr = korovaTelegramMatchDate_();
  
  var maxRetries = 3;
  var lastError = null;
  var lastCode = 0;

  // 1. محاولة الجلب مع إعادة المحاولة التلقائية (Exponential Backoff) لمعالجة ضغط 503 / 502
  for (var attempt = 1; attempt <= maxRetries; attempt++) {
    var currentBase = (attempt === 3 && altBase && altBase !== base) ? altBase : base;
    var u = currentBase + '/?type=matches&date=' + encodeURIComponent(dateStr) + '&t=' + Date.now();
    try {
      var r = UrlFetchApp.fetch(u, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        muteHttpExceptions: true,
        followRedirects: true
      });
      lastCode = r.getResponseCode();
      if (lastCode === 200) {
        var txt = r.getContentText();
        var d = JSON.parse(txt);
        var matches = Array.isArray(d && d.matches) ? d.matches : [];
        if (matches.length > 0) {
          try {
            // تخزين نسخة احتياطية صالحة للطوارئ في CacheService و ScriptProperties
            CacheService.getScriptCache().put('KOROVA_MATCHES_' + dateStr, JSON.stringify(matches), 1800);
            scriptProps_().setProperty('KOROVA_LAST_MATCHES_CACHE', JSON.stringify({ date: dateStr, time: Date.now(), matches: matches }));
          } catch (cacheErr) {}
        }
        return matches;
      } else {
        Logger.log('⚠️ جلب المباريات: محاولة (' + attempt + '/' + maxRetries + ') تلقت HTTP ' + lastCode + (lastCode === 503 ? ' (الـ Cloudflare Worker قيد الضغط أو التحديث المؤقت)' : ''));
        if (attempt < maxRetries) Utilities.sleep(1500 * attempt);
      }
    } catch (netErr) {
      lastError = netErr;
      Logger.log('⚠️ جلب المباريات: محاولة (' + attempt + '/' + maxRetries + ') فشلت بسبب شبكة: ' + netErr);
      if (attempt < maxRetries) Utilities.sleep(1500 * attempt);
    }
  }

  // 2. في حال تعذر الاتصال الحي بعد 3 محاولات، الرجوع للذاكرة الاحتياطية (Emergency Cache Fallback)
  try {
    var cachedJson = CacheService.getScriptCache().get('KOROVA_MATCHES_' + dateStr);
    if (!cachedJson) {
      var propCache = scriptProps_().getProperty('KOROVA_LAST_MATCHES_CACHE');
      if (propCache) {
        var parsed = JSON.parse(propCache);
        if (parsed && Array.isArray(parsed.matches) && parsed.matches.length > 0) {
          cachedJson = JSON.stringify(parsed.matches);
        }
      }
    }
    if (cachedJson) {
      var recovered = JSON.parse(cachedJson);
      if (Array.isArray(recovered) && recovered.length > 0) {
        Logger.log('ℹ️ تم استرجاع ' + recovered.length + ' مباراة من الذاكرة الاحتياطية بعد تعذر الاتصال الحي (HTTP ' + lastCode + ').');
        return recovered;
      }
    }
  } catch (recErr) {
    Logger.log('⚠️ فشل قراءة الذاكرة الاحتياطية: ' + recErr);
  }

  throw new Error('تعذر الاتصال بـ Worker المباريات بعد ' + maxRetries + ' محاولات (HTTP ' + lastCode + '). يرجى التحقق من حالة الـ Cloudflare Worker أو إعادة المحاولة.');
}

/* لا نقبل تفاصيل Worker إلا إذا كانت لنفس المباراة، بنفس النتيجة،
   وحالتها النهائية ثابتة. رد live/94′ أو matchId قديم لا يدخل للتحليل. */
function korovaWorkerDetailsExact_(details, target) {
  if (!details || !target) return false;
  var targetId = String(target.id || target.event_key || '').trim();
  var detailId = String(details.id || details.event_key || '').trim();
  if (!targetId || detailId !== targetId) return false;
  var status = String(details.status || details.status_ar || '').trim().toLowerCase();
  if (['ft', 'aet', 'pen', 'finished', 'full time', 'full-time', 'انتهت'].indexOf(status) === -1) return false;
  if (target.home_score == null || target.away_score == null || details.home_score == null || details.away_score == null) return false;
  if (String(details.home_score) !== String(target.home_score) || String(details.away_score) !== String(target.away_score)) return false;
  var targetHome = korovaTacticalTitleKey_(target.home), detailHome = korovaTacticalTitleKey_(details.home);
  var targetAway = korovaTacticalTitleKey_(target.away), detailAway = korovaTacticalTitleKey_(details.away);
  if (targetHome && detailHome && targetHome !== detailHome) return false;
  if (targetAway && detailAway && targetAway !== detailAway) return false;
  return true;
}

function korovaTelegramFetchMatchDetails_(m) {
  var id = String(m && (m.id || m.event_key || '')).trim();
  if (!id) return null;
  var base = String(KTN_CFG.LINEUP_WORKER || '').replace(/\/+$/, '');
  if (!base) return null;

  /* Worker قد يعيد نسخة كاش live ثم النسخة النهائية لنفس matchId.
     لا نخلط ردين: نعيد المحاولة حتى يصل رد واحد نهائي ومطابق، ونأخذ
     منه وحده الإحصائيات والأحداث والتشكيلات. */
  for (var attempt = 1; attempt <= 5; attempt++) {
    var u = base + '/?type=details&matchId=' + encodeURIComponent(id) + '&t=' + Date.now() + '-' + attempt;
    try {
      var r = UrlFetchApp.fetch(u, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 'Accept': 'application/json' },
        muteHttpExceptions: true,
        followRedirects: true
      });
      var code = r.getResponseCode();
      if (code === 200) {
        var j = JSON.parse(r.getContentText());
        var details = (j && (j.match || j.data)) || j || null;
        if (korovaWorkerDetailsExact_(details, m) && korovaHasRealStats_(details.statistics)) {
          Logger.log('✅ Worker الموقع: اعتمدنا الرد النهائي المطابق للمباراة ' + id + ' في المحاولة ' + attempt + '.');
          return details;
        }
        Logger.log('⚠️ Worker الموقع: رفضنا ردًا قديمًا أو غير مطابق أو ناقص الإحصائيات للمباراة ' + id +
          ' (المحاولة ' + attempt + '/5، الحالة: ' + String(details && (details.status || details.status_ar) || 'غير معروفة') + ').');
      } else {
        Logger.log('⚠️ Worker الموقع: HTTP ' + code + ' للمباراة ' + id + ' (المحاولة ' + attempt + '/5).');
        if (code === 400 || code === 404) return null;
      }
    } catch (e) {
      Logger.log('⚠️ Worker الموقع: فشل قراءة المباراة ' + id + ' في المحاولة ' + attempt + '/5: ' + String(e && e.message || e).slice(0, 180));
    }
    if (attempt < 5) Utilities.sleep(400 * attempt);
  }
  Logger.log('⛔ Worker الموقع: لم يعطِ نسخة نهائية موثقة ومطابقة للمباراة ' + id + '؛ لن ننشر إحصائيات من مصدر آخر.');
  return null;
}

function korovaTelegramEventText_(v) {
  return cleanCaption_(String(v == null ? '' : v));
}

function korovaTelegramGoalPlayer_(g, m) {
  if (g.home_scorer) return { name: korovaTelegramEventText_(g.home_scorer), team: korovaTelegramEventText_(m.home || 'المضيف') };
  if (g.away_scorer) return { name: korovaTelegramEventText_(g.away_scorer), team: korovaTelegramEventText_(m.away || 'الضيف') };
  return { name: '', team: '' };
}

function korovaTelegramEventKey_(e) {
  var raw = [e.type || '', e.time || '', e.player || '', e.player_in || '', e.player_out || '', e.team || '', e.assist || '', e.home_scorer || '', e.away_scorer || '', e.reason || '', e.score || ''].join('|').toLowerCase();
  /* بصمة قصيرة حتى تبقى TELEGRAM_MATCH_STATE_V1 تحت حد Script Properties. */
  try {
    var b = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, raw, Utilities.Charset.UTF_8);
    return b.map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('').slice(0, 16);
  } catch (err) { return raw.slice(0, 120); }
}

function korovaTelegramDetailsEvents_(details, m) {
  var out = [], goals = Array.isArray(details && details.goalscorers) ? details.goalscorers : [];
  goals.forEach(function (g) {
    if (!g) return;
    var who = korovaTelegramGoalPlayer_(g, m);
    var raw = [g.info, g.goal_description, g.goalDescription, g.penalty, g.is_penalty, g.type].join(' ').toLowerCase();
    var penalty = /penalt|ركلة\s*جزاء|ضربة\s*جزاء|جزاء/.test(raw) || g.penalty === true || g.is_penalty === true;
    var own = !!g.own_goal || /own\s*goal|هدف\s*عكسي/.test(raw);
    out.push({
      type: 'goal', time: korovaTelegramEventText_(g.time || ''), player: who.name, team: who.team,
      assist: korovaTelegramEventText_(g.home_assist || g.away_assist || g.assist || ''),
      home_scorer: g.home_scorer || '', away_scorer: g.away_scorer || '', score: korovaTelegramEventText_(g.score || ''),
      reason: own ? 'هدف عكسي' : (penalty ? 'ضربة جزاء' : ''), penalty: penalty, own_goal: own
    });
  });

  var cards = Array.isArray(details && details.cards) ? details.cards : [];
  cards.forEach(function(c) {
    if (!c) return;
    var raw = (c.card || c.type || c.card_type || c.info || c.reason || '').toLowerCase();
    var isRed = /red|حمر|حمراء|طرد|ريد\s*كارد|second.?yellow|yellowred|إنذار ثان/i.test(raw);
    var team = c.home_fault ? (m.home || 'المضيف') : (c.away_fault ? (m.away || 'الضيف') : (c.team || ''));
    out.push({
      type: 'card',
      card_type: isRed ? 'red' : 'yellow',
      time: korovaTelegramEventText_(c.time || c.minute || ''),
      player: korovaTelegramEventText_(c.player || c.name || c.home_fault || c.away_fault || ''),
      team: team,
      reason: isRed ? 'بطاقة حمراء' : 'بطاقة صفراء'
    });
  });

  var subs = Array.isArray(details && details.substitutions) ? details.substitutions : (Array.isArray(details && details.substitutes) ? details.substitutes : []);
  subs.forEach(function(s) {
    if (!s) return;
    var side = s.home_scorer ? 'home' : (s.away_scorer ? 'away' : '');
    var sideData = side && typeof s[side + '_scorer'] === 'object' ? s[side + '_scorer'] : {};
    var pIn = korovaTelegramEventText_(s.player_in || s.in || s.substitution_in || sideData.in || '');
    var pOut = korovaTelegramEventText_(s.player_out || s.out || s.substitution_out || sideData.out || '');
    var isInjury = s.injury === true || /injur|إصاب|عضل/i.test(String(s.info || s.reason || ''));
    out.push({
      type: 'sub',
      time: korovaTelegramEventText_(s.time || s.minute || ''),
      player_in: pIn,
      player_out: pOut,
      team: korovaTelegramEventText_(s.team || (side === 'home' ? m.home : (side === 'away' ? m.away : ''))),
      reason: isInjury ? 'تبديل اضطراري للإصابة' : 'تبديل تكتيكي'
    });
  });

  var vars = Array.isArray(details && details.var_events) ? details.var_events : [];
  vars.forEach(function (v) {
    if (!v) return;
    var reason = korovaTelegramEventText_(v.home_assist || v.away_assist || v.reason || v.info || v.text || 'مراجعة حكم الفيديو');
    var raw = (reason + ' ' + String(v.kind || '')).toLowerCase();
    var cancelled = /cancel|revers|ملغ|إلغاء|غير محتسب/.test(raw);
    var confirmed = /confirm|award|مؤكد|معكدة/.test(raw);
    var missed = v.kind === 'missed_pen' || /missed|ضايع|ضائعة/.test(raw);
    out.push({
      type: missed ? 'missed_penalty' : (cancelled ? 'goal_cancelled' : 'var'),
      time: korovaTelegramEventText_(v.time || ''),
      player: korovaTelegramEventText_(v.home_scorer || v.away_scorer || ''),
      team: v.home_scorer ? korovaTelegramEventText_(m.home || '') : (v.away_scorer ? korovaTelegramEventText_(m.away || '') : ''),
      reason: reason || (confirmed ? 'قرار مؤكد' : 'مراجعة حكم الفيديو'), score: korovaTelegramEventText_(v.score || '')
    });
  });

  var pens = details && (details.penalty_events || details.penalties);
  if (Array.isArray(pens)) pens.forEach(function (v) {
    if (!v) return;
    var raw = JSON.stringify(v).toLowerCase();
    var missed = /miss|ضايع|ضائعة/.test(raw), cancelled = /cancel|revers|ملغ/.test(raw);
    out.push({
      type: missed ? 'missed_penalty' : (cancelled ? 'penalty_cancelled' : 'penalty'),
      time: korovaTelegramEventText_(v.time || v.minute || ''),
      player: korovaTelegramEventText_(v.player || v.name || v.player_name || ''),
      team: korovaTelegramEventText_(v.team || ''),
      reason: korovaTelegramEventText_(v.reason || v.info || (missed ? 'ضربة جزاء ضائعة' : 'ضربة جزاء')),
      score: ''
    });
  });

  var unique = [], seen = {};
  out.forEach(function (e) {
    var k = korovaTelegramEventKey_(e);
    if (seen[k]) return;
    seen[k] = true;
    unique.push(e);
  });
  return unique;
}

function bloggerFetch_(path, method, body) {
  var opt = {
    method: method || 'get',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
      Accept: 'application/json'
    },
    muteHttpExceptions: true
  };
  if (body) opt.payload = JSON.stringify(body);
  var url = 'https://blogger.googleapis.com/v3' + path;
  var res = UrlFetchApp.fetch(url, opt);
  var code = res.getResponseCode();
  var text = res.getContentText();
  if (code < 200 || code >= 300) {
    var message = text;
    try { message = JSON.parse(text).error.message || text; } catch (ignore) {}
    Logger.log('🔎 Blogger HTTP ' + code + ' [' + (method || 'get') + ' ' + path + ']');
    Logger.log('🔎 الرد: ' + String(text).slice(0, 1500));
    throw new Error('Blogger HTTP ' + code + ': ' + message);
  }
  return text ? JSON.parse(text) : {};
}

function publishToBlogger_(title, content, labels, description) {
  if (korovaAutomationStopped_()) throw new Error('النشر الآلي موقوف أثناء تنظيف AdSense.');
  var post = {
    kind: 'blogger#post',
    title: cleanTitle_(title),
    content: String(content || ''),
    labels: cleanLabels_(labels)
  };
  /* 🔎 searchDescription = وصف خاص بالمقال يظهر فـ Google/فيسبوك؛ بلاه
     Blogger يورّي وصف المدونة العام لكل المقالات (نفس الوصف فالكل). */
  var seoDesc = cleanPlainText_(description || '');
  if (seoDesc.length >= 20) post.searchDescription = seoDesc.slice(0, 150);
  if (!post.title) throw new Error('العنوان فارغ.');
  if (!post.content) throw new Error('المحتوى فارغ.');
  return bloggerFetch_('/blogs/' + CONFIG.BLOG_ID + '/posts?isDraft=' + (!CONFIG.PUBLISH_LIVE), 'post', post);
}

function korovaSanitizeEntityNames_(text) {
  var s = String(text == null ? '' : text);
  // إزالة علم الكيان نهائياً
  s = s.replace(/\uD83C\uDDEE\uD83C\uDDF1/g, ''); /* 🇮🇱 زوج كامل */
  s = s.replace(/🇱/g, '');
  s = s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, '');
  s = s.replace(/([^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1');
  s = s.replace(/^[\uDC00-\uDFFF]+/, '');  // استبدال تسميات الكيان بـ «الكيان»
  s = s.replace(/\b(?:المنتخب\s+الإسرائيلي|منتخب\s+إسرائيل|منتخب\s+اسرائيل)\b/gi, 'منتخب الكيان');
  s = s.replace(/\b(?:الأندية\s+الإسرائيلية|أندية\s+إسرائيل|أندية\s+اسرائيل)\b/gi, 'أندية الكيان');
  s = s.replace(/\b(?:الدوري\s+الإسرائيلي|دوري\s+إسرائيل|دوري\s+اسرائيل)\b/gi, 'دوري الكيان');
  s = s.replace(/(?:إسرائيل|اسرائيل|إسراييل|اسراييل)/gi, 'الكيان');
  s = s.replace(/\b(?:israel|israeli)\b/gi, 'الكيان');
  return s;
}

function cleanPlainText_(value) {
  return korovaSanitizeEntityNames_(String(value == null ? '' : value))
    // قسم الأخبار وروابط Google News ما يدخلش لمقالات الملفات الدائمة.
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
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ')
    .replace(/\s+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function escapeHtml_(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function cleanLabels_(labels) {
  var list = Array.isArray(labels) ? labels : [];
  var out = [];
  list.forEach(function (x) {
    var v = cleanPlainText_(x).replace(/\s+/g, ' ').trim().slice(0, 100);
    if (v && out.indexOf(v) === -1 && out.length < CONFIG.MAX_LABELS) out.push(v);
  });
  if (out.indexOf('مقالات') === -1) out.unshift('مقالات');
  else if (out[0] !== 'مقالات') { out.splice(out.indexOf('مقالات'), 1); out.unshift('مقالات'); }
  return out.slice(0, CONFIG.MAX_LABELS);
}

function cleanTitle_(v) {
  return cleanPlainText_(v).replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function korovaGeminiModelCandidates_() {
  var raw = String(scriptProps_().getProperty('GEMINI_FALLBACK_MODELS') || '').trim();
  var list = ['gemini-3.8-flash', 'gemini-3.1-pro-preview', String((CONFIG && CONFIG.GEMINI_MODEL) || 'gemini-3.8-flash').trim()];
  if (raw) list = list.concat(raw.split(/[,\s]+/));
  else list = list.concat(KOROVA_GEMINI_FALLBACK_MODELS_);
  var seen = {}, out = [];
  list.forEach(function (m) {
    m = String(m || '').trim().replace(/^models\//, '');
    if (m && !seen[m]) { seen[m] = true; out.push(m); }
  });
  return out;
}

function korovaGeminiErrorText_(code, bodyText) {
  var msg = '', status = '';
  try {
    var j = JSON.parse(String(bodyText || '{}'));
    msg = String((j.error && j.error.message) || '');
    status = String((j.error && j.error.status) || '');
  } catch (ignore) {}
  msg = (msg || String(bodyText || '').replace(/\s+/g, ' ').slice(0, 260)).replace(/[\r\n]+/g, ' ').trim();
  return 'HTTP ' + code + (status ? ' [' + status + ']' : '') + (msg ? ': ' + msg : '');
}

function korovaGeminiRetryMs_(headers, attempt) {
  var h = headers || {}, v = h['Retry-After'] || h['retry-after'] || '';
  var seconds = Number(v);
  if (isFinite(seconds) && seconds > 0) return Math.min(25000, Math.max(1500, Math.round(seconds * 1000)));
  return Math.min(18000, 2500 * Math.pow(2, attempt));
}

function korovaGeminiGenerate_(systemPrompt, userPrompt, maxOutputTokens) {
  return korovaAiGenerate_(systemPrompt, userPrompt, maxOutputTokens);
}

function korovaGeminiProviderGenerate_(systemPrompt, userPrompt, maxOutputTokens) {
  var key = geminiApiKey_();
  if (!key) throw new Error('GEMINI_API_KEY ناقص — أضفه في Script Properties قبل تفعيل الكاتب الآلي.');
  var models = korovaGeminiModelCandidates_(), failures = [];
  var payload = {
    contents: [{ role: 'user', parts: [{ text: String(userPrompt || '') }] }],
    generationConfig: { temperature: 0.65, maxOutputTokens: Math.max(512, Number(maxOutputTokens || 1600)) }
  };
  if (systemPrompt) payload.systemInstruction = { parts: [{ text: String(systemPrompt) }] };

  for (var mi = 0; mi < models.length; mi++) {
    var model = models[mi];
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) +
      ':generateContent?key=' + encodeURIComponent(key);
    var tryNextModel = false;
    for (var attempt = 0; attempt < 3; attempt++) {
      try {
        var res = UrlFetchApp.fetch(url, { method:'post', contentType:'application/json', muteHttpExceptions:true, payload:JSON.stringify(payload) });
        var code = res.getResponseCode(), bodyText = res.getContentText();
        if (code === 200) {
          var data = JSON.parse(bodyText), cand = (data.candidates || [])[0];
          var parts = (cand && cand.content && cand.content.parts) || [];
          var text = parts.map(function (p) { return p.text || ''; }).join('\n').trim();
          if (text) return text;
          failures.push(model + ': رد فارغ' + (cand && cand.finishReason ? ' (' + cand.finishReason + ')' : ''));
          throw new Error('Gemini رجع بلا نص.');
        }
        var reason = korovaGeminiErrorText_(code, bodyText);
        failures.push(model + ': ' + reason);
        /* 404: هذا الموديل غير متاح لهذا المفتاح. 429/503: نعطيه مهلة ثم
           نجرب البديل؛ الأخطاء الأخرى (مفتاح/صلاحية/طلب) تظهر مباشرة. */
        if (code === 404) { tryNextModel = true; break; }
        if (code === 429 || code === 503) {
          if (attempt < 2) { Utilities.sleep(korovaGeminiRetryMs_(res.getHeaders(), attempt)); continue; }
          tryNextModel = true; break;
        }
        throw new Error('Gemini ' + reason);
      } catch (e) {
        var message = String((e && e.message) || e || '');
        if (/^Gemini HTTP /.test(message)) throw e;
        if (/Gemini رجع بلا نص/.test(message)) { tryNextModel = true; break; }
        /* خطأ شبكة Apps Script: نعيد المحاولة ونحفظه بدل ابتلاعه. */
        failures.push(model + ': network/runtime ' + message.slice(0, 180));
        if (attempt < 2) { Utilities.sleep(1500 * (attempt + 1)); continue; }
        tryNextModel = true;
      }
    }
    if (!tryNextModel && failures.length) break;
  }
  throw new Error('Gemini غير متاح بعد المحاولات. ' + failures.slice(-6).join(' | ') +
    ' — راجع الـQuota/Billing أو شغّل korovaGeminiDoctorNoUI().');
}

function korovaGeminiDoctorNoUI() {
  /* 🔀 v4: كي المزوّد NVIDIA، التشخيص يتحوّل تلقائيًا لطبيب NVIDIA. */
  if (korovaAiProvider_() !== 'gemini') {
    Logger.log('🧭 المزوّد النشط: NVIDIA — تشخيص NVIDIA:');
    korovaNvidiaStatus(true);
    korovaNvidiaTestWriter();
    return true;
  }
  var key = geminiApiKey_(), result = { key: !!key, configured: korovaGeminiModelCandidates_(), modelsHttp: 0, available: [], test: '' };
  if (!key) { Logger.log('❌ GEMINI_API_KEY غير موجود في Script Properties.'); return result; }
  try {
    var listUrl = 'https://generativelanguage.googleapis.com/v1beta/models?key=' + encodeURIComponent(key);
    var listRes = UrlFetchApp.fetch(listUrl, { muteHttpExceptions:true });
    result.modelsHttp = listRes.getResponseCode();
    var listText = listRes.getContentText();
    if (listRes.getResponseCode() === 200) {
      var list = JSON.parse(listText).models || [];
      result.available = list.filter(function (m) {
        return (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0;
      }).map(function (m) { return String(m.name || '').replace(/^models\//, ''); }).slice(0, 80);
      Logger.log('✅ Gemini models HTTP 200 | generateContent: ' + result.available.join('، '));
    } else {
      result.listError = korovaGeminiErrorText_(listRes.getResponseCode(), listText);
      Logger.log('❌ Gemini models: ' + result.listError);
      return result;
    }
    try {
      var sample = korovaGeminiGenerate_('أجب بكلمة واحدة فقط.', 'اكتب: جاهز', 512);
      result.test = sample.slice(0, 120);
      Logger.log('✅ Gemini generate خدم: ' + result.test);
    } catch (e) {
      result.test = String(e && e.message || e);
      Logger.log('❌ Gemini generate: ' + result.test);
    }
  } catch (e2) {
    result.error = String(e2 && e2.message || e2);
    Logger.log('❌ Gemini doctor: ' + result.error);
  }
  return result;
}

function korovaComputeFormationCoords_(formStr, isAway) {
  var raw = String(formStr || '4-3-3').replace(/[^0-9\-]/g, '');
  var parts = raw.split('-').map(function(n) { return parseInt(n, 10); }).filter(function(n) { return !isNaN(n) && n > 0; });
  var total = parts.reduce(function(a, b) { return a + b; }, 0);
  if (total !== 10) parts = [4, 3, 3];

  var L = parts.length;
  var coords = [];

  if (!isAway) {
    coords.push([65, 240]); // GK
    for (var i = 0; i < L; i++) {
      var count = parts[i];
      var xBase = 140;
      if (L === 3) xBase = [140, 245, 355][i];
      else if (L === 4) xBase = [140, 215, 295, 360][i];
      else if (L === 5) xBase = [135, 190, 250, 310, 365][i];
      else xBase = 140 + Math.round((i * (355 - 140)) / (L - 1));

      var ys = [];
      if (count === 1) ys = [240];
      else if (count === 2) {
        if (i in [1, 2] && L >= 4) ys = [185, 295]; // Double Pivot في العمق
        else if (i === L - 1) ys = [185, 295]; // ثنائي الهجوم
        else ys = [170, 310];
      }
      else if (count === 3) ys = [135, 240, 345];
      else if (count === 4) ys = [100, 190, 290, 380]; // أظهرة وقلبي دفاع
      else if (count === 5) ys = [90, 165, 240, 315, 390];
      else {
        for (var j = 0; j < count; j++) {
          ys.push(100 + Math.round((j * (380 - 100)) / (count - 1)));
        }
      }

      for (var k = 0; k < ys.length; k++) {
        coords.push([xBase, ys[k]]);
      }
    }
  } else {
    coords.push([745, 240]); // GK
    for (var i = 0; i < L; i++) {
      var count = parts[i];
      var xBase = 670;
      if (L === 3) xBase = [670, 565, 455][i];
      else if (L === 4) xBase = [670, 595, 515, 450][i];
      else if (L === 5) xBase = [675, 620, 560, 500, 445][i];
      else xBase = 670 - Math.round((i * (670 - 455)) / (L - 1));

      var ys = [];
      if (count === 1) ys = [240];
      else if (count === 2) {
        if (i in [1, 2] && L >= 4) ys = [185, 295]; // Double Pivot في العمق
        else if (i === L - 1) ys = [185, 295]; // ثنائي الهجوم
        else ys = [170, 310];
      }
      else if (count === 3) ys = [135, 240, 345];
      else if (count === 4) ys = [100, 190, 290, 380];
      else if (count === 5) ys = [90, 165, 240, 315, 390];
      else {
        for (var j = 0; j < count; j++) {
          ys.push(100 + Math.round((j * (380 - 100)) / (count - 1)));
        }
      }

      for (var k = 0; k < ys.length; k++) {
        coords.push([xBase, ys[k]]);
      }
    }
  }
  return coords;
}

function korovaParseMatchStatistics_(rawStats) {
  var res = {};
  [
    'home_possession',
    'away_possession',
    'home_shots_total',
    'away_shots_total',
    'home_shots_on_target',
    'away_shots_on_target',
    'home_touches_in_box',
    'away_touches_in_box',
    'home_big_chances',
    'away_big_chances',
    'home_big_chances_missed',
    'away_big_chances_missed',
    'home_pass_acc',
    'away_pass_acc',
    'home_passes_total',
    'away_passes_total',
    'home_passes_opp_half',
    'away_passes_opp_half',
    'home_corners',
    'away_corners',
    'home_tackles',
    'away_tackles',
    'home_interceptions',
    'away_interceptions',
    'home_clearances',
    'away_clearances',
    'home_duels_won',
    'away_duels_won',
    'home_ground_duels_won',
    'away_ground_duels_won',
    'home_aerial_duels_won',
    'away_aerial_duels_won',
    'home_dribbles_success',
    'away_dribbles_success',
    'home_yellow_cards',
    'away_yellow_cards',
    'home_red_cards',
    'away_red_cards',
    'home_fouls',
    'away_fouls',
    'home_ppda',
    'away_ppda',
    'home_xg',
    'away_xg'
  ].forEach(function(k) { res[k] = ''; });

  if (!rawStats) rawStats = {};

  if (Array.isArray(rawStats)) {
    rawStats.forEach(function(item) {
      if (!item) return;
      var t = String(item.type || '').trim();
      var t_en = String(item.type_en || '').trim().toLowerCase();
      var h = String(item.home != null ? item.home : '').trim();
      var a = String(item.away != null ? item.away : '').trim();

      if (t.indexOf('استحواذ') >= 0 || t_en.indexOf('possession') >= 0) {
        res.home_possession = h.indexOf('%') >= 0 ? h : (h + '%');
        res.away_possession = a.indexOf('%') >= 0 ? a : (a + '%');
      } else if (t.indexOf('مجموع التسديدات') >= 0 || t_en.indexOf('total shots') >= 0) {
        res.home_shots_total = h;
        res.away_shots_total = a;
      } else if (t.indexOf('تسديدات على المرمى') >= 0 || t_en.indexOf('shots on target') >= 0) {
        res.home_shots_on_target = h;
        res.away_shots_on_target = a;
      } else if (t.indexOf('لمسات في منطقة') >= 0 || t_en.indexOf('touches in opposition') >= 0) {
        res.home_touches_in_box = h;
        res.away_touches_in_box = a;
      } else if (t.indexOf('الأهداف المتوقعة') >= 0 || t_en.indexOf('expected goals') >= 0 || t_en === 'xg') {
        res.home_xg = h;
        res.away_xg = a;
      } else if (t.indexOf('فرص محقّقة') >= 0 || t_en.indexOf('big chances') >= 0) {
        if (t.indexOf('ضائعة') === -1 && t_en.indexOf('missed') === -1) {
          res.home_big_chances = h;
          res.away_big_chances = a;
        } else {
          res.home_big_chances_missed = h;
          res.away_big_chances_missed = a;
        }
      } else if (t.indexOf('تمريرات دقيقة') >= 0 || t_en.indexOf('accurate passes') >= 0) {
        var hm = h.match(/\((\d+%)\)/);
        var am = a.match(/\((\d+%)\)/);
        res.home_pass_acc = hm ? hm[1] : (h.indexOf('%') >= 0 ? h : (h + '%'));
        res.away_pass_acc = am ? am[1] : (a.indexOf('%') >= 0 ? a : (a + '%'));
      } else if (t === 'التمريرات' || t_en === 'passes') {
        res.home_passes_total = h;
        res.away_passes_total = a;
      } else if (t.indexOf('في نصف الخصم') >= 0 || t_en.indexOf('opposition half') >= 0) {
        res.home_passes_opp_half = h;
        res.away_passes_opp_half = a;
      } else if (t.indexOf('الركنيات') >= 0 || t_en.indexOf('corners') >= 0) {
        res.home_corners = h;
        res.away_corners = a;
      } else if (t.indexOf('التدخّلات') >= 0 || t_en.indexOf('tackles') >= 0) {
        res.home_tackles = h;
        res.away_tackles = a;
      } else if (t.indexOf('الاعتراضات') >= 0 || t_en.indexOf('interceptions') >= 0) {
        res.home_interceptions = h;
        res.away_interceptions = a;
      } else if (t.indexOf('الإبعادات') >= 0 || t_en.indexOf('clearances') >= 0) {
        res.home_clearances = h;
        res.away_clearances = a;
      } else if (t.indexOf('صراعات أرضية') >= 0 || t_en.indexOf('ground duels') >= 0) {
        res.home_ground_duels_won = h.indexOf('%') >= 0 ? h : (h + '%');
        res.away_ground_duels_won = a.indexOf('%') >= 0 ? a : (a + '%');
      } else if (t.indexOf('صراعات هوائية') >= 0 || t_en.indexOf('aerial duels') >= 0) {
        res.home_aerial_duels_won = h.indexOf('%') >= 0 ? h : (h + '%');
        res.away_aerial_duels_won = a.indexOf('%') >= 0 ? a : (a + '%');
      } else if (t.indexOf('الصراعات المكسوبة') >= 0 || t_en.indexOf('duels won') >= 0) {
        res.home_duels_won = h;
        res.away_duels_won = a;
      } else if (t.indexOf('مراوغات ناجحة') >= 0 || t_en.indexOf('successful dribbles') >= 0) {
        res.home_dribbles_success = h;
        res.away_dribbles_success = a;
      } else if (t.indexOf('بطاقات صفراء') >= 0 || t_en.indexOf('yellow cards') >= 0) {
        res.home_yellow_cards = h;
        res.away_yellow_cards = a;
      } else if (t.indexOf('بطاقات حمراء') >= 0 || t_en.indexOf('red cards') >= 0) {
        res.home_red_cards = h;
        res.away_red_cards = a;
      } else if (t.indexOf('الأخطاء') >= 0 || t_en.indexOf('fouls') >= 0) {
        res.home_fouls = h;
        res.away_fouls = a;
      } else if (t.indexOf('حدة الضغط') >= 0 || t_en.indexOf('ppda') >= 0) {
        res.home_ppda = h;
        res.away_ppda = a;
      }
    });
  } else if (typeof rawStats === 'object') {
    Object.keys(rawStats).forEach(function(k) {
      res[k] = rawStats[k];
    });
  }

  /* لا PPDA مشتق ولا xG تقديري: القيمة إما جاءت من المصدر أو «غير متوفر».
     وأي حقل فارغ يبقى نصًا واضحًا بدل 50% أو 0 وهميين. */
  Object.keys(res).forEach(function(k) {
    if (res[k] == null || String(res[k]).trim() === '') res[k] = 'غير متوفر';
  });
  return res;
}

function korovaGenerateTacticalScorecardSvg_(opts) {
  opts = opts || {};
  var home = escapeHtml_(String(opts.homeTeam || opts.home || 'الفريق المضيف'));
  var away = escapeHtml_(String(opts.awayTeam || opts.away || 'الفريق الضيف'));
  var hScore = escapeHtml_(String(opts.homeScore != null ? opts.homeScore : '0'));
  var aScore = escapeHtml_(String(opts.awayScore != null ? opts.awayScore : '0'));
  var comp = escapeHtml_(String(opts.competition || opts.league_name || 'مباراة رسمية'));
  var stadium = escapeHtml_(String(opts.stadium || opts.venue || ''));
  var referee = escapeHtml_(String(opts.referee || ''));
  var date = escapeHtml_(String(opts.date || '2026-10-06'));
  var potm = escapeHtml_(String(opts.potm || ''));

  var metaLine = '';
  if (stadium) metaLine += '🏟️ ' + stadium;
  if (referee) metaLine += (metaLine ? ' | ' : '') + '⚖️ ' + referee;
  if (!metaLine) metaLine = '📅 ' + date;

  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="100%" height="auto" style="border-radius:14px;box-shadow:0 12px 36px rgba(0,0,0,0.6);margin-bottom:24px;display:block">' +
    '<defs>' +
    '<linearGradient id="sc-bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#0a1017"/><stop offset="50%" stop-color="#111c29"/><stop offset="100%" stop-color="#06090e"/></linearGradient>' +
    '<linearGradient id="sc-gold" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#e7aa20"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient>' +
    '<filter id="sc-sh" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#000000" flood-opacity="0.6"/></filter>' +
    '</defs>' +
    '<rect width="1200" height="630" fill="url(#sc-bg)" rx="14"/>' +
    '<g opacity="0.06" transform="translate(680, 40) scale(0.65)">' +
    '<rect x="0" y="0" width="700" height="460" fill="none" stroke="#ffffff" stroke-width="4"/>' +
    '<line x1="350" y1="0" x2="350" y2="460" stroke="#ffffff" stroke-width="4"/>' +
    '<circle cx="350" cy="230" r="90" fill="none" stroke="#ffffff" stroke-width="4"/>' +
    '</g>' +
    '<rect x="50" y="30" width="1100" height="48" rx="8" fill="#152232" stroke="#22364c" stroke-width="1"/>' +
    '<text x="600" y="60" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="900" fill="#f8fafc">' +
    '<tspan fill="#e7aa20">KOROVA TACTICS</tspan> | 📊 تشريح تكتيكي شامل للمباراة | <tspan fill="#38bdf8">' + comp + '</tspan>' +
    '</text>' +
    '<g transform="translate(60, 110)">' +
    '<rect width="1080" height="260" rx="14" fill="#0d1722" stroke="#1c2d3f" stroke-width="1.2"/>' +
    '<text x="860" y="95" text-anchor="middle" font-family="sans-serif" font-size="34" font-weight="900" fill="#f8fafc">' + home + '</text>' +
    '<text x="860" y="125" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#e7aa20">الفريق المضيف</text>' +
    '<rect x="670" y="145" width="130" height="75" rx="12" fill="#e7aa20" filter="url(#sc-sh)"/>' +
    '<text x="735" y="200" text-anchor="middle" font-family="sans-serif" font-size="48" font-weight="900" fill="#0b1118">' + hScore + '</text>' +
    '<text x="540" y="195" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="900" fill="#64748b">FT</text>' +
    '<rect x="280" y="145" width="130" height="75" rx="12" fill="#38bdf8" filter="url(#sc-sh)"/>' +
    '<text x="345" y="200" text-anchor="middle" font-family="sans-serif" font-size="48" font-weight="900" fill="#0b1118">' + aScore + '</text>' +
    '<text x="220" y="95" text-anchor="middle" font-family="sans-serif" font-size="34" font-weight="900" fill="#f8fafc">' + away + '</text>' +
    '<text x="220" y="125" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#38bdf8">الفريق الضيف</text>' +
    '</g>' +
    '<g transform="translate(60, 395)">' +
    '<rect width="1080" height="185" rx="12" fill="#0a121a" stroke="#182736" stroke-width="1.2"/>' +
    '<rect x="50" y="25" width="980" height="42" rx="8" fill="#111c28" stroke="#1e2e40" stroke-width="1"/>' +
    '<text x="540" y="52" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="800" fill="#f1f5f9">' + metaLine + '</text>' +
    '<rect x="50" y="78" width="980" height="42" rx="8" fill="#0e1823" stroke="#1d2e40" stroke-width="1"/>' +
    '<text x="540" y="105" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="800" fill="#38bdf8">🌟 رجل المباراة (POTM): 🔥 ' + (potm || 'غير متوفر') + '</text>' +
    '<rect x="140" y="130" width="800" height="38" rx="8" fill="#162332" stroke="#e7aa20" stroke-width="1.2"/>' +
    '<text x="540" y="155" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="900" fill="#e7aa20">📖 التقرير والتحليل التكتيكي المفصل لمجريات وأطوار اللقاء ⬇️</text>' +
    '</g>' +
    '<rect x="0" y="622" width="1200" height="8" fill="url(#sc-gold)"/>' +
    '</svg>';
}

function formatTacticalPlayerName_(rawName) {
  if (!rawName) return '';
  var s = String(rawName).trim();
  if (s.length <= 12) return s;
  
  var parts = s.split(/\s+/);
  if (parts.length >= 2) {
    if (parts[0] === 'عبد' && parts.length >= 3) {
      var lastName = parts.slice(2).join(' ');
      if (lastName.length <= 12) return 'ع. ' + lastName;
    }
    if (parts.length >= 3) {
      var lastName = parts[parts.length - 1];
      if (lastName.length <= 12) return parts[0].charAt(0) + '. ' + lastName;
    }
    var first = parts[0];
    var rest = parts.slice(1).join(' ');
    if (rest.length <= 11) {
      return first.charAt(0) + '. ' + rest;
    }
    var lastOnly = parts[parts.length - 1];
    if (lastOnly.length <= 12) {
      return first.charAt(0) + '. ' + lastOnly;
    }
    return s.substring(0, 11) + '..';
  }
  return s.substring(0, 11) + '..';
}

function korovaGenerateTacticalBoardSvg_(opts) {
  opts = opts || {};
  var home = String(opts.homeTeam || opts.home || opts.event_home_team || 'الفريق المضيف');
  var away = String(opts.awayTeam || opts.away || opts.event_away_team || 'الفريق الضيف');
  var hForm = String(opts.homeFormation || opts.home_formation || '4-3-3');
  var aForm = String(opts.awayFormation || opts.away_formation || '4-2-3-1');

  var hP = Array.isArray(opts.homePlayers) && opts.homePlayers.length ? opts.homePlayers : (opts.lineups && Array.isArray(opts.lineups.home) ? opts.lineups.home : (opts.lineups && opts.lineups.home_team && Array.isArray(opts.lineups.home_team.starting_lineups) ? opts.lineups.home_team.starting_lineups : []));
  var aP = Array.isArray(opts.awayPlayers) && opts.awayPlayers.length ? opts.awayPlayers : (opts.lineups && Array.isArray(opts.lineups.away) ? opts.lineups.away : (opts.lineups && opts.lineups.away_team && Array.isArray(opts.lineups.away_team.starting_lineups) ? opts.lineups.away_team.starting_lineups : []));

  var hCoords = korovaComputeFormationCoords_(hForm, false);
  var aCoords = korovaComputeFormationCoords_(aForm, true);

  var defs = '<linearGradient id="p-bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#0b1e15"/><stop offset="50%" stop-color="#0e2a1d"/><stop offset="100%" stop-color="#081810"/></linearGradient>' +
    '<filter id="glow-gold" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="blur"/><feFlood flood-color="#e7aa20" flood-opacity="0.6" result="color"/><feComposite in="color" in2="blur" operator="in" result="glow"/><feComposite in="SourceGraphic" in2="glow" operator="over"/></filter>' +
    '<filter id="glow-blue" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="blur"/><feFlood flood-color="#38bdf8" flood-opacity="0.6" result="color"/><feComposite in="color" in2="blur" operator="in" result="glow"/><feComposite in="SourceGraphic" in2="glow" operator="over"/></filter>';

  var pitchLines = '<rect x="60" y="45" width="690" height="390" fill="none" stroke="#ffffff" stroke-width="2" stroke-opacity="0.45"/>' +
    '<line x1="405" y1="45" x2="405" y2="435" stroke="#ffffff" stroke-width="2" stroke-opacity="0.45"/>' +
    '<circle cx="405" cy="240" r="55" fill="none" stroke="#ffffff" stroke-width="2" stroke-opacity="0.45"/>' +
    '<circle cx="405" cy="240" r="3" fill="#ffffff" fill-opacity="0.6"/>' +
    '<rect x="60" y="130" width="105" height="220" fill="none" stroke="#ffffff" stroke-width="2" stroke-opacity="0.45"/>' +
    '<rect x="60" y="175" width="40" height="130" fill="none" stroke="#ffffff" stroke-width="2" stroke-opacity="0.45"/>' +
    '<circle cx="135" cy="240" r="3" fill="#ffffff" fill-opacity="0.6"/>' +
    '<path d="M 165 195 A 55 55 0 0 1 165 285" fill="none" stroke="#ffffff" stroke-width="2" stroke-opacity="0.45"/>' +
    '<rect x="645" y="130" width="105" height="220" fill="none" stroke="#ffffff" stroke-width="2" stroke-opacity="0.45"/>' +
    '<rect x="710" y="175" width="40" height="130" fill="none" stroke="#ffffff" stroke-width="2" stroke-opacity="0.45"/>' +
    '<circle cx="675" cy="240" r="3" fill="#ffffff" fill-opacity="0.6"/>' +
    '<path d="M 645 195 A 55 55 0 0 0 645 285" fill="none" stroke="#ffffff" stroke-width="2" stroke-opacity="0.45"/>' +
    '<line x1="60" y1="140" x2="750" y2="140" stroke="#ffffff" stroke-width="1" stroke-dasharray="4,6" stroke-opacity="0.2"/>' +
    '<line x1="60" y1="340" x2="750" y2="340" stroke="#ffffff" stroke-width="1" stroke-dasharray="4,6" stroke-opacity="0.2"/>';

  var grassStripes = '';
  for (var s = 0; s < 10; s++) {
    var opacity = s % 2 === 0 ? '0.04' : '0.0';
    grassStripes += '<rect x="' + (60 + s * 69) + '" y="45" width="69" height="390" fill="#ffffff" fill-opacity="' + opacity + '"/>';
  }

  // التسميات التكتيكية الافتراضية للمراكز في حال غياب التشكيلة التفصيلية
  var homeDefaultRoles = ['GK', 'RB', 'CB', 'CB', 'LB', 'CDM', 'CM', 'CAM', 'RW', 'ST', 'LW'];
  var awayDefaultRoles = ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'ST', 'RW'];

  function renderPlayerBadge(x, y, p, isAwayTeam, index) {
    p = p || {};
    var rawName = p.player || p.name || '';
    var defaultRole = isAwayTeam ? (awayDefaultRoles[index] || 'AWAY') : (homeDefaultRoles[index] || 'HOME');
    var displayName = rawName ? formatTacticalPlayerName_(rawName) : defaultRole;
    var num = p.player_number || p.num || String(index + 1);
    var rating = (p.rating && typeof p.rating === 'object' && p.rating.num) ? String(p.rating.num) : (p.rating ? String(p.rating).trim() : '');
    var filterId = isAwayTeam ? 'url(#glow-blue)' : 'url(#glow-gold)';
    var mainGrad = isAwayTeam ? '#0284c7' : '#d97706';
    var borderCol = isAwayTeam ? '#38bdf8' : '#fbbf24';

    var ratingBadge = rating ? ('<g transform="translate(12, -12)"><rect x="-10" y="-8" width="22" height="14" rx="3" fill="#22c55e" stroke="#14532d" stroke-width="0.8"/><text x="1" y="2" text-anchor="middle" font-size="8.5" font-weight="900" fill="#ffffff">' + escapeHtml_(rating) + '</text></g>') : '';

    var svgGroup = '<g transform="translate(' + x + ',' + y + ')">' +
      '<circle cx="0" cy="0" r="16" fill="' + mainGrad + '" stroke="' + borderCol + '" stroke-width="2.5" filter="' + filterId + '"/>' +
      '<text x="0" y="5" text-anchor="middle" font-family="sans-serif" font-size="11.5" font-weight="900" fill="#ffffff">' + escapeHtml_(num) + '</text>' +
      ratingBadge +
      '<rect x="-46" y="19" width="92" height="18" rx="4" fill="#0b1118" fill-opacity="0.92" stroke="#1f2d3d" stroke-width="0.8"/>' +
      '<text x="0" y="32" text-anchor="middle" font-family="sans-serif" font-size="9.5" font-weight="800" fill="#ffffff">' + escapeHtml_(displayName) + '</text>' +
      '</g>';
    return svgGroup;
  }

  var playersSvg = '';
  for (var hi = 0; hi < Math.min(11, hCoords.length); hi++) {
    var hp = hP[hi] || null;
    playersSvg += renderPlayerBadge(hCoords[hi][0], hCoords[hi][1], hp, false, hi);
  }

  for (var ai = 0; ai < Math.min(11, aCoords.length); ai++) {
    var ap = aP[ai] || null;
    playersSvg += renderPlayerBadge(aCoords[ai][0], aCoords[ai][1], ap, true, ai);
  }

  // Header with triple anchor positioning: Left (Home) - Center (Icon) - Right (Away)
  var header = '<rect x="0" y="0" width="810" height="42" fill="#070c12" fill-opacity="0.95"/>' +
    '<text x="25" y="26" font-family="sans-serif" font-size="13" font-weight="900" fill="#e7aa20" letter-spacing="1">KOROVA TACTICS</text>' +
    '<text x="360" y="27" text-anchor="end" font-family="sans-serif" font-size="14.5" font-weight="900" fill="#fbbf24">' +
    escapeHtml_(home) + ' <tspan fill="#f1f5f9" font-size="12" unicode-bidi="bidi-override" direction="ltr">&#x200E;(' + escapeHtml_(hForm) + ')&#x200E;</tspan></text>' +
    '<text x="405" y="27" text-anchor="middle" font-family="sans-serif" font-size="14.5" font-weight="900" fill="#94a3b8">⚔️</text>' +
    '<text x="450" y="27" text-anchor="start" font-family="sans-serif" font-size="14.5" font-weight="900" fill="#38bdf8">' +
    '<tspan fill="#f1f5f9" font-size="12" unicode-bidi="bidi-override" direction="ltr">&#x200E;(' + escapeHtml_(aForm) + ')&#x200E;</tspan> ' + escapeHtml_(away) + '</text>' +
    '<text x="785" y="26" text-anchor="end" font-family="sans-serif" font-size="12" font-weight="700" fill="#94a3b8">التشكيل والتمركز الأساسي</text>';

  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 810 475" width="100%" height="auto" style="border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,0.5);margin:20px 0 24px">' +
    '<defs>' + defs + '</defs>' +
    '<rect x="0" y="0" width="810" height="475" rx="12" fill="url(#p-bg)"/>' +
    grassStripes + pitchLines + header + playersSvg + '</svg>';
}

function korovaFormatTacticalContentHtml_(text) {
  if (!text) return '';
  var s = escapeHtml_(String(text));

  // 1. تحويل الماركداون العريض إلى strong منسق
  s = s.replace(/\*\*([^\*]+)\*\*/g, '<strong style="color:#ffffff;font-weight:800">$1</strong>');
  s = s.replace(/__([^_]+)__/g, '<strong style="color:#ffffff;font-weight:800">$1</strong>');

  // 2. ضبط المصطلحات الإنجليزية والأرقام والنتائج داخل الأقواس لتفادي انقلاب الأقواس والنتائج في RTL
  s = s.replace(/[\u200E\u200F]?\(([A-Za-z0-9\s\-\:\&\%_+.,]+)\)[\u200E\u200F]?/g, function(match, inner) {
    return '<span dir="ltr" style="display:inline-block;direction:ltr">&#x200E;(' + inner + ')&#x200E;</span>';
  });

  return s;
}

function korovaFormatTacticalMarkdownToHtml_(markdownText) {
  if (!markdownText) return '';
  var lines = String(markdownText).replace(/\r\n/g, '\n').split('\n');
  var html = [];
  var currentParagraph = [];

  function flushParagraph() {
    if (currentParagraph.length > 0) {
      var pText = currentParagraph.join(' ').trim();
      if (pText) {
        html.push('<p style="margin:0 0 18px;line-height:2.05;color:#e2e8f0;font-size:16.5px;text-align:justify">' + korovaFormatTacticalContentHtml_(pText) + '</p>');
      }
      currentParagraph = [];
    }
  }

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line) {
      flushParagraph();
      continue;
    }

    if (line.indexOf('## ') === 0 || line.indexOf('### ') === 0) {
      flushParagraph();
      var headingText = line.replace(/^#{2,3}\s*/, '').trim();
      html.push('<h3 style="color:#e7aa20;font-size:19.5px;font-weight:800;margin:32px 0 14px;border-bottom:2px solid #233242;padding-bottom:8px;display:flex;align-items:center;gap:8px;line-height:1.5">' + korovaFormatTacticalContentHtml_(headingText) + '</h3>');
    } else if (line.indexOf('• ') === 0 || line.indexOf('- ') === 0 || line.indexOf('* ') === 0) {
      flushParagraph();
      var bulletText = line.replace(/^[•\-\*]\s*/, '').trim();
      html.push('<div style="background:#0e1722;border-right:3px solid #38bdf8;border-radius:6px;padding:12px 14px;margin:0 0 12px;font-size:15px;line-height:1.8;color:#cbd5e1">' + korovaFormatTacticalContentHtml_(bulletText) + '</div>');
    } else {
      currentParagraph.push(line);
    }
  }
  flushParagraph();
  return html.join('\n');
}

function korovaIsMatchEligibleForAnalysis_(m) {
  if (!m) return false;

  var home = String(m.home || '').trim();
  var away = String(m.away || '').trim();
  var comp = String(m.league_name || '').trim();
  var stageCup = String((m && (m.stage_name || '')) + ' ' + (m && (m.round || ''))).trim();
  if (/\u0643\u0623\u0633|\u0643\u0627\u0633|cup|super|\u0633\u0648\u0628\u0631|\u062f\u0631\u0639|shield/i.test(stageCup) && !/\u0643\u0623\u0633|\u0643\u0627\u0633|cup|\u0633\u0648\u0628\u0631|\u062f\u0631\u0639/i.test(comp)) comp = stageCup.split(/\s+/).slice(0, 5).join(' ');

  // 1. استبعاد الكيان الصهيوني استبعاداً مطلقاً
  if (home.indexOf('إسرائيل') >= 0 || away.indexOf('إسرائيل') >= 0 || comp.indexOf('إسرائيل') >= 0 ||
      home.indexOf('اسرائيل') >= 0 || away.indexOf('اسرائيل') >= 0 || comp.indexOf('اسرائيل') >= 0) {
    return false;
  }

  // 2. استبعاد الدوري الجزائري المحلي (الرابطة الأولى / المحترفة / الكأس المحلية)
  var algerianDomestic = ['الدوري الجزائري', 'الرابطة المحترفة', 'الرابطة الأولى', 'الرابطة الثانية', 'Ligue 1 Mobilis', 'Ligue 1 Pro', 'كأس الجزائر'];
  if (algerianDomestic.some(function(d){ return comp.indexOf(d) >= 0; })) {
    return false;
  }

  // 3. استبعاد المواجهات المغمورة والوديات الضعيفة
  var obscureTerms = ['غواتيمالا', 'سورينام', 'بيليز', 'باربادوس', 'دومينيكا', 'غوام', 'Guatemala', 'Suriname'];
  if (obscureTerms.some(function(o){ return home.indexOf(o) >= 0 || away.indexOf(o) >= 0; })) {
    // مسموح بها فقط في العينات التجريبية اليدوية
    return false;
  }

  // 4. منتخبات شمال إفريقيا الكبرى (أولوية مطلقة)
  var northAfricanNations = [
    'الجزائر', 'المنتخب الجزائري', 'منتخب الجزائر',
    'مصر', 'المنتخب المصري', 'منتخب مصر',
    'المغرب', 'المنتخب المغربي', 'منتخب المغرب',
    'تونس', 'المنتخب التونسي', 'منتخب تونس'
  ];
  var isNorthAfricaMatch = northAfricanNations.some(function(t) {
    return home.indexOf(t) >= 0 || away.indexOf(t) >= 0;
  });
  if (isNorthAfricaMatch) return true;

  // 5. البطولات القارية والعالمية والدوريات الكبرى
  var majorCompetitions = [
    'دوري أبطال أوروبا', 'الدوري الإنجليزي الممتاز', 'الدوري الإسباني', 'الدوري الإيطالي',
    'الدوري الألماني', 'الدوري الفرنسي', 'دوري أبطال إفريقيا',
    'كأس العالم', 'تصفيات كأس العالم', 'كأس أمم إفريقيا', 'تصفيات كأس أمم إفريقيا',
    'كأس أمم أوروبا', 'تصفيات كأس أمم أوروبا', 'دوري الأمم الأوروبية', 'كأس العالم للأندية',
    'كأس السوبر الأوروبي', 'كأس السوبر الإفريقي'
  ];
  var isMajorComp = majorCompetitions.some(function(c){ return comp.indexOf(c) >= 0; });

  // 6. أندية ومنتخبات الصفوة العالمية
  var eliteClubsAndNations = [
    /* إسبانيا */ 'ريال مدريد', 'برشلونة', 'أتلتيكو مدريد',
    /* إنجلترا */ 'مانشستر سيتي', 'ليفربول', 'أرسنال', 'تشيلسي', 'مانشستر يونايتد', 'توتنهام', 'نيوكاسل', 'أستون فيلا',
    /* ألمانيا */ 'بايرن ميونخ', 'بوروسيا دورتموند', 'باير ليفركوزن', 'لايبزيغ',
    /* إيطاليا */ 'إنتر ميلان', 'إيه سي ميلان', 'ميلان', 'يوفنتوس', 'نابولي', 'روما', 'أتالانتا',
    /* فرنسا */ 'باريس سان جيرمان', 'موناكو', 'مارسيليا', 'ليون',
    /* كبار إفريقيا والعرب في البطولات القارية */ 'النادي الأهلي', 'الأهلي', 'الزمالك', 'الترجي', 'الوداد', 'الرجاء', 'الهلال', 'النصر', 'الاتحاد',
    /* منتخبات عالمية كبرى */ 'فرنسا', 'إسبانيا', 'ألمانيا', 'إنجلترا', 'البرازيل', 'الأرجنتين', 'البرتغال', 'إيطاليا', 'هولندا', 'كرواتيا', 'بلجيكا', 'كوريا الجنوبية', 'اليابان', 'السعودية'
  ];

  var isEliteTeam = eliteClubsAndNations.some(function(t){ return home.indexOf(t) >= 0 || away.indexOf(t) >= 0; });

  if (isMajorComp && isEliteTeam) return true;
  if (comp.indexOf('دوري أبطال أوروبا') >= 0 || comp.indexOf('كأس العالم') >= 0 || comp.indexOf('كأس أمم إفريقيا') >= 0 || comp.indexOf('كأس أمم أوروبا') >= 0) return true;

  return false;
}

function korovaRankMatchForTacticalAnalysis_(m) {
  if (!m || !korovaIsMatchEligibleForAnalysis_(m)) return -1;
  var comp = String(m.league_name || '').trim();
  var h = String(m.home || '').trim();
  var a = String(m.away || '').trim();
  var score = 10;

  var isNorthAfrica = ['الجزائر', 'مصر', 'المغرب', 'تونس'].some(function(t) {
    return h.indexOf(t) >= 0 || a.indexOf(t) >= 0;
  });
  if (isNorthAfrica) score += 120;

  if (comp.indexOf('أبطال أوروبا') >= 0 || comp.indexOf('كأس العالم') >= 0) score += 100;
  else if (comp.indexOf('أمم إفريقيا') >= 0 || comp.indexOf('أمم أوروبا') >= 0) score += 85;
  else if (comp.indexOf('الممتاز') >= 0 || comp.indexOf('الإسباني') >= 0) score += 75;
  else if (comp.indexOf('الإيطالي') >= 0 || comp.indexOf('الألماني') >= 0 || comp.indexOf('الفرنسي') >= 0 || comp.indexOf('أبطال إفريقيا') >= 0) score += 65;
  else if (comp.indexOf('تصفيات') >= 0 || comp.indexOf('الأمم الأوروبية') >= 0) score += 60;
  else if (comp.indexOf('ودية') >= 0 && isNorthAfrica) score += 50;

  var topClubs = ['ريال مدريد', 'برشلونة', 'مانشستر سيتي', 'ليفربول', 'بايرن ميونخ', 'باريس سان جيرمان', 'أرسنال', 'إنتر ميلان', 'يوفنتوس', 'ميلان', 'الأهلي', 'الترجي', 'الوداد', 'الرجاء'];
  var hTop = topClubs.some(function(t){ return h.indexOf(t) >= 0; });
  var aTop = topClubs.some(function(t){ return a.indexOf(t) >= 0; });
  if (hTop && aTop) score += 40;
  else if (hTop || aTop) score += 20;

  return score;
}

/* قسم التبديلات حقيقة من Worker، وليس فقرة اختيارية يكتبها AI أو يحذفها.
   لا نخمّن سبب التبديل ولا دقيقة غير موجودة؛ نعرض الواصلين فقط. */
function korovaTacticalSubstitutionSection_(events) {
  var subs = (Array.isArray(events) ? events : []).filter(function(e) {
    return e && e.type === 'sub' && (String(e.player_in || '').trim() || String(e.player_out || '').trim());
  }).slice();
  function minute(e) {
    var m = String(e && e.time || '').match(/\d+/g) || [];
    return m.length ? Number(m[0]) + (m[1] ? Number(m[1]) / 100 : 0) : Number.MAX_SAFE_INTEGER;
  }
  subs.sort(function(a, b) { return minute(a) - minute(b); });
  if (!subs.length) return '';
  var lines = subs.map(function(s) {
    var time = String(s.time || '').trim(), pIn = String(s.player_in || '').trim(), pOut = String(s.player_out || '').trim();
    var action = pIn && pOut ? ('دخول ' + pIn + ' بدلاً من ' + pOut) : (pIn ? ('دخول ' + pIn) : ('خروج ' + pOut));
    return '• ' + (time ? ('د.' + time + ': ') : '') + action + (s.team ? (' (' + String(s.team).trim() + ')') : '');
  });
  return '## 5. 🔄 التبديلات\n\n' + lines.join('\n\n');
}

function korovaEnsureTacticalSubstitutions_(text, events) {
  var t = String(text == null ? '' : text);
  var section = korovaTacticalSubstitutionSection_(events);
  var existing = korovaAiExtractSection_(t, 5);
  if (existing) t = t.replace(existing, '');
  if (section) {
    var sixth = korovaAiExtractSection_(t, 6);
    if (sixth) t = t.replace(sixth, function() { return section + '\n\n' + sixth; });
    else t = t.replace(/\s+$/g, '') + (t.trim() ? '\n\n' : '') + section;
  }
  return t.replace(/\n{3,}/g, '\n\n').trim();
}

function korovaGenerateFallbackTacticalText_(home, away, result, comp, notes, stats, events, potm, context) {
  var resStr = result ? ('(' + result + ')') : '';
  events = events || [];
  context = context || {};
  stats = stats || {};

  function parseTime(t) {
    if (!t) return 0;
    var str = String(t).trim();
    var m = str.match(/(\d+)(?:\+(\d+))?/);
    if (!m) return 0;
    return parseInt(m[1], 10) + (m[2] ? parseInt(m[2], 10) * 0.1 : 0);
  }

  // ترتيب الأحداث تصاعدياً وبدقة زمنية من الأقدم إلى الأحدث
  events.sort(function(a, b) {
    return parseTime(a.time) - parseTime(b.time);
  });

  var isNational = (comp.indexOf('منتخب') >= 0 || comp.indexOf('دولي') >= 0 || comp.indexOf('أمم') >= 0 || comp.indexOf('عالم') >= 0 || comp.indexOf('تصفيات') >= 0);
  var homePrefix = (home.indexOf('منتخب') >= 0 || home.indexOf('فريق') >= 0 || home.indexOf('نادي') >= 0) ? home : (isNational ? ('منتخب ' + home) : ('فريق ' + home));
  var awayPrefix = (away.indexOf('منتخب') >= 0 || away.indexOf('فريق') >= 0 || away.indexOf('نادي') >= 0) ? away : (isNational ? ('منتخب ' + away) : ('فريق ' + away));

  var scoreParts = String(result || '').split(/[-\:]/).map(function(s){ return parseInt(s.trim(), 10); });
  var hScore = !isNaN(scoreParts[0]) ? scoreParts[0] : 0;
  var aScore = !isNaN(scoreParts[1]) ? scoreParts[1] : 0;

  var winnerName = hScore > aScore ? homePrefix : (aScore > hScore ? awayPrefix : '');
  var loserName = hScore > aScore ? awayPrefix : (aScore > hScore ? homePrefix : '');
  var isDraw = hScore === aScore;

  var goals = events.filter(function(e){ return e.type === 'goal'; });

  // 1. القصة والملخص التنفيذي
  var pSummary = '';
  var p1 = '';

  if (!isDraw && goals.length >= 2 && goals[0].team && ((hScore > aScore && goals[0].team.indexOf(away) >= 0) || (aScore > hScore && goals[0].team.indexOf(home) >= 0))) {
    var firstGoal = goals[0];
    var firstGoalTimeStr = firstGoal.time ? ('في د.' + firstGoal.time) : '';
    var winGoals = goals.filter(function(g){ return (hScore > aScore ? g.team.indexOf(home) >= 0 : g.team.indexOf(away) >= 0); });
    var winGoalDetails = winGoals.map(function(g){ return g.player + (g.time ? ' (' + g.time + '\')' : ''); }).join(' و');

    pSummary = 'قلب ' + winnerName + ' تأخره أمام ' + loserName + ' ليحقق الفوز بنتيجة ' + resStr + ' لحساب ' + comp + '، بعدما تقدم ' + loserName + ' أولاً بهدف ' + firstGoal.player + ' ' + firstGoalTimeStr + '، قبل أن يرد ' + winnerName + ' بثنائية ' + winGoalDetails + '.';

    p1 = '## 1. ♟️ القصة الرئيسية للمباراة\n\n' +
      'حقق ' + winnerName + ' انتصاراً مستحقاً على ' + loserName + ' بنتيجة ' + resStr + ' لحساب ' + comp + '. ' +
      'باغت ' + loserName + ' أصحاب الأرض بهدف مبكر سجله ' + firstGoal.player + ' في د.' + firstGoal.time + '، غير أن ' + winnerName + ' فرض سيطرته تدريجياً على منطقة العمليات واستعاد توازنه عبر الضغط الهجومي المتواصل ليدك شباك منافسه بهدفي العودة والحسم.';
  } else if (!isDraw) {
    if (!goals.length) {
      pSummary = 'فاز ' + winnerName + ' على ' + loserName + ' بنتيجة ' + resStr + ' لحساب ' + comp + ' وفق النتيجة النهائية المتاحة.';
      p1 = '## 1. ♟️ القصة الرئيسية للمباراة\n\n' +
        'انتهت المباراة بفوز ' + winnerName + ' على ' + loserName + ' بنتيجة ' + resStr + ' لحساب ' + comp + '. تفاصيل مسجلي الأهداف ومجريات اللعب غير متوفرة من المصدر، لذلك لا ننسب الأهداف ولا نفترض سيناريو المباراة.';
    } else {
      pSummary = 'حسم ' + winnerName + ' الفوز بنتيجة ' + resStr + ' أمام ' + loserName + ' لحساب ' + comp + ' في مواجهة شهدت فاعلية هجومية وصراعاً تكتيكياً متواصلاً.';
      p1 = '## 1. ♟️ القصة الرئيسية للمباراة\n\n' +
        'فاز ' + winnerName + ' على ' + loserName + ' بنتيجة ' + resStr + ' لحساب ' + comp + '. اتسمت المواجهة بندية متكافئة وصراع في خط الوسط، وصنعت الفاعلية الهجومية الفارق بترجمة الفرص المتاحة إلى أهداف حاسمة.';
    }
  } else {
    pSummary = 'انتهت مباراة ' + homePrefix + ' ضد ' + awayPrefix + ' بالتعادل (' + (result || '0 - 0') + ') لحساب ' + comp + ' وسط توازن تكتيكي بين الطرفين.';
    p1 = '## 1. ♟️ القصة الرئيسية للمباراة\n\n' +
      'فرض الانضباط التكتيكي والتقارب الدفاعي التعادل (' + (result || '0 - 0') + ') بين ' + homePrefix + ' و' + awayPrefix + ' لحساب ' + comp + '، حيث اتسم اللقاء بصراع محتدم في خط الوسط وإغلاق المساحات.';
  }

  // 2. تسلسل الأحداث
  var eventBullets = [];
  events.forEach(function(e) {
    var t = e.time ? ('د.' + e.time + ': ') : '';
    if (e.type === 'goal') {
      var assistStr = e.assist ? (' (صناعة: ' + e.assist + ')') : '';
      var penStr = e.reason ? (' [' + e.reason + ']') : '';
      eventBullets.push('• ' + t + 'هدف ' + (e.player || '') + assistStr + penStr + ' (' + (e.team || '') + ')');
    } else if (e.type === 'card' && (e.card_type === 'red' || (e.reason || '').indexOf('حمراء') >= 0 || (e.reason || '').indexOf('طرد') >= 0)) {
      eventBullets.push('• ' + t + 'طرد ' + (e.player || '') + ' (' + (e.team || '') + ')');
    } else if (e.type === 'card') {
      eventBullets.push('• ' + t + 'إنذار ' + (e.player || '') + ' (' + (e.team || '') + ')');
    } else if (e.type === 'sub') {
      eventBullets.push('• ' + t + 'تبديل: دخول ' + e.player_in + ' بدلاً من ' + e.player_out + ' (' + (e.team || '') + ')');
    }
  });
  var noEventsText = (hScore + aScore > 0) ? ('• النتيجة النهائية ' + resStr + ' مؤكدة، لكن تفاصيل الأهداف والأحداث غير متوفرة من المصدر.') : '• انتهت المباراة بلا أهداف؛ لا تتوفر أحداث إضافية من المصدر.';
  var p2 = '## 2. ⏱️ تسلسل الأحداث\n\n' + (eventBullets.length ? eventBullets.join('\n\n') : noEventsText);

  // 3. تحليل الأرقام التكتيكية — لا نفسّر مؤشراً مكتوباً كـ«غير متوفر».
  function statOk(v) {
    var s = String(v == null ? '' : v).trim();
    return !!s && s.indexOf('غير متوفر') === -1 && isFinite(parseFloat(s));
  }
  var p3Parts = [];
  if (statOk(stats.home_possession) && statOk(stats.away_possession)) {
    p3Parts.push('سجل ' + homePrefix + ' نسبة استحواذ بلغت (' + stats.home_possession + ' مقابل ' + stats.away_possession + ') لـ ' + awayPrefix + '.');
  }
  if (statOk(stats.home_xg) && statOk(stats.away_xg)) {
    p3Parts.push('بلغت الأهداف المتوقعة xG (' + stats.home_xg + ' مقابل ' + stats.away_xg + ').');
  } else {
    p3Parts.push('الأهداف المتوقعة xG غير متوفرة من المصدر.');
  }
  if (statOk(stats.home_shots_on_target) && statOk(stats.away_shots_on_target)) {
    p3Parts.push('بلغت التسديدات على المرمى (' + stats.home_shots_on_target + ' مقابل ' + stats.away_shots_on_target + ').');
  }
  if (statOk(stats.home_ppda) && statOk(stats.away_ppda)) {
    var hPPDA = parseFloat(stats.home_ppda), aPPDA = parseFloat(stats.away_ppda);
    var hPressDesc = hPPDA < 8.0 ? 'ضغطاً عالياً ومتقدماً (High Pressing)' : (hPPDA <= 12.0 ? 'كتلة متوسطة متوازنة (Mid-Block)' : 'كتلة دفاعية منخفضة (Low-Block)');
    var aPressDesc = aPPDA < 8.0 ? 'ضغطاً عالياً ومتقدماً' : (aPPDA <= 12.0 ? 'كتلة متوسطة' : 'كتلة منخفضة');
    p3Parts.push('يدل مؤشر حدة الضغط PPDA (' + stats.home_ppda + ' لـ ' + homePrefix + ' و' + stats.away_ppda + ' لـ ' + awayPrefix + ') على ' + hPressDesc + ' و' + aPressDesc + '.');
  } else {
    p3Parts.push('مؤشر PPDA غير متوفر من المصدر.');
  }
  if (statOk(stats.home_pass_acc) && statOk(stats.away_pass_acc)) {
    p3Parts.push('بلغت دقة التمرير ' + stats.home_pass_acc + ' مقابل ' + stats.away_pass_acc + '.');
  }
  if (statOk(stats.home_ground_duels_won) && statOk(stats.away_ground_duels_won)) {
    p3Parts.push('بلغت الصراعات الأرضية المكسوبة ' + stats.home_ground_duels_won + ' مقابل ' + stats.away_ground_duels_won + '.');
  }
  var p3 = '## 3. 📊 ماذا تقول الأرقام\n\n' + p3Parts.join(' ');

  // 4. تقييم أبرز اللاعبين
  var p4Players = [];
  if (potm) {
    p4Players.push('• **' + potm + ':** رجل اللقاء بأعلى تقييم فني في المواجهة.');
  }
  if (goals.length) {
    goals.forEach(function(g) {
      if (!potm || potm.indexOf(g.player) === -1) {
        p4Players.push('• **' + g.player + ':** صاحب هدف في د.' + g.time + (g.reason ? ' (' + g.reason + ')' : '') + ' لصالح ' + g.team + '.');
      }
    });
  }
  var p4 = '## 4. 🌟 تقييم أبرز اللاعبين\n\n' + (p4Players.length ? p4Players.join('\n\n') : '• لا تتوفر بيانات كافية لتقييم لاعبين بعينهم.');

  // 5. التبديلات — نفس البناء الحتمي المستعمل في الحارس النهائي.
  var p5 = korovaTacticalSubstitutionSection_(events);

  // 6. ماذا بعد؟
  var p6 = '## 6. 🔮 ماذا بعد؟\n\n' +
    (isDraw ? 'انتهت المباراة بالتعادل؛ لا تتوفر في هذا المصدر معلومات إضافية عن الاستحقاق القادم.' :
      (!goals.length && !statOk(stats.home_possession) ? 'النتيجة النهائية مسجلة، ولا تتوفر بيانات كافية لاستنتاج أثر فني أعمق أو الحديث عن المباراة القادمة.' :
        'تمنح النتيجة ' + winnerName + ' دفعة معنوية هامة لمواصلة العمل الفني، بينما يتطلع ' + loserName + ' لتصحيح الأخطاء الدفاعية في الاستحقاقات القادمة.'));

  var sections = [pSummary, p1, p2, p3, p4];
  if (p5) sections.push(p5);
  sections.push(p6);

  return sections.join('\n\n');
}

function korovaBuildTacticalArticle_(opts) {
  opts = opts || {};
  var home = String(opts.homeTeam || opts.home || opts.event_home_team || 'الفريق المضيف').trim();
  var away = String(opts.awayTeam || opts.away || opts.event_away_team || 'الفريق الضيف').trim();
  var result = String(opts.result || (opts.home_score != null && opts.away_score != null ? opts.home_score + ' - ' + opts.away_score : '')).trim();
  var comp = String(opts.competition || opts.league_name || opts.league || 'مباراة رسمية').trim();
  var notes = String(opts.tacticalNotes || opts.insights || '').trim();
  var heroImg = String(opts.image || opts.heroImage || opts.highlight_image || '').trim();
  var rawStats = opts.stats || opts.statistics || {};
  var stats = korovaParseMatchStatistics_(rawStats);
  var statsSource = String(opts.statsSource || '').trim();
  var matchId = String(opts.matchId || '').trim();
  var events = Array.isArray(opts.events) ? opts.events : [];
  
  // استخراج تشكيلات الفريقين وأسماء اللاعبين الحية
  var homePlayers = [];
  var awayPlayers = [];
  var homeFormation = opts.homeFormation || opts.home_formation || '';
  var awayFormation = opts.awayFormation || opts.away_formation || '';

  if (opts.lineups) {
    var ht = opts.lineups.home_team || opts.lineups.home || {};
    var at = opts.lineups.away_team || opts.lineups.away || {};
    if (Array.isArray(ht.starting_lineups)) homePlayers = ht.starting_lineups;
    else if (Array.isArray(ht)) homePlayers = ht;

    if (Array.isArray(at.starting_lineups)) awayPlayers = at.starting_lineups;
    else if (Array.isArray(at)) awayPlayers = at;

    if (!homeFormation && ht.formation) homeFormation = ht.formation;
    if (!awayFormation && at.formation) awayFormation = at.formation;
  }
  if (!homePlayers.length && Array.isArray(opts.homePlayers)) homePlayers = opts.homePlayers;
  if (!awayPlayers.length && Array.isArray(opts.awayPlayers)) awayPlayers = opts.awayPlayers;
  opts.homePlayers = homePlayers;
  opts.awayPlayers = awayPlayers;
  opts.homeFormation = homeFormation || '4-3-3';
  opts.awayFormation = awayFormation || '4-2-3-1';

  var potm = '';
  if (typeof opts.potm === 'string') potm = opts.potm;
  else if (opts.potm && opts.potm.name) {
    potm = (typeof opts.potm.name === 'object' ? (opts.potm.name.fullName || opts.potm.name.firstName + ' ' + opts.potm.name.lastName) : opts.potm.name);
    if (opts.potm.rating && opts.potm.rating.num) potm += ' (تقييم ' + opts.potm.rating.num + ')';
  } else if (opts.player_of_the_match && opts.player_of_the_match.name) {
    potm = opts.player_of_the_match.name;
  }
  
  var context = opts.context || {
    date: opts.date || '2026-10-06',
    round: opts.round || comp,
    venue: opts.venue || opts.stadium || '',
    referee: opts.referee || ''
  };

  home = korovaSanitizeEntityNames_(home);
  away = korovaSanitizeEntityNames_(away);
  comp = korovaSanitizeEntityNames_(comp);
  notes = korovaSanitizeEntityNames_(notes);
  potm = korovaSanitizeEntityNames_(potm);

  function korovaFormatWinVerb_(teamName) {
    var t = String(teamName || '').trim();
    if (t.indexOf('منتخب') === 0 || t.indexOf('نادي') === 0 || t.indexOf('فريق') === 0) return 'يفوز على';
    if (/^(ريال|برشلونة|مانشستر|بايرن|أرسنال|ليفربول|باريس|تشيلسي|إنتر|ميلان|يوفنتوس|أتلتيكو|الهلال|النصر|الاتحاد|الأهلي|الزمالك|الترجي|الوداد|الرجاء|شباب بلوزداد|مولودية|اتحاد العاصمة|وفاق سطيف|شبيبة)/i.test(t)) {
      return 'يفوز على';
    }
    return 'تفوز على';
  }

  var scoreParts = result.split(/[-\:]/).map(function(s){ return s.trim(); });
  var homeScore = scoreParts[0] || '0';
  var awayScore = scoreParts[1] || '0';

  var isBigClash = (comp.indexOf('أبطال أوروبا') >= 0 || comp.indexOf('كلاسيكو') >= 0 || comp.indexOf('الممتاز') >= 0 || comp.indexOf('العالم') >= 0 || comp.indexOf('أمم إفريقيا') >= 0);
  var title = home + ' ' + korovaFormatWinVerb_(home) + ' ' + away + ' ' + (result ? '(' + result + ')' : '') + ' في ' + comp;
  if (parseInt(homeScore, 10) === parseInt(awayScore, 10)) {
    title = 'تعادل ' + home + ' و' + away + ' ' + (result ? '(' + result + ')' : '') + ' في ' + comp;
  } else if (parseInt(awayScore, 10) > parseInt(homeScore, 10)) {
    title = away + ' ' + korovaFormatWinVerb_(away) + ' ' + home + ' ' + (result ? '(' + result + ')' : '') + ' في ' + comp;
  }

  // توليد بطاقة الغلاف 1200x630
  var scorecardSvg = korovaGenerateTacticalScorecardSvg_({
    homeTeam: home,
    awayTeam: away,
    homeScore: homeScore,
    awayScore: awayScore,
    competition: comp,
    stadium: context.venue,
    referee: context.referee,
    date: context.date,
    potm: potm
  });

  // اللوحة الرسمية: التشكيل والتمركز الأساسي الحي
  var svgBoard = korovaGenerateTacticalBoardSvg_({
    home: home,
    away: away,
    homeTeam: home,
    awayTeam: away,
    homeFormation: opts.homeFormation || opts.home_formation || (opts.lineups && opts.lineups.home_team && opts.lineups.home_team.formation) || '4-3-3',
    awayFormation: opts.awayFormation || opts.away_formation || (opts.lineups && opts.lineups.away_team && opts.lineups.away_team.formation) || '4-2-3-1',
    lineups: opts.lineups,
    homePlayers: opts.homePlayers,
    awayPlayers: opts.awayPlayers
  });

  var sysPrompt = 'اكتب فقط ما هو موجود حرفياً في البيانات المعطاة. أي معلومة غير موجودة (صانع الهدف، طريقة التسجيل، نوع البطاقة، التبديلات، أسباب الأداء) لا تذكرها ولا تخمنها ولا تستنتجها نهائياً. مقال قصير وصحيح ومباشر أفضل من مقال طويل فيه تخمين. رتب الأحداث دائماً من الأقدم للأحدث.\n\n' +
    'أنت كبير المحللين التكتيكيين في منصة «كوروفا سبور» (korovasa.blogspot.com).\n' +
    'المهمة: كتابة مقال تحليلي تكتيكي واقعي، مباشر ودقيق يفكك مواجهة ' + home + ' ضد ' + away + ' لحساب ' + comp + ' اعتماداً حصرياً على البيانات المعطاة دون أي زيادة.\n\n' +
    '## قواعد صارمة:\n' +
    '1. إذا كان حقل فارغاً احذفه كلياً دون أي عبارات بديلة أو تخمين.\n' +
    '2. رتب الأحداث بالدقائق تصاعدياً من الأقدم للأحدث.\n' +
    '3. كل رقم يظهر في النص يجب أن يطابق حرفياً جدول البيانات (الاستحواذ، xG، PPDA، الصراعات، دقة التمرير).\n' +
    '4. تفسير PPDA: أقل من 8 = ضغط عالٍ، 8 إلى 12 = كتلة متوسطة، أكثر من 12 = كتلة منخفضة.\n' +
    '5. مصدر الأرقام: ' + (statsSource || 'البيانات الممررة فقط') + '. لا تذكر مصدرًا آخر ولا تحسب مؤشرات جديدة.\n' +
    '6. يُمنع منعاً باتاً ذكر لفظ «إسرائيل» ويُستبدل دائماً بـ «الكيان» أو «الكيان الصهيوني»، ويُمنع وضع علم الكيان 🇮🇱 نهائياً.\n' +
    '7. يُمنع ذكر طلحة أحمد نهائياً.\n\n' +
    '## هيكل المقال الإلزامي:\n' +
    '• ملخص في سطرين إلى 3 أسطر (النتيجة، المنعطف، أبرز لاعب بالأرقام).\n' +
    '• ## 1. ♟️ القصة الرئيسية للمباراة\n' +
    '• ## 2. ⏱️ تسلسل الأحداث\n' +
    '• ## 3. 📊 ماذا تقول الأرقام\n' +
    '• ## 4. 🌟 تقييم أبرز اللاعبين\n' +
    '• ## 5. 🔄 التبديلات (فقط إن وجدت بالأسماء في البيانات)\n' +
    '• ## 6. 🔮 ماذا بعد؟';

  var eventsSummary = '';
  if (events && events.length) {
    eventsSummary = events.map(function(e) {
      var t = e.time ? (' (د.' + e.time + ')') : '';
      if (e.type === 'goal') return '⚽ هدف: ' + (e.player || '') + t + (e.assist ? ' [صناعة: ' + e.assist + ']' : '') + ' {' + (e.team || '') + '}';
      if (e.type === 'card' && (e.card_type === 'red' || (e.reason || '').indexOf('حمراء') >= 0 || (e.reason || '').indexOf('طرد') >= 0)) {
        return '🟥 طرد: ' + (e.player || '') + t + ' {' + (e.team || '') + '}';
      }
      if (e.type === 'card') return '🟨 إنذار: ' + (e.player || '') + t + ' {' + (e.team || '') + '}';
      if (e.type === 'var') return '🖥️ VAR: ' + (e.reason || '') + t + ' {' + (e.team || '') + '}';
      if (e.type === 'missed_penalty' || e.type === 'big_chance') return '⚠️ فرصة ضائعة: ' + (e.player || '') + t + ' {' + (e.team || '') + '}';
      if (e.type === 'sub') return '🔄 تبديل: خروج ' + (e.player_out || '') + ' ودخول ' + (e.player_in || '') + t + ' {' + (e.team || '') + '}';
      return (e.reason || e.type || '') + t;
    }).join('\n');
  }

  var userPrompt = 'المباراة: ' + home + ' ضد ' + away + '\n' +
    'النتيجة: ' + (result || 'مباراة رسمية') + '\n' +
    'البطولة: ' + comp + '\n' +
    (context.venue ? ('الملعب: ' + context.venue + '\n') : '') +
    (context.referee ? ('الحكم: ' + context.referee + '\n') : '') +
    (context.date ? ('التاريخ: ' + context.date + '\n') : '') +
    'رجل المباراة بالأرقام: ' + (potm || '') + '\n' +
    'أحداث المباراة مرتبة زمنياً:\n' + (eventsSummary || 'أهداف وتفاصيل اللقاء التكتيكية') + '\n' +
    'إحصائيات المصدر (' + (statsSource || 'الممرر') + ') — [المضيف: ' + home + ' | الضيف: ' + away + ']:\n' +
    'الاستحواذ: ' + home + ' ' + stats.home_possession + ' | ' + away + ' ' + stats.away_possession + '\n' +
    'الأهداف المتوقعة xG: ' + home + ' ' + stats.home_xg + ' | ' + away + ' ' + stats.away_xg + '\n' +
    'التسديدات على المرمى: ' + home + ' ' + stats.home_shots_on_target + ' | ' + away + ' ' + stats.away_shots_on_target + '\n' +
    'دقة التمرير: ' + home + ' ' + stats.home_pass_acc + ' | ' + away + ' ' + stats.away_pass_acc + '\n' +
    'مؤشر حدة الضغط PPDA: ' + home + ' ' + stats.home_ppda + ' | ' + away + ' ' + stats.away_ppda + '\n' +
    'الصراعات الأرضية المكسوبة: ' + home + ' ' + stats.home_ground_duels_won + ' | ' + away + ' ' + stats.away_ground_duels_won + '\n' +
    'ملاحظات إضافية:\n' + (notes || 'مباراة رسمية') + '\n\n' +
    'اكتب التحليل التكتيكي المباشر والمطابق تماماً للأرقام والبيانات أعلاه دون أي تخمين.';

  var analysisText = '';
  if (notes && notes.indexOf('## 1.') >= 0) {
    analysisText = notes;
    Logger.log('⚡ استخدام النص التحليلي المخصص والمعد مسبقاً فوراً دون انتظار.');
  } else {
    try {
      /* 🩹 v3: 4096 توكن + تكملة تلقائية إلا الموديل تقطع (korovaAiGenerateFull_) */
      var raw = korovaAiGenerateFull_(sysPrompt, userPrompt, 4096, { rounds: 2 });
      analysisText = korovaSanitizeAiText_(raw);
    } catch (e) {
      Logger.log('⚠️ تعذر Gemini في المقال التكتيكي: ' + e);
    }
  }

  var tacticalNumberFacts_ = { result: result, stats: stats, events: events, potm: potm, context: context };
  if (analysisText) {
    var aiNumberAudit_ = korovaAuditTacticalNumbers_(analysisText, tacticalNumberFacts_);
    if (!aiNumberAudit_.ok) {
      Logger.log('⛔ رفض نص AI بسبب أرقام خارج بيانات المصدر: ' + aiNumberAudit_.unknown.join(', '));
      analysisText = '';
    }
  }

  /* 🛡️ حارس النص: إذا تعذر الذكاء الاصطناعي، نولد فوراً نص التحليل التكتيكي المتطابق مع الأرقام */
  /* 🛡️ حارس النص v3: ماشي «أطول من 150 حرف» — بل **واش المقال كامل**
     (الأقسام 1,2,3,4,6 + نهاية سليمة). إلا نقص شي قسم ⇒ نكمّلو من التحليل
     الهيكلي؛ وإلا بقا ناقص ⇒ الهيكلي كامل. مستحيل يتنشر مقال مقطوع. */
  if (!korovaAiTextComplete_(analysisText)) {
    var korovaFallbackText_ = korovaGenerateFallbackTacticalText_(home, away, result, comp, notes, stats, events, potm, context);
    var korovaMerged_ = korovaAiMergeWithFallback_(analysisText, korovaFallbackText_);
    if (korovaAiTextComplete_(korovaMerged_)) {
      Logger.log('🧩 التحليل كان ناقص (' + korovaAiMissingSections_(analysisText).join(',') + ') ⇒ كمّلناه من الهيكلي (' + String(analysisText || '').length + ' ⇒ ' + korovaMerged_.length + ' حرف)');
      analysisText = korovaMerged_;
    } else {
      Logger.log('ℹ️ استخدام التحليل التكتيكي الهيكلي الموثوق البديل (كامل).');
      analysisText = korovaFallbackText_;
    }
  }

  /* فرض القسم بعد اكتمال النص: إذا AI حذف التبديلات نعيد بناءها كلها
     من Worker، وإذا اخترع قسمًا بلا بيانات نحذفه. */
  analysisText = korovaEnsureTacticalSubstitutions_(analysisText, events);

  var finalNumberAudit_ = korovaAuditTacticalNumbers_(analysisText, tacticalNumberFacts_);
  if (!finalNumberAudit_.ok) throw new Error('أرقام غير موثقة في التحليل النهائي: ' + finalNumberAudit_.unknown.join(', '));

  var parts = [];
  parts.push('<div class="ktn-news ktn-tactical-article" dir="rtl" style="font-size:16.5px;line-height:1.95;color:#e1e4e8;margin-top:14px">');
  
  if (matchId) parts.push('<!-- KOROVA_TACTICS_MATCH_ID:' + encodeURIComponent(matchId) + ';STATS_SOURCE:' + encodeURIComponent(statsSource || 'unknown') + ' -->');

  // 1. بطاقة الغلاف الرئيسية Scorecard SVG (1200x630)
  parts.push('<div style="margin:0 0 20px;max-width:100%;overflow-x:auto">' + scorecardSvg + '</div>');

  // 2. بطاقة الملخص التنفيذي السريع (Executive Match Brief)
  var goalsHtml = '';
  if (events && events.length) {
    var gList = [];
    events.forEach(function(ev) {
      if (ev.type === 'goal') {
        gList.push('⚽ ' + escapeHtml_(ev.player || '') + ' (' + (ev.time ? ev.time + "'" : '') + ')');
      }
    });
    if (gList.length) {
      goalsHtml = '<div style="font-size:13.5px;color:#cbd5e1;margin-top:12px;line-height:1.6">' + gList.join(' • ') + '</div>';
    }
  }

  var metaDetailsHtml = '<span>📅 ' + escapeHtml_(context.date || '2026-10-06') + '</span>';
  metaDetailsHtml += ' | <span>🏆 ' + escapeHtml_(comp) + '</span>';
  if (context.venue) metaDetailsHtml += ' | <span>🏟️ ' + escapeHtml_(context.venue) + '</span>';
  if (context.referee) metaDetailsHtml += ' | <span>⚖️ ' + escapeHtml_(context.referee) + '</span>';

  parts.push('<div style="background:linear-gradient(135deg, #131c26 0%, #1a2736 100%);border:1px solid #2b3d52;border-radius:12px;padding:20px;margin:0 0 24px;box-shadow:0 6px 20px rgba(0,0,0,0.3)">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #2b3d52;padding-bottom:12px;margin-bottom:14px;flex-wrap:wrap;gap:8px">' +
    '<span style="background:#e7aa20;color:#0b1118;font-weight:800;font-size:12px;padding:4px 10px;border-radius:6px;letter-spacing:0.5px">تحليل تكتيكي | KOROVA TACTICS</span>' +
    '<span style="color:#94a3b8;font-size:13px">' + metaDetailsHtml + '</span>' +
    '</div>' +
    '<div style="text-align:center;margin:12px 0 16px">' +
    '<div style="display:flex;justify-content:center;align-items:center;gap:14px;flex-wrap:wrap">' +
    '<div style="font-size:22px;font-weight:900;color:#f8fafc;display:flex;align-items:center;gap:10px"><span>' + escapeHtml_(home) + '</span><span style="background:#e7aa20;color:#0b1118;font-size:22px;font-weight:900;padding:4px 14px;border-radius:8px;min-width:32px;text-align:center">' + escapeHtml_(homeScore) + '</span></div>' +
    '<span style="color:#64748b;font-size:20px;font-weight:900">-</span>' +
    '<div style="font-size:22px;font-weight:900;color:#f8fafc;display:flex;align-items:center;gap:10px"><span style="background:#38bdf8;color:#0b1118;font-size:22px;font-weight:900;padding:4px 14px;border-radius:8px;min-width:32px;text-align:center">' + escapeHtml_(awayScore) + '</span><span>' + escapeHtml_(away) + '</span></div>' +
    '</div>' +
    (goalsHtml ? goalsHtml : '') +
    '</div>' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:12px;background:#0d1520;border-radius:8px;padding:12px;font-size:13px;border:1px solid #1f2e3f">' +
    '<div><span style="color:#94a3b8">📊 الاستحواذ:</span> <b style="color:#e7aa20">' + escapeHtml_(stats.home_possession) + '</b> - <b style="color:#38bdf8">' + escapeHtml_(stats.away_possession) + '</b></div>' +
    '<div><span style="color:#94a3b8">🎯 الأهداف المتوقعة (xG):</span> <b style="color:#e7aa20">' + escapeHtml_(stats.home_xg) + '</b> - <b style="color:#38bdf8">' + escapeHtml_(stats.away_xg) + '</b></div>' +
    '<div><span style="color:#94a3b8">⚡ حدة الضغط (PPDA):</span> <b style="color:#e7aa20">' + escapeHtml_(stats.home_ppda) + '</b> - <b style="color:#38bdf8">' + escapeHtml_(stats.away_ppda) + '</b></div>' +
    '<div><span style="color:#94a3b8">⚔️ الصراعات الأرضية:</span> <b style="color:#e7aa20">' + escapeHtml_(stats.home_ground_duels_won) + '</b> - <b style="color:#38bdf8">' + escapeHtml_(stats.away_ground_duels_won) + '</b></div>' +
    '</div>' +
    (statsSource ? '<div style="margin-top:10px;font-size:12px;color:#94a3b8;text-align:left">مصدر الأرقام: <b>' + escapeHtml_(statsSource) + '</b></div>' : '') +
    '</div>');

  // 3. اللوحة التكتيكية الرسمية للمباراة (Official Starting Tactical Board Pitch)
  // في إصلاح مقال لا تتوفر له تشكيلة حقيقية يمكن حذف اللوحة بدل عرض خطة افتراضية.
  if (!opts.hideTacticalBoard) {
    parts.push('<div style="margin:24px 0">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">' +
      '<h4 style="margin:0;font-size:16.5px;color:#e7aa20;font-weight:800">📋 التشكيل والتمركز الأساسي لكلا الفريقين</h4>' +
      '<span style="font-size:12.5px;color:#94a3b8">' + escapeHtml_(home) + ' (' + escapeHtml_(opts.homeFormation) + ') ⚔️ ' + escapeHtml_(away) + ' (' + escapeHtml_(opts.awayFormation) + ')</span>' +
      '</div>' +
      svgBoard +
      '</div>');
  }

  // 5. متن المقال التحليلي المنسق بالكامل
  var formattedBody = korovaFormatTacticalMarkdownToHtml_(analysisText);
  parts.push('<div class="ktn-tactical-body" style="margin-top:20px">' + formattedBody + '</div>');

  // 6. قسم مقالات ذات صلة (Related Articles)
  parts.push('<div style="background:#0a1017;border:1px solid #1a2736;border-radius:12px;padding:18px;margin:32px 0 20px">' +
    '<div style="font-weight:800;color:#38bdf8;font-size:15px;margin-bottom:12px;border-bottom:1px solid #1e293b;padding-bottom:6px">📌 قد يعجبك أيضاً في كوروفا سبور:</div>' +
    '<div style="display:flex;flex-direction:column;gap:10px;font-size:13.5px">' +
    '<div><a href="https://korovasa.blogspot.com/search/label/تحليل-تكتيكي" style="color:#f8fafc;text-decoration:none;font-weight:700">🏆 تصفح كافة التحليلات التكتيكية الحصرية للمباريات الكبرى</a></div>' +
    '<div><a href="https://korovasa.blogspot.com/search/label/مقالات" style="color:#94a3b8;text-decoration:none">📰 قراءات فنية وتقارير استقصائية معمقة حول خطط المدربين</a></div>' +
    '</div></div>');

  // خاتمة المقال وهوية المنصة
  parts.push('<div style="border-top:1px solid #233242;padding-top:14px;margin-top:28px;display:flex;justify-content:space-between;align-items:center;font-size:12.5px;color:#94a3b8;flex-wrap:wrap;gap:8px">' +
    '<span>✍️ حرره: <b>فريق التحليل التكتيكي</b> — موقع كوروفا سبور</span>' +
    '<span>© 2026 KOROVA SPORT | جميع الحقوق محفوظة</span>' +
    '</div>');

  parts.push('</div>');

  var html = parts.join('');

  var labels = ['تحليل-تكتيكي', 'مقالات', 'KOROVA أصلي'];
  if (home && labels.indexOf(home) === -1) labels.push(home);
  if (away && labels.indexOf(away) === -1) labels.push(away);
  if (comp && labels.indexOf(comp) === -1) labels.push(comp);

  var desc = 'تحليل مباراة ' + home + ' ضد ' + away + ' (' + result + ') لحساب ' + comp + ': الأرقام الرسمية ومنعطفات الحسم عبر منصة كوروفا سبور.';
  if (analysisText && analysisText.length > 50) {
    var firstLines = analysisText.split('\n\n')[0].replace(/^##[^\n]+/g, '').replace(/[•\*\#]/g, '').replace(/\r?\n/g, ' ').trim();
    if (firstLines.length > 30) {
      desc = firstLines;
    }
  }
  if (desc.length > 160) desc = desc.substring(0, 157) + '...';

  return {
    title: title,
    html: html,
    desc: desc,
    labels: labels,
    analysisText: analysisText,
    image: heroImg,
    stats: stats
  };
}

/* ═══════════════════════════════════════════════════════════════════
   ESPN — مصدر إحصائيات ثانٍ عندما تكون تفاصيل FotMob/Worker ناقصة.
   لا مفتاح ولا نشر من هذا المسار: scoreboard + summary فقط.
   مطابقة المباراة تكون بالبطولة والنتيجة والتوقيت؛ عند الشك نتخطى.
   ═══════════════════════════════════════════════════════════════════ */
var KOROVA_ESPN_BASE_ = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';

function korovaEspnLeagueCode_(m) {
  var key = String(m && m.league_key || '');
  var byKey = { '47': 'eng.1', '87': 'esp.1', '55': 'ita.1', '54': 'ger.1', '53': 'fra.1', '114': 'fifa.friendly' };
  if (byKey[key]) return byKey[key];
  var name = String(m && m.league_name || '').toLowerCase();
  if (/الدوري الإنجليزي|premier league/.test(name)) return 'eng.1';
  if (/الدوري الإسباني|la ?liga/.test(name)) return 'esp.1';
  if (/الدوري الإيطالي|serie a/.test(name)) return 'ita.1';
  if (/الدوري الألماني|bundesliga/.test(name)) return 'ger.1';
  if (/الدوري الفرنسي|ligue 1/.test(name)) return 'fra.1';
  if (/أبطال أوروبا|champions league/.test(name)) return 'uefa.champions';
  if (/الدوري الأوروبي|europa league/.test(name)) return 'uefa.europa';
  if (/مباريات ودية|ودية للمنتخبات|international friendly|friendly/.test(name)) return 'fifa.friendly';
  if (/الكونفدرالية الأفريقية|confederation cup/.test(name) || key === '9468') return 'caf.confed';
  if (/أبطال أفريقيا|دوري أبطال أفريقيا|caf champions/.test(name)) return 'caf.champions';
  return '';
}

function korovaEspnJson_(url) {
  if (korovaAiProp_('KT_ESPN_FALLBACK_ENABLED', '1') === '0') return null;
  for (var attempt = 1; attempt <= 2; attempt++) {
    try {
      var r = UrlFetchApp.fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) KorovaTactics/1.0', 'Accept': 'application/json' },
        muteHttpExceptions: true,
        followRedirects: true
      });
      if (r.getResponseCode() === 200) {
        var d = JSON.parse(r.getContentText());
        return d && typeof d === 'object' ? d : null;
      }
      if (r.getResponseCode() === 404) return null;
    } catch (e) {
      Logger.log('⚠️ ESPN محاولة ' + attempt + ': ' + String(e).slice(0, 180));
    }
    if (attempt < 2) Utilities.sleep(350 * attempt);
  }
  return null;
}

function korovaEspnTs_(value, algiersLocal) {
  var s = String(value || '').trim();
  if (!s) return 0;
  if (algiersLocal && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) s += ':00';
    s += '+01:00';
  }
  var t = Date.parse(s);
  return isFinite(t) ? t : 0;
}

function korovaEspnSides_(event) {
  var comps = event && event.competitions && event.competitions[0] && event.competitions[0].competitors;
  var list = Array.isArray(comps) ? comps : [];
  return {
    home: list.find(function(c){ return c && c.homeAway === 'home'; }) || null,
    away: list.find(function(c){ return c && c.homeAway === 'away'; }) || null
  };
}

function korovaEspnScore_(c) {
  if (!c) return NaN;
  var v = c.score;
  if (v && typeof v === 'object') v = v.value != null ? v.value : v.displayValue;
  var n = parseInt(v, 10);
  return isFinite(n) ? n : NaN;
}

function korovaEspnFindEvent_(m, league) {
  var date = String(m && (m.date || String(m.time || '').slice(0, 10)) || '').replace(/-/g, '');
  if (!/^\d{8}$/.test(date)) return null;
  var data = korovaEspnJson_(KOROVA_ESPN_BASE_ + league + '/scoreboard?dates=' + date);
  var events = data && Array.isArray(data.events) ? data.events : [];
  var targetTs = korovaEspnTs_(m && m.time, true);
  var hs = parseInt(m && m.home_score, 10), as = parseInt(m && m.away_score, 10);
  var found = [];
  events.forEach(function(event) {
    var sides = korovaEspnSides_(event);
    if (!sides.home || !sides.away) return;
    if (korovaEspnScore_(sides.home) !== hs || korovaEspnScore_(sides.away) !== as) return;
    var completed = event && event.status && event.status.type && (event.status.type.completed === true || /full time|after extra|penalties/i.test(String(event.status.type.description || '')));
    if (!completed) return;
    var comp = event.competitions && event.competitions[0];
    var eventTs = korovaEspnTs_(comp && comp.date, false);
    var diff = targetTs && eventTs ? Math.abs(targetTs - eventTs) : 0;
    if (targetTs && eventTs && diff > 20 * 60000) return;
    found.push({ event: event, diff: diff });
  });
  if (found.length === 1) return found[0].event;
  found.sort(function(a, b){ return a.diff - b.diff; });
  if (found.length && found[0].diff <= 2 * 60000 && (!found[1] || found[1].diff > 15 * 60000)) return found[0].event;
  Logger.log('⚠️ ESPN: تعذر تحديد المباراة بأمان (' + league + ', مرشحون=' + found.length + ').');
  return null;
}

function korovaEspnStats_(summary) {
  var teams = summary && summary.boxscore && summary.boxscore.teams;
  if (!Array.isArray(teams)) return null;
  var home = teams.find(function(t){ return t && t.homeAway === 'home'; });
  var away = teams.find(function(t){ return t && t.homeAway === 'away'; });
  if (!home || !away) return null;
  function map(team) {
    var out = {};
    (Array.isArray(team.statistics) ? team.statistics : []).forEach(function(s) {
      if (s && s.name) out[s.name] = s.displayValue != null ? String(s.displayValue) : '';
    });
    return out;
  }
  var h = map(home), a = map(away);
  function val(obj, key) { return obj[key] != null && obj[key] !== '' ? String(obj[key]) : ''; }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : null; }
  function pct(v) { var n = num(v); return n == null ? '' : String(Math.round(n)) + '%'; }
  function passPct(obj) {
    var accurate = num(obj.accuratePasses), total = num(obj.totalPasses);
    return accurate == null || !total ? '' : String(Math.round(accurate * 100 / total)) + '%';
  }
  var out = {
    home_possession: pct(h.possessionPct), away_possession: pct(a.possessionPct),
    home_shots_total: val(h, 'totalShots'), away_shots_total: val(a, 'totalShots'),
    home_shots_on_target: val(h, 'shotsOnTarget'), away_shots_on_target: val(a, 'shotsOnTarget'),
    home_pass_acc: passPct(h), away_pass_acc: passPct(a),
    home_passes_total: val(h, 'totalPasses'), away_passes_total: val(a, 'totalPasses'),
    home_corners: val(h, 'wonCorners'), away_corners: val(a, 'wonCorners'),
    home_tackles: val(h, 'totalTackles'), away_tackles: val(a, 'totalTackles'),
    home_interceptions: val(h, 'interceptions'), away_interceptions: val(a, 'interceptions'),
    home_clearances: val(h, 'totalClearance'), away_clearances: val(a, 'totalClearance'),
    home_fouls: val(h, 'foulsCommitted'), away_fouls: val(a, 'foulsCommitted'),
    home_yellow_cards: val(h, 'yellowCards'), away_yellow_cards: val(a, 'yellowCards'),
    home_red_cards: val(h, 'redCards'), away_red_cards: val(a, 'redCards'),
    home_xg: 'غير متوفر', away_xg: 'غير متوفر',
    home_ppda: 'غير متوفر', away_ppda: 'غير متوفر',
    home_ground_duels_won: 'غير متوفر', away_ground_duels_won: 'غير متوفر',
    home_aerial_duels_won: 'غير متوفر', away_aerial_duels_won: 'غير متوفر',
    __source: 'ESPN'
  };
  var activity = ((num(h.totalShots) || 0) + (num(a.totalShots) || 0)) > 0 && ((num(h.possessionPct) || 0) + (num(a.possessionPct) || 0)) > 0;
  var valid = activity && out.home_possession && out.away_possession && out.home_shots_total !== '' && out.away_shots_total !== '' && out.home_shots_on_target !== '' && out.away_shots_on_target !== '';
  return valid ? out : null;
}

function korovaEspnLineups_(summary) {
  var rosters = summary && Array.isArray(summary.rosters) ? summary.rosters : [];
  var out = {
    home_team: { starting_lineups: [], substitutes: [], coaches: [], missing_players: [] },
    away_team: { starting_lineups: [], substitutes: [], coaches: [], missing_players: [] }
  };
  rosters.forEach(function(r) {
    var side = r && r.homeAway === 'home' ? 'home_team' : (r && r.homeAway === 'away' ? 'away_team' : '');
    if (!side) return;
    if (r.formation) out[side].formation = String(r.formation);
    (Array.isArray(r.roster) ? r.roster : []).forEach(function(p) {
      var athlete = p && p.athlete || {};
      var name = String(athlete.displayName || athlete.fullName || '').trim();
      if (!name) return;
      var item = { player: name, player_number: String(p.jersey || ''), player_position: String(p.position && p.position.abbreviation || ''), player_key: String(athlete.id || ''), rating: '' };
      (p.starter === true ? out[side].starting_lineups : out[side].substitutes).push(item);
    });
  });
  return out.home_team.starting_lineups.length >= 5 && out.away_team.starting_lineups.length >= 5 ? out : null;
}

function korovaHasRealLineups_(lineups) {
  function count(side) {
    var team = lineups && lineups[side + '_team'];
    return team && Array.isArray(team.starting_lineups) ? team.starting_lineups.filter(function(p){ return p && String(p.player || '').trim(); }).length : 0;
  }
  return count('home') >= 5 && count('away') >= 5;
}

function korovaEspnEvents_(summary, target, workerLineups) {
  var rosters = summary && Array.isArray(summary.rosters) ? summary.rosters : [];
  var athletes = {}, sideByTeam = {}, arabic = {};
  rosters.forEach(function(r) {
    var side = r && r.homeAway;
    if (r.team && r.team.id) sideByTeam[String(r.team.id)] = side;
    (Array.isArray(r.roster) ? r.roster : []).forEach(function(p) {
      var a = p && p.athlete || {};
      if (a.id) athletes[String(a.id)] = { side: side, jersey: String(p.jersey || ''), name: String(a.displayName || a.fullName || '') };
    });
  });
  ['home', 'away'].forEach(function(side) {
    var team = workerLineups && workerLineups[side + '_team'];
    ['starting_lineups', 'substitutes'].forEach(function(group) {
      (team && Array.isArray(team[group]) ? team[group] : []).forEach(function(p) {
        if (p && p.player && p.player_number != null) arabic[side + ':' + String(p.player_number)] = String(p.player);
      });
    });
  });
  function person(p) {
    var a = p && p.athlete || {};
    var info = athletes[String(a.id || '')] || {};
    return arabic[info.side + ':' + info.jersey] || info.name || String(a.displayName || a.fullName || '');
  }
  function team(event) {
    var side = sideByTeam[String(event && event.team && event.team.id || '')];
    return side === 'home' ? String(target.home || '') : (side === 'away' ? String(target.away || '') : '');
  }
  function minute(event) {
    return String(event && event.clock && event.clock.displayValue || '').replace(/'/g, '').replace(/\s+/g, '');
  }
  var out = [];
  (summary && Array.isArray(summary.keyEvents) ? summary.keyEvents : []).forEach(function(event) {
    var type = String(event && event.type && event.type.type || '').toLowerCase();
    var text = String(event && event.text || '');
    var participants = Array.isArray(event && event.participants) ? event.participants : [];
    if (event && (event.scoringPlay === true || type === 'goal' || type === 'own-goal')) {
      var own = /own goal/i.test(text) || type === 'own-goal';
      var penalty = /penalty/i.test(text) && !/missed/i.test(text);
      out.push({ type: 'goal', time: minute(event), player: person(participants[0]), team: team(event), assist: /assisted by/i.test(text) ? person(participants[1]) : '', reason: own ? 'هدف عكسي' : (penalty ? 'ضربة جزاء' : ''), own_goal: own, penalty: penalty });
    } else if (type === 'yellow-card' || type === 'red-card') {
      var red = type === 'red-card';
      out.push({ type: 'card', card_type: red ? 'red' : 'yellow', time: minute(event), player: person(participants[0]), team: team(event), reason: red ? 'بطاقة حمراء' : 'بطاقة صفراء' });
    } else if (type === 'substitution') {
      out.push({ type: 'sub', time: minute(event), player_in: person(participants[0]), player_out: person(participants[1]), team: team(event), reason: /injury/i.test(text) ? 'تبديل اضطراري للإصابة' : 'تبديل تكتيكي' });
    } else if (type.indexOf('var') >= 0) {
      out.push({ type: 'var', time: minute(event), player: person(participants[0]), team: team(event), reason: text || 'مراجعة حكم الفيديو' });
    }
  });
  out.sort(function(a, b){ return parseInt(a.time, 10) - parseInt(b.time, 10); });
  return out;
}

function korovaEspnFallback_(target, details) {
  var league = korovaEspnLeagueCode_(target);
  if (!league) return null;
  var event = korovaEspnFindEvent_(target, league);
  if (!event || !event.id) return null;
  var summary = korovaEspnJson_(KOROVA_ESPN_BASE_ + league + '/summary?event=' + encodeURIComponent(event.id));
  if (!summary) return null;
  var stats = korovaEspnStats_(summary);
  if (!stats) {
    Logger.log('⚠️ ESPN: المباراة ' + event.id + ' بلا إحصائيات فريق كافية.');
    return null;
  }
  var fallback = {
    id: String(event.id),
    stats: stats,
    events: korovaEspnEvents_(summary, target, details && details.lineups),
    lineups: korovaEspnLineups_(summary),
    venue: summary.gameInfo && summary.gameInfo.venue ? String(summary.gameInfo.venue.fullName || '') : ''
  };
  Logger.log('✅ ESPN: تم اعتماد المصدر الثاني للمباراة ' + target.home + ' ضد ' + target.away + ' (event=' + fallback.id + ').');
  return fallback;
}

function korovaFotmobExtractStats_(data, target) {
  var id = String(target && (target.id || target.event_key) || '').trim();
  var general = data && data.general || {}, header = data && data.header || {};
  if (!id || String(general.matchId || '') !== id || general.finished !== true) return null;
  var teams = Array.isArray(header.teams) ? header.teams : [];
  if (teams.length >= 2 && target.home_score != null && target.away_score != null) {
    if (String(teams[0].score) !== String(target.home_score) || String(teams[1].score) !== String(target.away_score)) return null;
  }
  var groups = data && data.content && data.content.stats && data.content.stats.Periods && data.content.stats.Periods.All && data.content.stats.Periods.All.stats;
  if (!Array.isArray(groups)) return null;
  var out = [];
  groups.forEach(function(group) {
    (Array.isArray(group && group.stats) ? group.stats : []).forEach(function(item) {
      var values = item && item.stats;
      if (!item || !Array.isArray(values) || values.length < 2 || values[0] == null || values[1] == null) return;
      out.push({ type: String(item.title || item.key || ''), type_en: String(item.title || item.key || ''), home: String(values[0]), away: String(values[1]) });
    });
  });
  return korovaHasRealStats_(out) ? out : null;
}

function korovaFotmobDirectStats_(target) {
  var id = String(target && (target.id || target.event_key) || '').trim();
  if (!id) return null;
  try {
    var r = UrlFetchApp.fetch('https://www.fotmob.com/api/data/matchDetails?matchId=' + encodeURIComponent(id) + '&t=' + Date.now(), {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KorovaTactics/1.0)', 'Accept': 'application/json' },
      muteHttpExceptions: true, followRedirects: true
    });
    if (r.getResponseCode() !== 200) return null;
    return korovaFotmobExtractStats_(JSON.parse(r.getContentText()), target);
  } catch (e) {
    Logger.log('⚠️ FotMob المباشر: ' + String(e && e.message || e).slice(0, 180));
    return null;
  }
}

function korovaTacticalStatNumber_(value) {
  var s = String(value == null ? '' : value).trim().replace(/%/g, '').replace(/,(?=\d)/g, '.');
  if (!s || !/^-?\d+(?:\.\d+)?$/.test(s)) return null;
  var n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function korovaHasRealStats_(rawStats) {
  if (!rawStats || typeof rawStats !== 'object') return false;
  var s = korovaParseMatchStatistics_(rawStats);
  var hp = korovaTacticalStatNumber_(s.home_possession), ap = korovaTacticalStatNumber_(s.away_possession);
  var hs = korovaTacticalStatNumber_(s.home_shots_total), as = korovaTacticalStatNumber_(s.away_shots_total);
  var ht = korovaTacticalStatNumber_(s.home_shots_on_target), at = korovaTacticalStatNumber_(s.away_shots_on_target);
  if ([hp, ap, hs, as, ht, at].some(function(n) { return n === null; })) return false;
  if (hp < 0 || ap < 0 || hp > 100 || ap > 100 || Math.abs((hp + ap) - 100) > 1.1) return false;
  if ([hs, as, ht, at].some(function(n) { return n < 0 || Math.floor(n) !== n; })) return false;
  if (hs + as <= 0 || ht > hs || at > as) return false;
  return true;
}

function korovaTacticalTitleKey_(value) {
  return String(value == null ? '' : value).toLowerCase().normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function korovaTacticalFindDuplicate_(items, targetId, title) {
  var list = Array.isArray(items) ? items : [];
  var id = String(targetId || '').trim(), encoded = encodeURIComponent(id), titleKey = korovaTacticalTitleKey_(title);
  for (var i = 0; i < list.length; i++) {
    var post = list[i] || {}, html = String(post.content || '');
    if (id && (html.indexOf('KOROVA_TACTICS_MATCH_ID:' + encoded + ';') >= 0 || html.indexOf('KOROVA_TACTICS_MATCH_ID:' + id + ';') >= 0)) return post;
    if (titleKey && korovaTacticalTitleKey_(post.title) === titleKey) return post;
  }
  return null;
}

function korovaTacticalAlreadyOnBlogger_(targetId, title) {
  var path = '/blogs/' + CONFIG.BLOG_ID + '/posts?labels=' + encodeURIComponent('تحليل-تكتيكي') + '&maxResults=50&fetchBodies=true';
  var data = bloggerFetch_(path, 'get');
  return korovaTacticalFindDuplicate_(data && data.items || [], targetId, title);
}

function korovaTacticalDigits_(value) {
  return String(value == null ? '' : value)
    .replace(/[٠-٩]/g, function(c) { return String(c.charCodeAt(0) - 1632); })
    .replace(/[۰-۹]/g, function(c) { return String(c.charCodeAt(0) - 1776); });
}

function korovaTacticalNumberTokens_(value) {
  var text = korovaTacticalDigits_(value)
    .replace(/(^|\n)(\s*#{1,6}\s*)\d+(?=\s*[.):-])/g, '$1$2');
  return text.match(/\d+(?:[.,:/-]\d+)*/g) || [];
}

function korovaTacticalNumberCanon_(value) {
  return korovaTacticalDigits_(value).replace(/,(?=\d)/g, '.');
}

function korovaAuditTacticalNumbers_(text, facts) {
  facts = facts || {};
  var stats = facts.stats || {}, events = Array.isArray(facts.events) ? facts.events : [];
  var allowedText = [facts.result || '', String(facts.result || '').replace(/\s+/g, ''), facts.potm || ''];
  var context = facts.context || {};
  allowedText.push(context.date || '', context.round || '');
  Object.keys(stats).forEach(function(k) { allowedText.push(stats[k]); });
  events.forEach(function(e) { allowedText.push(e && (e.time || ''), e && (e.score || '')); });
  var allowed = new Set();
  korovaTacticalNumberTokens_(allowedText.join(' ')).forEach(function(n) { allowed.add(korovaTacticalNumberCanon_(n)); });
  var unknown = [], seen = new Set();
  korovaTacticalNumberTokens_(text).forEach(function(n) {
    var key = korovaTacticalNumberCanon_(n);
    if (!allowed.has(key) && !seen.has(key)) { seen.add(key); unknown.push(n); }
  });
  return { ok: unknown.length === 0, unknown: unknown.slice(0, 12) };
}

function korovaProcessEndedMatchesForTacticalAnalysis() {
  if (korovaAutomationStopped_()) {
    Logger.log('⛔ نشر التحليل التكتيكي موقوف.');
    return { status: 'stopped' };
  }

  Logger.log('🔍 جلب المباريات المنتهية لفحص أهلية التحليل التكتيكي...');
  var matches = korovaTelegramFetchMatches_();
  if (!matches || !matches.length) {
    Logger.log('ℹ️ لم يتم العثور على مباريات في البث الحالي.');
    return { status: 'no_matches' };
  }

  var publishedMatchesJson = scriptProps_().getProperty('KOROVA_PUBLISHED_TACTICAL_MATCHES') || '{}';
  var publishedMap = {};
  try { publishedMap = JSON.parse(publishedMatchesJson); } catch (e) { publishedMap = {}; }

  var eligibleMatches = [];
  matches.forEach(function(m) {
    var id = String(m.id || m.event_key || (m.home + '_' + m.away + '_' + (m.date || ''))).trim();
    if (!id || publishedMap[id]) return;

    var st = String(m.status || '').toLowerCase();
    var isEnded = (st === 'ft' || st === 'aet' || st === 'pen' || st === 'finished' || st === 'انتهت');
    if (!isEnded) return;

    if (korovaIsMatchEligibleForAnalysis_(m)) {
      var rank = korovaRankMatchForTacticalAnalysis_(m);
      if (rank > 0) {
        eligibleMatches.push({ match: m, id: id, rank: rank });
      }
    }
  });

  if (!eligibleMatches.length) {
    Logger.log('ℹ️ لا توجد مباريات كبرى منتهية جديدة ومؤهلة للتحليل التكتيكي حالياً.');
    return { status: 'none_eligible' };
  }

  // ترتيب حسب الأهمية والأولوية. مباراة ناقصة البيانات لا تحجب باقي
  // المباريات المؤهلة: نتخطاها بلا تسجيلها كمنشورة ونجرّب التي تليها.
  eligibleMatches.sort(function(a, b) { return b.rank - a.rank; });
  var insufficient = [], alreadyExisting = null;
  for (var candidateIndex = 0; candidateIndex < eligibleMatches.length; candidateIndex++) {
    var targetItem = eligibleMatches[candidateIndex];
    var target = targetItem.match;
    var targetId = targetItem.id;

    Logger.log('🏆 اختيار المباراة الأعلى أولوية للتحليل: ' + target.home + ' ضد ' + target.away + ' (الوزن: ' + targetItem.rank + ')');

    /* مصدر واحد فقط: رد Worker النهائي المطابق. لا FotMob مباشر ولا ESPN
       ولا دمج إحصائيات من رد مع أحداث/تشكيلات من رد آخر. */
    var details = korovaTelegramFetchMatchDetails_(target);
    var workerStats = details && Array.isArray(details.statistics) ? details.statistics : null;
    var parsedStats = workerStats && korovaHasRealStats_(workerStats) ? korovaParseMatchStatistics_(workerStats) : null;
    var events = korovaTelegramDetailsEvents_(details, target);
    var lineups = details && details.lineups ? details.lineups : null;
    var statsSource = parsedStats ? 'Worker الموقع' : '';

    /* لا قيم 50/50 أو PPDA=120 أو xG تقديري عندما يفشل Worker.
       لا نسجل المباراة كمنشورة: ننتقل لمرشح آخر الآن، وتعاد محاولتها لاحقًا. */
    if (!parsedStats) {
      insufficient.push({ id: targetId, title: target.home + ' ضد ' + target.away });
      Logger.log('⛔ تخطي نشر التحليل لهذه المباراة والانتقال للمرشح التالي: Worker الموقع لم يعطِ إحصائيات نهائية حقيقية ومطابقة للمباراة ' + targetId + '.');
      continue;
    }
    Logger.log('📊 مصدر إحصائيات التحليل: Worker الموقع فقط، من نفس رد المباراة النهائي.');
    var homeFormation = String(details && details.home_formation || lineups && lineups.home_team && lineups.home_team.formation || '').trim();
    var awayFormation = String(details && details.away_formation || lineups && lineups.away_team && lineups.away_team.formation || '').trim();
    var hasRealBoard = korovaHasRealLineups_(lineups) && !!homeFormation && !!awayFormation;

    var art = korovaBuildTacticalArticle_({
      matchId: targetId,
      statsSource: statsSource,
      hideTacticalBoard: !hasRealBoard,
      homeTeam: target.home,
      awayTeam: target.away,
      result: (target.home_score != null && target.away_score != null) ? (target.home_score + ' - ' + target.away_score) : '',
      competition: target.league_name,
      lineups: lineups,
      homeFormation: homeFormation,
      awayFormation: awayFormation,
      stats: parsedStats,
      events: events,
      potm: details && (details.player_of_the_match || details.potm) ? (details.player_of_the_match || details.potm) : '',
      context: {
        date: target.date || Utilities.formatDate(new Date(), 'GMT', 'yyyy-MM-dd'),
        venue: details && details.venue ? details.venue : '',
        referee: details && details.referee ? details.referee : ''
      }
    });

    /* مرجع موحّد حتى لو اشتغل عداء آخر خارج هذا السيرفر. إذا فشل الفحص،
       bloggerFetch_ يرمي خطأ ولا ننشر؛ لا نختار «النشر مع الشك». */
    var existingPost = korovaTacticalAlreadyOnBlogger_(targetId, art.title);
    if (existingPost) {
      var existingUrl = String(existingPost.url || '');
      publishedMap[targetId] = { title: existingPost.title || art.title, url: existingUrl, time: new Date().toISOString(), dedup: 'blogger' };
      scriptProps_().setProperty('KOROVA_PUBLISHED_TACTICAL_MATCHES', JSON.stringify(publishedMap));
      Logger.log('⛔ منع تكرار التحليل: المباراة موجودة أصلًا في Blogger ← ' + existingUrl);
      if (!alreadyExisting) alreadyExisting = { status: 'already_on_blogger', id: targetId, title: existingPost.title || art.title, url: existingUrl };
      continue;
    }

    var post = publishToBlogger_(art.title, art.html, art.labels, art.desc);
    var url = (post && post.url) ? post.url : ('https://www.blogger.com/blog/post/edit/' + CONFIG.BLOG_ID + '/' + (post && post.id));
    Logger.log('✅ تم نشر التحليل التكتيكي للمباراة بنجاح: ' + art.title + ' -> ' + url);

    // حفظ معرف المباراة لمنع تكرار التحليل
    publishedMap[targetId] = { title: art.title, url: url, time: new Date().toISOString() };
    scriptProps_().setProperty('KOROVA_PUBLISHED_TACTICAL_MATCHES', JSON.stringify(publishedMap));

    try {
      korovaPostToTelegram_({
        title: '♟️ تحليل تكتيكي جديد في كوروفا سبور',
        text: art.title,
        image: String(art.image || '').trim(),
        url: String(url || '')
      });
    } catch (tgErr) {
      Logger.log('⚠️ إشعار تلغرام: ' + tgErr);
    }

    return { status: 'published', title: art.title, url: url };
  }

  if (insufficient.length) {
    return {
      status: 'insufficient_match_data',
      id: insufficient[0].id,
      title: insufficient[0].title,
      attempted: insufficient.length,
      skipped: insufficient.slice(0, 10)
    };
  }
  if (alreadyExisting) return alreadyExisting;
  return { status: 'none_eligible' };
}

function korovaRelaySecret_() {
  return PropertiesService.getScriptProperties().getProperty('KOROVA_RELAY_SECRET') || KOROVA_RELAY_SECRET;
}

function korovaAiProp_(name, def) {
  var v = scriptProps_().getProperty(name);
  return (v === null || v === undefined || String(v) === '') ? (def === undefined ? '' : String(def)) : String(v);
}

function korovaAiTodayKey_() {
  var tz = (CONFIG && CONFIG.TIMEZONE) || 'Africa/Algiers';
  try { return Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'); }
  catch (e) { return new Date().toISOString().slice(0, 10); }
}

function korovaAiNowIso_() { return new Date().toISOString(); }
function korovaAiDaysLeft_(iso) {
  var s = String(iso || '').trim();
  if (!s) return null;
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  var target = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var now = new Date();
  var today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  /* نستعمل تاريخ الجزائر حتى يكون الحساب منطقي مع المستخدم */
  try {
    var parts = Utilities.formatDate(now, (CONFIG && CONFIG.TIMEZONE) || 'Africa/Algiers', 'yyyy-MM-dd').split('-');
    today = Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  } catch (e) {}
  return Math.round((target - today) / 86400000);
}

function korovaAiMaskKey_(key) {
  var k = String(key || '');
  if (k.length <= 12) return '••••' + k.slice(-3);
  return k.slice(0, 7) + '••••••' + k.slice(-4);
}

function korovaAiShort_(s, n) {
  return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n || 160);
}

function korovaAiProvider_() {
  var p = korovaAiProp_('KOROVA_AI_PROVIDER', (CONFIG && CONFIG.AI_PROVIDER_DEFAULT) || KOROVA_AI_.DEFAULT_PROVIDER).toLowerCase();
  return p === 'gemini' ? 'gemini' : 'nvidia';
}

function korovaAiGeminiFallbackOn_() {
  return korovaAiProp_('KOROVA_AI_ALLOW_GEMINI_FALLBACK', '1') !== '0';
}

function korovaNvidiaMeta_() {
  var raw = korovaAiProp_('NVIDIA_KEYS_JSON', '');
  if (!raw) return {};
  try { var o = JSON.parse(raw); return (o && typeof o === 'object') ? o : {}; }
  catch (e) { return {}; }
}

function korovaNvidiaMetaSave_(meta) {
  try { scriptProps_().setProperty('NVIDIA_KEYS_JSON', JSON.stringify(meta || {})); }
  catch (e) { Logger.log('⚠️ تعذّر حفظ NVIDIA_KEYS_JSON: ' + e); }
}

function korovaNvidiaMetaOf_(key) {
  var meta = korovaNvidiaMeta_();
  var k = String(key || '').trim();
  var m = meta[k] || {};
  m.key = k;
  return m;
}

function korovaNvidiaMetaSet_(key, patch) {
  var meta = korovaNvidiaMeta_();
  var k = String(key || '').trim();
  if (!k) return {};
  var m = meta[k] || {};
  for (var p in (patch || {})) if (patch.hasOwnProperty(p)) m[p] = patch[p];
  meta[k] = m;
  korovaNvidiaMetaSave_(meta);
  return m;
}

function korovaNvidiaAllKeys_() {
  var out = [], seen = {};
  function push(v) {
    var k = String(v || '').trim().replace(/^["']|["']$/g, '');
    if (!k || k.length < 12) return;
    if (seen[k]) return;
    seen[k] = 1; out.push(k);
  }
  push(korovaAiProp_('NVIDIA_API_KEY', ''));
  korovaAiProp_('NVIDIA_API_KEYS', '').split(/[\s,;]+/).forEach(push);
  return out;
}

function korovaNvidiaKeyInfo_() {
  var meta = korovaNvidiaMeta_();
  return korovaNvidiaAllKeys_().map(function (k) {
    var m = meta[k] || {};
    var daysLeft = korovaAiDaysLeft_(m.expiresAt || '');
    return {
      key: k,
      mask: korovaAiMaskKey_(k),
      label: m.label || '',
      source: m.source || 'props',
      addedAt: m.addedAt || '',
      expiresAt: m.expiresAt || '',
      daysLeft: daysLeft,
      dead: !!m.dead,
      lastOk: m.lastOk || '',
      lastErr: m.lastErr || '',
      lastErrCode: m.lastErrCode || '',
      calls: Number(m.calls || 0),
      primary: String(korovaAiProp_('NVIDIA_API_KEY', '')) === k
    };
  });
}

function korovaNvidiaUsableKeys_() {
  return korovaNvidiaKeyInfo_().filter(function (i) {
    if (i.dead) return false;
    if (i.daysLeft !== null && i.daysLeft < 0) return false;
    return true;
  });
}

function korovaNvidiaOrderedKeys_() {
  var list = korovaNvidiaUsableKeys_();
  list.sort(function (a, b) {
    if (a.primary !== b.primary) return a.primary ? -1 : 1;
    var da = a.daysLeft === null ? 9999 : a.daysLeft;
    var db = b.daysLeft === null ? 9999 : b.daysLeft;
    if (da !== db) return db - da;                       /* الأطول صلاحية أولًا */
    return String(b.lastOk || '').localeCompare(String(a.lastOk || ''));
  });
  return list.map(function (i) { return i.key; });
}

function korovaNvidiaComputeExpiry_(value) {
  var v = String(value == null ? '' : value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  var days = v ? Number(v) : Number(korovaAiProp_('KOROVA_NVIDIA_EXPECT_DAYS', '180'));
  if (!isFinite(days) || days <= 0) days = 180;
  var d = new Date(Date.now() + days * 86400000);
  try { return Utilities.formatDate(d, (CONFIG && CONFIG.TIMEZONE) || 'Africa/Algiers', 'yyyy-MM-dd'); }
  catch (e) { return d.toISOString().slice(0, 10); }
}

function korovaNvidiaAddKey_(key, expiry, label, source) {
  var k = String(key || '').trim().replace(/^["']|["']$/g, '');
  if (!k || k.length < 12) return { ok: false, error: 'مفتاح غير صالح' };
  var meta = korovaNvidiaMeta_();
  var m = meta[k] || {};
  var isNew = !m.addedAt;
  m.addedAt = m.addedAt || korovaAiNowIso_();
  m.expiresAt = korovaNvidiaComputeExpiry_(expiry);
  m.label = String(label || m.label || (isNew ? ('مفتاح ' + (Object.keys(meta).length + 1)) : ''));
  m.source = String(source || m.source || 'manual');
  m.dead = false;                       /* مفتاح جديد = نعاودو نجربوه */
  m.alerts = m.alerts || {};
  meta[k] = m;
  korovaNvidiaMetaSave_(meta);

  var primary = korovaAiProp_('NVIDIA_API_KEY', '');
  if (!primary) {
    scriptProps_().setProperty('NVIDIA_API_KEY', k);
  } else if (primary !== k) {
    var extras = korovaAiProp_('NVIDIA_API_KEYS', '').split(/[\s,;]+/).filter(function (x) { return x; });
    if (extras.indexOf(k) < 0) {
      extras.push(k);
      scriptProps_().setProperty('NVIDIA_API_KEYS', extras.join('\n'));
    }
  }
  return { ok: true, key: k, mask: korovaAiMaskKey_(k), added: isNew, expiresAt: m.expiresAt };
}

function korovaNvidiaSetPrimary_(key) {
  var k = String(key || '').trim();
  if (!k) return false;
  var extras = korovaAiProp_('NVIDIA_API_KEYS', '').split(/[\s,;]+/).filter(function (x) { return x; });
  var old = korovaAiProp_('NVIDIA_API_KEY', '');
  if (old === k) return true;
  if (old && extras.indexOf(old) < 0) extras.unshift(old);
  extras = extras.filter(function (x) { return x !== k; });
  scriptProps_().setProperty('NVIDIA_API_KEY', k);
  scriptProps_().setProperty('NVIDIA_API_KEYS', extras.join('\n'));
  return true;
}

function korovaNvidiaModels_() {
  var raw = korovaAiProp_('KOROVA_NVIDIA_MODELS', '');
  var list = raw ? raw.split(/[\s,;]+/) : KOROVA_AI_.MODELS.slice();
  var seen = {}, out = [];
  list.forEach(function (m) {
    m = String(m || '').trim();
    if (m && !seen[m]) { seen[m] = 1; out.push(m); }
  });
  return out.length ? out : KOROVA_AI_.MODELS.slice();
}

function korovaNvidiaDayUsed_() {
  return Number(korovaAiProp_('KOROVA_NVIDIA_DAY_' + korovaAiTodayKey_(), '0')) || 0;
}

function korovaNvidiaDaySpend_() {
  var used = korovaNvidiaDayUsed_() + 1;
  try { scriptProps_().setProperty('KOROVA_NVIDIA_DAY_' + korovaAiTodayKey_(), String(used)); } catch (e) {}
  return used;
}

function korovaNvidiaDayCap_() { return Number(korovaAiProp_('KOROVA_NVIDIA_DAY_CAP', '0')) || 0; }

/* نداء واحد خام لـNVIDIA. يرجع {ok, code, text, err, headers} بلا ما يرمي. */
function korovaNvidiaCall_(key, model, systemPrompt, userPrompt, maxOutputTokens) {
  var payload = {
    model: model,
    messages: [
      { role: 'system', content: String(systemPrompt || '') },
      { role: 'user', content: String(userPrompt || '') }
    ],
    temperature: KOROVA_AI_.TEMPERATURE,
    top_p: KOROVA_AI_.TOP_P,
    max_tokens: Math.max(256, Math.min(KOROVA_AI_.MAX_OUTPUT, Number(maxOutputTokens) || 1600)),
    stream: false
  };
  /* موديلات Nemotron: نطفيو التفكير باش الجواب يجي نص نظيف بلا حشو */
  if (/nemotron|reason/i.test(model)) payload.chat_template_kwargs = { enable_thinking: false };

  var res, code = 0, bodyText = '';
  try {
    res = UrlFetchApp.fetch(KOROVA_AI_.NVIDIA_URL, {
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' },
      payload: JSON.stringify(payload)
    });
    code = res.getResponseCode();
    bodyText = res.getContentText();
  } catch (e) {
    return { ok: false, code: 0, text: '', err: 'network: ' + korovaAiShort_(e && e.message || e, 180), headers: {} };
  }
  var headers = {};
  try { headers = res.getAllHeaders() || {}; } catch (eH) { headers = {}; }

  if (code === 200) {
    var data = {}, text = '';
    try { data = JSON.parse(bodyText || '{}'); } catch (eP) { data = {}; }
    var choice = (data.choices && data.choices[0]) || {};
    var msg = choice.message || {};
    if (typeof msg.content === 'string') text = msg.content;
    else if (msg.content && msg.content.length) {
      text = msg.content.map(function (p) { return (p && p.text) || ''; }).join('\n');
    }
    text = String(text || '').trim();
    if (!text) text = String(msg.reasoning_content || '').trim();   /* بعض الموديلات تحط الجواب هنا */
    if (text) {
      return { ok: true, code: 200, text: text, err: '', headers: headers, model: data.model || model, finish: choice.finish_reason || '' };
    }
    return { ok: false, code: 200, text: '', err: 'رد فارغ' + (choice.finish_reason ? ' (' + choice.finish_reason + ')' : ''), headers: headers };
  }
  var errMsg = '';
  try {
    var j = JSON.parse(bodyText || '{}');
    errMsg = String((j.error && j.error.message) || j.detail || j.title || (j.error && j.error.code) || '');
  } catch (eJ) {}
  errMsg = errMsg || korovaAiShort_(bodyText, 200) || 'request failed';
  return { ok: false, code: code, text: '', err: errMsg, headers: headers, authFail: korovaNvidiaAuthFail_(code, errMsg) };
}

function korovaNvidiaAuthFail_(code, errMsg) {
  if (code === 401) return true;
  if (code !== 403) return false;
  var e = String(errMsg || '');
  if (!e) return true;                     /* 403 بلا رسالة → نحسبوها مفتاح */
  return /authoriz|unauthor|credential|api[\s_-]?key|forbidden|denied|مفتاح|غير مصرح/i.test(e);
}

function korovaNvidiaTestKey_(key) {
  var models = korovaNvidiaModels_().slice(0, 2);
  var last = '';
  for (var i = 0; i < models.length; i++) {
    var r = korovaNvidiaCall_(key, models[i], 'أجب بكلمة واحدة فقط.', 'اكتب: جاهز', 16);
    if (r.ok) return { ok: true, model: models[i], code: 200, text: korovaAiShort_(r.text, 60) };
    last = 'HTTP ' + r.code + ': ' + korovaAiShort_(r.err, 160);
    if (r.authFail) return { ok: false, code: r.code, error: last, authFail: true };
  }
  return { ok: false, code: 0, error: last || 'فشل غير معروف' };
}

function korovaNvidiaMark_(key, ok, info) {
  var k = String(key || '').trim();
  if (!k) return;
  if (ok) {
    var m = korovaNvidiaMetaOf_(k);
    korovaNvidiaMetaSet_(k, { dead: false, lastOk: korovaAiNowIso_(), lastErr: '', lastErrCode: '', deadAt: '', calls: Number(m.calls || 0) + 1 });
  } else {
    var i = info || {}, m2 = korovaNvidiaMetaOf_(k);
    var fatal = (i.code === 401 || i.code === 403) && (i.err === undefined || korovaNvidiaAuthFail_(i.code, i.err) || i.code === 401);
    korovaNvidiaMetaSet_(k, {
      lastErr: korovaAiShort_(i.err, 220), lastErrCode: i.code || 0,
      calls: Number(m2.calls || 0) + 1,
      dead: fatal ? true : !!m2.dead,
      deadAt: fatal ? korovaAiNowIso_() : (m2.deadAt || '')
    });
  }
}

function korovaNvidiaGenerate_(systemPrompt, userPrompt, maxOutputTokens) {
  var keys = korovaNvidiaOrderedKeys_();
  if (!keys.length) {
    /* ماكاش مفتاح صالح: نجرب نجيبو من المصادر مرة وحدة قبل ما نطيح */
    try { korovaNvidiaRefreshFromSources_(true); } catch (e) {}
    keys = korovaNvidiaOrderedKeys_();
  }
  if (!keys.length) {
    throw new Error('NVIDIA: ماكاش مفتاح خدّام. زيد واحد في Script Properties (NVIDIA_API_KEY) ' +
      'أو خلّي الحارس يجيبو وحدو (korovaNvidiaStatus() يعطيك التفاصيل).');
  }
  var cap = korovaNvidiaDayCap_();
  if (cap > 0 && korovaNvidiaDayUsed_() >= cap) {
    throw new Error('NVIDIA: وصلنا سقف نداءات اليوم الداخلي (' + korovaNvidiaDayUsed_() + '/' + cap + '). ' +
      'بدّل KOROVA_NVIDIA_DAY_CAP إذا حبيت أكثر.');
  }

  var models = korovaNvidiaModels_();
  var failures = [], authFail = false, paidFail = false;

  for (var ki = 0; ki < keys.length; ki++) {
    var key = keys[ki];
    for (var mi = 0; mi < models.length; mi++) {
      var model = models[mi];
      for (var attempt = 0; attempt < KOROVA_AI_.ATTEMPTS_PER_MODEL; attempt++) {
        korovaNvidiaDaySpend_();
        var r = korovaNvidiaCall_(key, model, systemPrompt, userPrompt, maxOutputTokens);
        if (r.ok) {
          korovaNvidiaMark_(key, true);
          Logger.log('⚡ NVIDIA ✅ ' + model + ' | مفتاح ' + korovaAiMaskKey_(key) +
            ' | نداءات اليوم: ' + korovaNvidiaDayUsed_() + (cap > 0 ? '/' + cap : ''));
          return r.text;
        }
        failures.push(korovaAiMaskKey_(key) + '/' + model + ' → HTTP ' + r.code + ': ' + korovaAiShort_(r.err, 120));
        if (r.authFail) { authFail = true; break; }                             /* مفتاح ميّت → للاحتياطي */
        if (r.code === 402) { paidFail = true; break; }
        if (r.code === 400 || r.code === 404) break;                            /* موديل ماشي متاح → الموديل التالي */
        if (r.code === 429 || r.code >= 500) {
          var wait = korovaNvidiaRetryMs_(r.headers, attempt);
          if (attempt + 1 < KOROVA_AI_.ATTEMPTS_PER_MODEL && wait > 0) { try { Utilities.sleep(wait); } catch (eS) {} continue; }
          break;
        }
        break;
      }
      /* المفتاح مرفوض أو الحصة خلصت؟ ما نضيّعوش الوقت في باقي الموديلات */
      if (authFail || paidFail) break;
    }
    if (authFail) {
      korovaNvidiaMark_(key, false, { code: 401, err: 'مفتاح مرفوض/منتهي' });
      authFail = false;   /* نكمل للاحتياطي */
      Logger.log('⚠️ NVIDIA: مفتاح ' + korovaAiMaskKey_(key) + ' مرفوض (401/403) — نمرّ للاحتياطي.');
      continue;
    }
    if (paidFail) {
      korovaNvidiaMark_(key, false, { code: 402, err: '402 Payment Required / حصة' });
      Logger.log('⚠️ NVIDIA: المفتاح ' + korovaAiMaskKey_(key) + ' رفض 402 (حصة/دفع). نمرّ للاحتياطي.');
      paidFail = false;
      continue;
    }
  }
  korovaAiNoteAllKeysDown_();
  throw new Error('NVIDIA غير متاح بعد كل المحاولات (' + keys.length + ' مفاتيح × ' + models.length +
    ' موديلات). آخر الأخطاء: ' + failures.slice(-5).join(' | '));
}

function korovaNvidiaRetryMs_(headers, attempt) {
  var h = headers || {};
  var v = h['Retry-After'] || h['retry-after'] || '';
  var seconds = Number(v);
  if (isFinite(seconds) && seconds > 0) return Math.min(KOROVA_AI_.MAX_SLEEP_MS, Math.max(1200, Math.round(seconds * 1000)));
  return Math.min(KOROVA_AI_.MAX_SLEEP_MS, 1500 * Math.pow(2, attempt));
}

function korovaAiNoteAllKeysDown_() {
  try {
    scriptProps_().setProperty('KOROVA_NVIDIA_ALL_DOWN_AT', korovaAiNowIso_());
  } catch (e) {}
}

function korovaAiGenerate_(systemPrompt, userPrompt, maxOutputTokens) {
  if (korovaAiProvider_() === 'gemini') {
    return korovaGeminiProviderGenerate_(systemPrompt, userPrompt, maxOutputTokens);
  }
  try {
    return korovaNvidiaGenerate_(systemPrompt, userPrompt, maxOutputTokens);
  } catch (e) {
    var msg = korovaAiShort_((e && e.message) || e, 200);
    if (korovaAiGeminiFallbackOn_() && geminiApiKey_()) {
      Logger.log('🛟 NVIDIA طاح (' + msg + ') — نكتب بـ Gemini مؤقتًا حتى يتردّ المفتاح.');
      try {
        var txt = korovaGeminiProviderGenerate_(systemPrompt, userPrompt, maxOutputTokens);
        if (txt) return txt;
      } catch (e2) {
        Logger.log('❌ Gemini كذلك ما خدمش: ' + korovaAiShort_((e2 && e2.message) || e2, 180));
      }
    }
    throw e;
  }
}

function korovaNvidiaParseKeysFromText_(text) {
  var out = [], s = String(text || '');
  var re = /nvapi-[A-Za-z0-9_\-]{16,}/g, m;
  while ((m = re.exec(s))) { if (out.indexOf(m[0]) < 0) out.push(m[0]); }
  return out;
}

function korovaNvidiaParseExpiryFromText_(text) {
  var s = String(text || '');
  var m = s.match(/(?:expires?|expiry|expire[sd]?|الانتهاء|ينتهي)[^0-9]{0,20}(\d{4}-\d{2}-\d{2})/i);
  if (m) return m[1];
  m = s.match(/"(?:expiresAt|expires|expiry|expiration|expire)"\s*:\s*"([^"]+)"/i);
  return m ? m[1] : '';
}

function korovaNvidiaFetchKeyFromUrl_() {
  var url = korovaAiProp_('KOROVA_NVIDIA_KEY_URL', '');
  if (!url) return { ok: false, skip: true };
  try {
    var u = korovaNvidiaCleanUrl_(url);   /* 🧹 &amp; → & · بلا مسافات · Markdown */
    if (u.indexOf('{secret}') >= 0) u = u.replace('{secret}', encodeURIComponent(korovaRelaySecret_()));
    /* {token} يتعوّض بـKOROVA_NVIDIA_KEY_URL_TOKEN — باش ما تكتبش التوكن في الخصائص مباشرة */
    if (u.indexOf('{token}') >= 0) u = u.replace('{token}', encodeURIComponent(korovaAiProp_('KOROVA_NVIDIA_KEY_URL_TOKEN', '')));
    var res = UrlFetchApp.fetch(u, { muteHttpExceptions: true, followRedirects: true });
    var code = res.getResponseCode(), text = res.getContentText();
    if (code !== 200) return { ok: false, error: 'HTTP ' + code + ' من KOROVA_NVIDIA_KEY_URL' };
    var keys = korovaNvidiaParseKeysFromText_(text);
    if (!keys.length) return { ok: false, error: 'ما لقيناش مفتاح nvapi-… في الرد' };
    return { ok: true, keys: keys, expiry: korovaNvidiaParseExpiryFromText_(text), source: 'url' };
  } catch (e) {
    return { ok: false, error: korovaAiShort_((e && e.message) || e, 160) };
  }
}

function korovaNvidiaFetchKeyFromGmail_() {
  var q = korovaAiProp_('KOROVA_NVIDIA_KEY_GMAIL', '');
  if (!q || q === '0') return { ok: false, skip: true };
  return { ok: false, error: 'قناة Gmail ماشي مفعّلة في هاد النسخة (باش السكريبت ما يطلبش صلاحية «قراءة كل البريد»). ' +
    'البديل الموصى به بلا أي صلاحية: مصدر الووركر (KOROVA_NVIDIA_KEY_URL). ' +
    'وإذا حبيت Gmail: الصق النسخة الكاملة من الدليل §5‑ب (ولا من التعليق في آخر هاد الدالة).' };
}

function korovaNvidiaRefreshFromSources_(force) {
  var out = { ran: false, added: [], tried: [], errors: [], switched: false };
  var last = Number(korovaAiProp_('KOROVA_NVIDIA_LAST_REFRESH', '0')) || 0;
  if (!force && (Date.now() - last) < KOROVA_AI_.REFRESH_COOLDOWN_MS) { out.skipped = 'cooldown'; return out; }
  try { scriptProps_().setProperty('KOROVA_NVIDIA_LAST_REFRESH', String(Date.now())); } catch (e) {}

  var sources = [korovaNvidiaFetchKeyFromUrl_(), korovaNvidiaFetchKeyFromGmail_()];
  var known = korovaNvidiaAllKeys_();
  var candidates = [], expiry = '';
  sources.forEach(function (s) {
    if (s && s.ok) {
      (s.keys || []).forEach(function (k) { if (candidates.indexOf(k) < 0) candidates.push(k); });
      if (!expiry && s.expiry) expiry = s.expiry;
    } else if (s && s.error) {
      out.errors.push(s.error);
    }
  });
  if (!candidates.length) { out.ran = true; return out; }
  out.ran = true;

  for (var i = 0; i < candidates.length; i++) {
    var k = candidates[i];
    if (known.indexOf(k) >= 0) {
      /* مفتاح معروف ولكن ميّت أو منتهي؟ نعاودو نجربوه */
      var info = korovaNvidiaMetaOf_(k);
      if (!info.dead && !(info.expiresAt && korovaNvidiaDaysLeft_(info.expiresAt) < 0)) continue;
    }
    var t = korovaNvidiaTestKey_(k);
    out.tried.push({ mask: korovaAiMaskKey_(k), ok: !!t.ok, error: t.ok ? '' : t.error });
    if (!t.ok) continue;
    var add = korovaNvidiaAddKey_(k, expiry || '', 'جديد من المصدر', 'auto');
    out.added.push(add.mask);
    korovaNvidiaMetaSet_(k, { dead: false, lastOk: korovaAiNowIso_(), lastErr: '', lastErrCode: '' });
    korovaNvidiaSetPrimary_(k);          /* المفتاح الجديد يولّي الأساسي */
    out.switched = true;
  }
  if (out.added.length) {
    korovaAiAlert_('✅ تجديد تلقائي: مفتاح NVIDIA جديد تتركّب',
      'الحارس جاب مفتاح جديد من المصدر، جرّبو، وخدم — ولّى هو الأساسي.\n\n' +
      'المفاتيح الجديدة: ' + out.added.join(' · ') + '\n' +
      'تاريخ الانتهاء المسجّل: ' + (expiry || 'غير معروف') + '\n\n' +
      korovaNvidiaStatusText_());
  } else if (out.tried.length) {
    Logger.log('⚠️ مصادر التجديد لقاو مفاتيح بصح ما خدمتش: ' + JSON.stringify(out.tried));
  }
  if (out.errors.length) Logger.log('ℹ️ مصادر التجديد: ' + out.errors.join(' | '));
  return out;
}

function korovaAiAlert_(subject, body, opts) {
  var o = opts || {};
  var out = { mail: false, telegram: false };
  var text = String(subject || 'KOROVA') + '\n\n' + String(body || '');
  if (korovaAiProp_('KOROVA_NVIDIA_ALERT', '1') === '0') return out;
  /* 1) تيليغرام — إذا حطّيت KOROVA_NVIDIA_ALERT_CHAT (شاتك الخاص) يبعث ليه، وإلا للقناة */
  try {
    if (telegramBotToken_()) {
      var chat = korovaAiProp_('KOROVA_NVIDIA_ALERT_CHAT', '');
      out.telegram = korovaPostToTelegram_({
        title: '⚡ كوروفا', text: String(subject || '') + '\n' + String(body || ''),
        image: '', url: '', chat: chat || undefined
      });
      out.private = !!chat;
    }
  } catch (eT) { Logger.log('⚠️ تنبيه تيليغرام فشل: ' + korovaAiShort_((eT && eT.message) || eT, 160)); }
  /* 2) البريد (اختياري) — ماشي مفعّل افتراضيًا: MailApp يطلب صلاحية «إرسال بريد»،
     وباش ما نخلّيوش السكريبت يطلب صلاحيات جديدة من أول لحظة، خلّيناه معلّق.
     👉 بغيت التنبيهات توصل على الإيميل؟ حيّد علامات التعليق من الكتلة هذي تحت،
        وشغّل أي دالة مرة وحدة واقبل الصلاحية. */
  /*
  try {
    var to = korovaAiProp_('KOROVA_NVIDIA_ALERT_EMAIL', '');
    if (!to) { try { to = Session.getEffectiveUser().getEmail() || ''; } catch (eS) { to = ''; } }
    if (to) { MailApp.sendEmail(to, '⚡ كوروفا — ' + String(subject || ''), text); out.mail = true; }
  } catch (eM) { Logger.log('⚠️ تنبيه البريد فشل: ' + korovaAiShort_((eM && eM.message) || eM, 160)); }
  */
  return out;
}

function korovaNvidiaStatusText_() {
  var infos = korovaNvidiaKeyInfo_();
  if (!infos.length) return '🗝️ المفاتيح: ماكاش حتى مفتاح مسجّل.';
  var lines = ['🗝️ حالة مفاتيح NVIDIA (' + infos.length + '):'];
  infos.forEach(function (i) {
    lines.push(' • ' + i.mask + (i.primary ? ' [أساسي]' : '') +
      ' | ' + (i.dead ? '❌ ميّت' : (i.daysLeft !== null && i.daysLeft < 0 ? '⌛ منتهي' : '✅ خدام')) +
      (i.expiresAt ? (' | يخلص: ' + i.expiresAt + (i.daysLeft !== null ? (' (' + i.daysLeft + ' يوم)') : '')) : ' | بلا تاريخ انتهاء مسجّل') +
      (i.lastErr ? (' | آخر خطأ: ' + i.lastErr) : ''));
  });
  lines.push('📞 نداءات اليوم: ' + korovaNvidiaDayUsed_() + (korovaNvidiaDayCap_() > 0 ? ('/' + korovaNvidiaDayCap_()) : ''));
  return lines.join('\n');
}

function korovaNvidiaStatus(verbose) {
  var provider = korovaAiProvider_();
  var infos = korovaNvidiaKeyInfo_();
  var out = {
    provider: provider,
    geminiKey: !!geminiApiKey_(),
    geminiFallback: korovaAiGeminiFallbackOn_(),
    models: korovaNvidiaModels_(),
    keys: infos.map(function (i) {
      return { mask: i.mask, primary: i.primary, dead: i.dead, expiresAt: i.expiresAt, daysLeft: i.daysLeft,
        calls: i.calls, lastOk: i.lastOk, lastErr: i.lastErr, source: i.source };
    }),
    usable: korovaNvidiaUsableKeys_().length,
    dayUsed: korovaNvidiaDayUsed_(),
    dayCap: korovaNvidiaDayCap_(),
    keyUrl: korovaAiProp_('KOROVA_NVIDIA_KEY_URL', '') ? 'مضبوط' : 'غايب',
    gmailSource: korovaAiProp_('KOROVA_NVIDIA_KEY_GMAIL', '') ? 'مضبوط' : 'غايب',
    lastWatch: korovaAiProp_('KOROVA_NVIDIA_WATCH_STATE', ''),
    lastAllDown: korovaAiProp_('KOROVA_NVIDIA_ALL_DOWN_AT', ''),
    lastTick: korovaAiProp_('KOROVA_NVIDIA_TICK_AT', ''),
    triggerErr: korovaAiProp_('KOROVA_NVIDIA_TRIGGER_ERR', '')
  };
  Logger.log('🧭 المزوّد النشط: ' + provider + ' | مفاتيح خدّامة: ' + out.usable + ' | شوكة Gemini: ' + (out.geminiFallback && out.geminiKey ? 'مفعّلة' : 'ماشي مفعّلة'));
  Logger.log('⚡ الموديلات: ' + out.models.join(' → '));
  Logger.log(korovaNvidiaStatusText_());
  Logger.log('♻️ مصدر التجديد: رابط=' + out.keyUrl + ' · Gmail=' + out.gmailSource);
  Logger.log('⚙️ نداءات اليوم: ' + out.dayUsed + (out.dayCap ? ('/' + out.dayCap) : ' (بلا سقف)') + ' · آخر حارس: ' + (out.lastWatch || '—'));
  if (out.triggerErr) {
    Logger.log('⚠️ آخر خطأ تاع ScriptApp (المؤقّتات): ' + out.triggerErr);
    Logger.log('👉 ولا دير المؤقّت يدويًا (بلا حتى صلاحية): من الشريط الأيسر ⏰ «Triggers» →');
    Logger.log('   Add Trigger → الدالة: korovaNvidiaWatch → Event source: Time-driven →');
    Logger.log('   Day timer → من 5am لـ6am → Save. (والصيانة تخدم زادة عبر autoPublish كل ~20 ساعة).');
  }
  if (verbose && infos.length) {
    infos.forEach(function (i) {
      Logger.log('   ▸ ' + i.mask + ' | label: ' + (i.label || '—') + ' | مصدر: ' + i.source +
        ' | آخر نجاح: ' + (i.lastOk || '—') + ' | آخر خطأ: ' + (i.lastErr || '—') + ' | نداءات: ' + i.calls);
    });
  }
  return out;
}

function korovaNvidiaTestWriter() {
  Logger.log('🧪 تجربة الكتابة عبر ' + korovaAiProvider_() + '…');
  try {
    var raw = korovaAiGenerate_(
      'أجب بجملة عربية قصيرة فقط، بلا شرح وبلا Markdown.',
      'اكتب جملة واحدة عن مباراة كرة قدم.',
      256
    );
    var txt = korovaSanitizeAiText_(raw);
    if (!txt) throw new Error('رد فارغ');
    Logger.log('✅ الكتابة تخدم. الرد: ' + txt.slice(0, 200));
    return true;
  } catch (e) {
    Logger.log('❌ الكتابة ما خدمتش: ' + korovaAiShort_((e && e.message) || e, 300));
    Logger.log('ℹ️ شغّل korovaNvidiaStatus() باش تشوف حالة المفاتيح.');
    return false;
  }
}

function korovaNvidiaCleanUrl_(url) {
  var u = String(url == null ? '' : url).trim();
  /* Markdown: [نص](رابط) → ناخذو غير الرابط */
  var md = u.match(/^\[[^\]]*\]\((https?:\/\/[^\s)]+)\)$/);
  if (md) u = md[1];
  u = u.replace(/&amp;/gi, '&').replace(/&#0?38;/g, '&');
  u = u.replace(/&lt;/gi, '<').replace(/&gt;/gi, '>');
  u = u.replace(/&quot;/gi, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/gi, '');
  u = u.replace(/[\s\u200f\u200e\u202a-\u202e]+/g, '');   /* مسافات + علامات اتجاه عربية */
  return u;
}

function korovaAiSections_(text) {
  var t = String(text == null ? '' : text);
  /* 🩹 العنوان كيكتاشف حتى إلا الموديل رجّع النص بلا أسطر جديدة (كيوقع فالتكملة) */
  var pats = [/#{1,4}\s*([1-9])\s*[.\-–—)]/g, /(?:^|\n)\s*([1-9])\s*[.\-–—)]\s*[^\d\s]/g];
  var seen = {}, out = [], p, m, i, num;
  for (p = 0; p < pats.length; p++) {
    m = t.match(pats[p]) || [];
    for (i = 0; i < m.length; i++) {
      num = parseInt((m[i].match(/[1-9]/) || ['0'])[0], 10);
      if (num && !seen[num]) { seen[num] = 1; out.push(num); }
    }
  }
  out.sort(function (a, b) { return a - b; });
  return out;
}

function korovaAiExtractSection_(piece, num) {
  var t = String(piece == null ? '' : piece);
  var re = new RegExp('(?:^|\\n)\\s*(?:#{1,4}\\s*)?' + num + '\\s*[.\\-–—)]');
  var m = re.exec(t);
  if (!m) return '';                       /* ما جاوبش على القسم ⇒ ما نزيدو والو */
  var nextRe = /(?:^|\n)\s*(?:#{1,4}\s*)?[1-9]\s*[.\-–—)]/g;
  nextRe.lastIndex = m.index + m[0].length;
  var nx = nextRe.exec(t);
  return t.slice(m.index, nx ? nx.index : t.length).trim();
}

function korovaAiMissingSections_(text, need) {
  var have = korovaAiSections_(text), want = need || KOROVA_AI_REQUIRED_SECTIONS_, out = [], i;
  for (i = 0; i < want.length; i++) if (have.indexOf(want[i]) < 0) out.push(want[i]);
  return out;
}

function korovaAiEndsClean_(text) {
  var t = String(text == null ? '' : text).replace(/[\s\u200e\u200f]+$/g, '');
  if (!t) return false;
  return /[.!?؟؛:…%٪\d)]$/.test(t);
}

function korovaAiTextComplete_(text, need) {
  var t = String(text == null ? '' : text);
  if (t.replace(/\s+/g, '').length < 200) return false;
  if (korovaAiMissingSections_(t, need).length) return false;
  if (!korovaAiEndsClean_(t)) return false;
  /* آخر قسم لازم يكون فيه كلام (≥60 حرف) ماشي العنوان برك */
  var re = /(?:#{1,4}\s*[1-9]\s*[.\-–—)])|(?:\n\s*[1-9]\s*[.\-–—)]\s*[^\d\s])/g, m2, idx = -1;
  while ((m2 = re.exec(t)) !== null) idx = m2.index + m2[0].length;
  var last = idx >= 0 ? t.slice(idx).replace(/\s+/g, ' ').trim() : t.replace(/\s+/g, ' ').trim();
  return last.length >= 60;
}

function korovaAiCutToSentence_(text) {
  var t = String(text == null ? '' : text);
  if (t.length < 80) return t;
  var cut = t.lastIndexOf('. ');
  var alt = Math.max(t.lastIndexOf('! '), t.lastIndexOf('? '), t.lastIndexOf('؟ '), t.lastIndexOf('؛ '));
  if (alt > cut) cut = alt;
  if (cut < Math.floor(t.length * 0.4)) return t;      /* القطع بعيد بزاف ⇒ نخليو النص */
  return t.slice(0, cut + 1).trim();
}

function korovaAiTail_(text, n) {
  var t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : t.slice(-n);
}

function korovaAiStitch_(a, b) {
  var x = String(a == null ? '' : a).replace(/\s+$/g, '');
  var y = String(b == null ? '' : b).replace(/^\s+/g, '');
  if (!y) return x;
  if (!x) return y;
  var max = Math.min(240, x.length, y.length), i, ov = 0;
  for (i = max; i >= 20; i--) {
    if (x.slice(-i) === y.slice(0, i)) { ov = i; break; }
  }
  return x + (ov ? y.slice(ov) : '\n\n' + y);
}

function korovaAiContinuePrompt_(userPrompt, text, missing) {
  return 'نفس المقال، ونفس البيانات.\n\n' +
    'ها النص اللي كتبتيه حتى دابا (آخر جزء منو):\n[[[\n' + korovaAiTail_(text, 700) + '\n]]]\n\n' +
    'كمّل **من بعد آخر كلمة** بلا ما تعاود شي حاجة كتبتِيها، وبلا مقدمة ولا تفسير.\n' +
    'باقي ناقص: ' + (missing && missing.length ? 'الأقسام ' + missing.join(' و') : 'تكملة القسم الأخير') + '.\n' +
    'خلي نفس الترقيم والعناوين (## 1. … ## 6.) ونفس قواعد الدقة.\n\n' +
    'البيانات:\n' + String(userPrompt || '').slice(0, 4000);
}

function korovaAiSectionPrompt_(userPrompt, num) {
  var names = { 1: '♟️ القصة الرئيسية للمباراة', 2: '⏱️ تسلسل الأحداث', 3: '📊 ماذا تقول الأرقام',
                4: '🌟 تقييم أبرز اللاعبين', 5: '🔄 التبديلات', 6: '🔮 ماذا بعد؟' };
  return 'اكتب **فقط** القسم التالي من مقال تحليل تكتيكي لموقع «كوروفا سبور»:\n' +
    '## ' + num + '. ' + (names[num] || '') + '\n\n' +
    'قواعد: 4 إلى 8 أسطر · غير الأرقام الموجودة فالبيانات · بلا تخمين · بلا مقدمة · سالي بجملة كاملة.\n\n' +
    'البيانات:\n' + String(userPrompt || '').slice(0, 4000);
}

function korovaAiNorm_(v) {
  return String(v == null ? '' : v).toLowerCase().replace(/[^0-9a-z\u0600-\u06FF]+/g, '');
}

function korovaAiLooksLikeEcho_(text, userPrompt) {
  var raw = String(text == null ? '' : text);
  var t = korovaAiNorm_(raw), u = korovaAiNorm_(userPrompt);
  if (t.length < 30 || !u) return false;
  /* فيه عنوان قسم بصيغة Markdown ⇒ مقال ماشي صدى */
  if (/#{1,4}\s*[1-9]\s*[.\-–—)]/.test(raw)) return false;
  if (u.indexOf(t.slice(0, Math.min(60, t.length))) >= 0) return true;
  /* الموديل ممكن يبدّل التنسيق: إلا 7 أجزاء من 10 من النص كاينين فالبيانات ⇒ صدى */
  var step = Math.max(8, Math.floor(t.length / 10)), hits = 0, i;
  for (i = 0; i + step <= t.length; i += step) if (u.indexOf(t.slice(i, i + step)) >= 0) hits++;
  return hits >= 7;
}

function korovaAiGenerateFull_(systemPrompt, userPrompt, maxOutputTokens, opts) {
  opts = opts || {};
  var need = opts.need || KOROVA_AI_REQUIRED_SECTIONS_;
  var rounds = Math.max(1, Math.min(4, Number(opts.rounds) || 3));
  var budget = Math.max(1024, Number(maxOutputTokens) || 4096);
  var text = '', best = '', i, piece, missing;

  try { text = String(korovaAiGenerate_(systemPrompt, userPrompt, budget) || ''); }
  catch (e) { Logger.log('⚠️ korovaAiGenerateFull_: التوليد الأول فشل: ' + e); }
  /* 🩹 إلا عاود البيانات بدل المقال ⇒ ما نبنِيوش عليه، نعاودو مرة بطلب صريح */
  if (korovaAiLooksLikeEcho_(text, userPrompt)) {
    Logger.log('↩️ الموديل عاود البيانات (' + text.length + ' حرف) بلا مقال — نعاودو النداء.');
    try {
      text = String(korovaAiGenerate_(systemPrompt,
        'اكتب المقال الآن بالعناوين المطلوبة (## 1. حتى ## 6.)، ولا تعاود جدول البيانات.\n\n' +
        String(userPrompt || ''), budget) || '');
    } catch (e0) { Logger.log('⚠️ إعادة النداء فشلات: ' + e0); }
  }
  best = text;
  if (korovaAiTextComplete_(text, need)) {
    Logger.log('✅ التحليل كامل من الدورة الأولى (' + text.length + ' حرف · أقسام ' + korovaAiSections_(text).join(',') + ')');
    return text;
  }

  /* الدورات: نقص على جملة كاملة وكمّل */
  for (i = 1; i <= rounds; i++) {
    if (korovaAiTextComplete_(text, need)) break;
    var base = korovaAiCutToSentence_(text);
    missing = korovaAiMissingSections_(base, need);
    Logger.log('✂️ التحليل مقطوع (دورة ' + i + '/' + rounds + '): ' + text.length + ' حرف · ناقص ' +
      (missing.join(',') || 'النهاية') + ' · آخر 40: «' + korovaAiTail_(text, 40) + '»');
    try {
      piece = String(korovaAiGenerate_(systemPrompt, korovaAiContinuePrompt_(userPrompt, base, missing), budget) || '');
    } catch (e2) { Logger.log('⚠️ التكملة ' + i + ' فشلات: ' + e2); break; }
    if (!piece) break;
    if (korovaAiLooksLikeEcho_(piece, userPrompt)) { Logger.log('↩️ التكملة ' + i + ': صدى للبيانات — ما لصقناهاش'); break; }
    text = korovaAiStitch_(base, piece);
    if (text.length > best.length) best = text;
    if (text.length - base.length < 40) break;          /* ما زاد والو ⇒ نوقفو */
  }

  /* آخر حاجز: الأقسام الناقصة نكتبوها بوحدوها (نداء صغير ⇒ مستحيل يتقطع) */
  missing = korovaAiMissingSections_(text, need);
  for (i = 0; i < missing.length; i++) {
    try {
      piece = String(korovaAiGenerate_(systemPrompt, korovaAiSectionPrompt_(userPrompt, missing[i]), 1200) || '');
    } catch (e3) { piece = ''; }
    piece = korovaAiExtractSection_(piece, missing[i]);
    if (piece && piece.length >= 60 && text.indexOf(piece.slice(0, 50)) < 0) {
      text = korovaAiStitch_(text, piece);
      Logger.log('🧩 كتبنا القسم ' + missing[i] + ' بوحدو (' + piece.length + ' حرف)');
    } else if (piece) {
      Logger.log('↩️ القسم ' + missing[i] + ': الجواب ما فيه جديد (ما زدناهش)');
    }
  }

  if (!korovaAiEndsClean_(text)) text = korovaAiCutToSentence_(text);
  var okFinal = korovaAiTextComplete_(text, need);
  Logger.log((okFinal ? '✅' : '⚠️') + ' التحليل النهائي: ' + text.length + ' حرف · أقسام ' +
    korovaAiSections_(text).join(',') + (okFinal ? '' : ' · ناقص ' + korovaAiMissingSections_(text, need).join(',')));
  return text.length ? text : best;
}

function korovaAiMergeWithFallback_(aiText, fbText, need) {
  var t = String(aiText == null ? '' : aiText);
  var fb = String(fbText == null ? '' : fbText);
  if (!fb) return t;
  if (!t || t.replace(/\s+/g, '').length < 60) return fb;
  if (!korovaAiEndsClean_(t)) t = korovaAiCutToSentence_(t);      /* ما نبداوش من وسط كلمة */
  var miss = korovaAiMissingSections_(t, need), i, seg, added = 0;
  for (i = 0; i < miss.length; i++) {
    seg = korovaAiExtractSection_(fb, miss[i]);
    if (seg && seg.length >= 40 && t.indexOf(seg.slice(0, 40)) < 0) {
      t = korovaAiStitch_(t, seg);
      added++;
    }
  }
  Logger.log('🧩 الدمج مع الهيكلي: +' + added + ' قسم (' + miss.join(',') + ') ⇒ ' + t.length + ' حرف');
  return t;
}

export {
  korovaProcessEndedMatchesForTacticalAnalysis,
  korovaBuildTacticalArticle_,
  korovaGenerateTacticalBoardSvg_,
  korovaGenerateTacticalScorecardSvg_,
  korovaTelegramFetchMatches_,
  korovaTelegramFetchMatchDetails_,
  korovaWorkerDetailsExact_,
  korovaTelegramDetailsEvents_,
  korovaParseMatchStatistics_,
  korovaGenerateFallbackTacticalText_,
  korovaTacticalSubstitutionSection_,
  korovaEnsureTacticalSubstitutions_,
  korovaHasRealStats_,
  korovaHasRealLineups_,
  korovaEspnFallback_,
  korovaAuditTacticalNumbers_,
  korovaTacticalFindDuplicate_,
  korovaTacticalStatNumber_,
  korovaFotmobExtractStats_,
  korovaFotmobDirectStats_
};
