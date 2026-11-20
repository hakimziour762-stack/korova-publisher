/* 🔗 KOROVA — روابط وصفية (SEO slugs) للمقالات والصفحات فـBlogger
 * ═══════════════════════════════════════════════════════════════════
 * Blogger ما كيقبلش custom permalink من الـAPI (تأكدنا: StackOverflow + Docs).
 * إذن الحل هو «حيلة العنوان»:
 *
 *   الـAPI كيبني الـslug من العنوان ⇒ publish بعنوان = slug لاتيني
 *   ⇒ الـURL كيولي /2026/11/my-slug.html
 *   ⇒ من بعد نرجّعو العنوان العربي.
 *
 * النتيجة: رابط إنجليزي وصفي + عنوان عربي فـالصفحة. 🎯
 * ═══════════════════════════════════════════════════════════════════ */

const AR_LAT = {
  أ: "a", إ: "i", آ: "a", ا: "a", ب: "b", ت: "t", ث: "th", ج: "j", ح: "h",
  خ: "kh", د: "d", ذ: "dh", ر: "r", ز: "z", س: "s", ش: "sh", ص: "s", ض: "d",
  ط: "t", ظ: "z", ع: "a", غ: "gh", ف: "f", ق: "q", ك: "k", ل: "l", م: "m",
  ن: "n", ه: "h", و: "w", ي: "y", ى: "a", ة: "a", ء: "", ئ: "i", ؤ: "o",
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6",
  "٧": "7", "٨": "8", "٩": "9",
};

const STOP = new Set([
  "في", "من", "على", "إلى", "الى", "عن", "مع", "هذا", "هذه", "ذلك", "التي",
  "الذي", "بعد", "قبل", "بين", "حتى", "كل", "قد", "كان", "كانت", "ما", "لا",
  "the", "a", "an", "of", "and", "to", "in", "for", "on", "with",
]);

/** يحوّل نص عربي/لاتيني لـslug نظيف */
export function slugify(text, { max = 60, sep = "-" } = {}) {
  const words = String(text || "")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")          // تشكيل + تطويل
    .replace(/[^\p{L}\p{N}\s-]+/gu, " ")                   // رموز ⇒ مسافة
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const out = [];
  let len = 0;
  for (const w of words) {
    const plain = [...w].map((ch) => (AR_LAT[ch] !== undefined ? AR_LAT[ch] : ch)).join("");
    const clean = plain.toLowerCase().replace(/[^a-z0-9-]+/g, "").replace(/-+/g, "-");
    if (!clean) continue;
    if (STOP.has(w) || STOP.has(clean)) continue;         // كلمات فارغة
    if (len + clean.length + 1 > max) break;
    out.push(clean);
    len += clean.length + 1;
  }
  const slug = out.join(sep).replace(/^-+|-+$/g, "");
  return slug || "korova-" + Math.random().toString(36).slice(2, 8);
}

/* كلمات مفتاحية إنجليزية جاهزة لكل نوع — باش الرابط يكون مفهوم عالميًا
   مثال: /2026/11/tactical-cameroon-senegal.html */
const KEYWORD_MAP = {
  tactical_secrets:       ["tactics"],
  historical_comparisons: ["history-comparison"],
  transfer_analysis:      ["transfer"],
  unforgettable_stories:  ["story"],
  algerian_memory:        ["algeria"],
  numbers_tell:           ["stats"],
  future_talents:         ["talents"],
};

/* أسماء الأندية/المنتخبات الشائعة ⇒ إنجليزي (باش الـslug مقروء) */
const ENTITY = [
  [/الجزائر|الخضر/g, "algeria"], [/المغرب/g, "morocco"], [/تونس/g, "tunisia"],
  [/مصر/g, "egypt"], [/السنغال/g, "senegal"], [/الكاميرون/g, "cameroon"],
  [/كوت ديفوار|ساحل العاج/g, "ivory-coast"], [/نيجيريا/g, "nigeria"],
  [/ريال مدريد/g, "real-madrid"], [/برشلونة/g, "barcelona"],
  [/مانشستر يونايتد/g, "man-utd"], [/مانشستر سيتي/g, "man-city"],
  [/ليفربول/g, "liverpool"], [/أرسنال|ارسنال/g, "arsenal"],
  [/تشيلسي/g, "chelsea"], [/بايرن/g, "bayern"], [/دورتموند/g, "dortmund"],
  [/باريس سان/g, "psg"], [/يوفنتوس/g, "juventus"], [/ميلان/g, "milan"],
  [/إنتر/g, "inter"], [/نابولي/g, "napoli"], [/فيفا/g, "fifa"],
  [/يويفا|أوروبا/g, "uefa"], [/كاف/g, "caf"], [/كأس العالم/g, "world-cup"],
  [/كان|أمم أفريقيا/g, "afcon"], [/دوري أبطال/g, "champions-league"],
];

/** رابط وصفي قصير ومفهوم: tactical-cameroon-senegal-2027 */
export function slugFor(title, typeId = "") {
  // 1) الكلمة المفتاحية تاع النوع (إنجليزي)
  const kw = (KEYWORD_MAP[typeId] || []).slice(0, 1);

  // 2) الكيانات (أندية/منتخبات) اللي كاينة فالعنوان
  const ents = [];
  for (const [re, en] of ENTITY) {
    if (re.test(title) && !ents.includes(en)) ents.push(en);
    if (ents.length >= 2) break;
  }

  // 3) الأرقام المهمة (2025، 2027، 2030)
  const year = (String(title).match(/\b(20[2-9]\d)\b/) || [])[1];

  // 4) الباقي: 2-3 كلمات لاتينية من العنوان (بلا حشو)
  const rest = slugify(title, { max: 34 })
    .split("-")
    .filter((w) => w.length > 2 && !ents.some((e) => e.includes(w)))
    .slice(0, 3);

  // بلا تكرار (algeria-algeria)
  const seen = new Set();
  const parts = [...kw, ...ents, ...rest, year]
    .filter(Boolean)
    .filter((p) => (seen.has(p) ? false : (seen.add(p), true)));
  let slug = parts.join("-").replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "");

  if (slug.length > 70) slug = slug.slice(0, 70).replace(/-[^-]*$/, "");
  return slug || "korova-" + Date.now().toString(36);
}

/* ─────────────────────────────────────────────────────────────
   نشر بمسلك SEO: publish بعنوان لاتيني ⇒ بدّل للعنوان العربي
   ───────────────────────────────────────────────────────────── */
export async function publishWithSeoSlug({ base, headers, slug, title, content, labels, fetchJson }) {
  // 1) publish بعنوان = slug ⇒ الـURL كيولي /2026/11/<slug>.html
  const created = await fetchJson(`${base}?isDraft=false`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "blogger#post", title: slug, content, labels }),
  });
  if (!created.id || !created.url) throw new Error("BLOGGER_CONFIRMATION_MISSING");

  // 2) نرجّعو العنوان العربي (الـURL ما كيتبدلش)
  const patched = await fetchJson(`${base}/${encodeURIComponent(created.id)}`, {
    method: "PATCH",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "blogger#post", id: created.id, title, content, labels }),
  });

  return {
    id: created.id,
    url: created.url,               // ← الرابط الوصفي
    title: patched.title || title,  // ← العنوان العربي
    slug,
    seo: true,
  };
}
