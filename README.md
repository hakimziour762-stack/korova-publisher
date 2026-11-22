# تفعيل محرك KOROVA TACTICS

هذا المحرك بديل مستقل قابل للتشغيل من GitHub Actions، ويحدّث منشورات Blogger الحالية المطابقة للـ `matchId` بدلاً من تكرارها. يمكن كذلك إنشاء المنشور إذا لم يوجد. لم يُعدّل ملف `SOURCES.md` الأصلي؛ ملف الإضافة هو `uploads/SOURCES-TACTICAL-ADDENDUM.md`.

## وش راه يدير؟

- يجيب بيانات المباراة من Worker حسب `matchId`؛ ما يخترعش إحصاءات خارج الرد.
- يكتب قراءة من 4 طبقات: مواجهة الرسوم، مؤشرات البناء/التقدم/الدفاع مع التحفظ على غياب التتبع، أثر اللاعبين حسب التشكيلة والتقييمات المتوفرة، وقراءة التبديلات/البطاقات والأهداف دون ادعاء السببية.
- يحافظ على علامات منع التكرار `korova-match:<id>` و`KOROVA_TACTICS_MATCH_ID:<id>`، ويترك سطر مصدر الأرقام الحالي `مصدر الأرقام: Worker الموقع` كما هو، مع العبارة `المصدر: أرقام هذه المواجهة فقط.`
- ينشئ SVG للنتيجة ولوحة تشكيل تقريبية، ويصرّح بأن اللوحة ليست بيانات تمركز فعلية.
- المراجع الكبيرة في الملحق تُستخدم للمفاهيم والمقارنة فقط، ولا تُنسب إليها أرقام Worker ولا تُدّعى مراجعة صفحة لم تُفتح.

## الملفات

- `korova-tactics-engine.mjs` — التحليل الحتمي.
- `korova-tactics-render.mjs` — بناء المقال والرسوم.
- `korova-tactics-publish.mjs` — OAuth، العثور على منشور موجود، تحديثه بـ Blogger `PUT` أو إنشاء منشور جديد.
- `korova-tactics.yml` — تشغيل يدوي لمباراة واحدة أو ترقية المنشورات القديمة.
- `korova-tactics.test.mjs` — اختبارات محلية دون شبكة حقيقية.
- `uploads/SOURCES-TACTICAL-ADDENDUM.md` — إضافة المصادر، مع إبقاء `SOURCES.md` كما هو.

## إعداد GitHub Actions

انسخ ملفات `korova-tactics-*.mjs` و`korova-tactics.yml` إلى جذر مستودع GitHub Actions الذي تريده، وضع ملف المصدر الإضافي بمجلد `uploads/` (للتوثيق). من Settings → Secrets and variables → Actions أضف الأسرار الثلاثة نفسها التي يستخدمها ناشر Blogger:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REFRESH_TOKEN`

الافتراضي Blog ID هو `5853455550669758392`؛ إذا كان الناشر الحالي عندك يستعمل Blog ID مختلف، أضف متغير `BLOGGER_BLOG_ID`. ولتغيير Worker أضف `KOROVA_WORKER_URL`.

## الاستخدام اليدوي

من Actions شغّل **KOROVA TACTICS — Upgrade & Publish**:

- `match_id`: يجيب المباراة المطلوبة ويبحث عن منشور `تحليل-تكتيكي` بنفس العلامة؛ إن وجده يحدّثه، وإلا ينشر واحداً.
- `mode=upgrade_existing`: يمسح المنشورات القديمة ذات العلامات ويحدّث حتى العدد الذي تحدده، ويتخطى ما سبق أن رقّاه المحرك.
- `mode=update_only`: لا ينشئ منشوراً جديداً؛ يفشل بوضوح إن لم يعثر على منشور مطابق.

لا ترفع هذا المشروع إلى Render أو تعدّل الـ Worker الحالي: الملفات هنا تعمل كمسار نشر مستقل. إذا كان عندك مصدر TypeScript غير مرفوع في `korova-publisher`، ما نقدرش ندمج داخله مباشرة بلا ملفات `src/`؛ استعمل GitHub Actions إلى أن ترفع تلك الملفات.

## اختبار محلي

يتطلب Node.js 20+:

```sh
node --test korova-tactics.test.mjs
node korova-tactics-publish.mjs --match-id 5795521
node korova-tactics-publish.mjs --upgrade-existing --limit 5
```

أوامر النشر الأخيرة حقيقية: ما تشغّلهاش إلا بعد ضبط الأسرار. الاختبارات تستعمل شبكة وهمية.
