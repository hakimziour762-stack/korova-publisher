# تفعيل محرك KOROVA TACTICS

هذا المحرك بديل مستقل قابل للتشغيل من GitHub Actions، ويحدّث منشورات Blogger الحالية المطابقة للـ `matchId` بدلاً من تكرارها. يمكن كذلك إنشاء المنشور إذا لم يوجد. لم يُعدّل ملف `SOURCES.md` الأصلي؛ ملف الإضافة هو `uploads/SOURCES-TACTICAL-ADDENDUM.md`.

## وش راه يدير؟

- يجيب بيانات المباراة من Worker حسب `matchId`؛ ما يخترعش إحصاءات خارج الرد.
- يضيف سياقاً خاصاً بكل مباراة من أحداثها: ترتيب الأهداف والنتيجة لحظة الطرد، البطاقات، التبديلات بعدها، فورمة آخر النتائج، والملعب/الحكم إذا توفروا. يميّز الوقائع الزمنية عن السببية ولا ينسب الفوز للطرد أو التبديل وحده.
- يكتب قراءة من 4 طبقات: مواجهة الرسوم، مؤشرات البناء/التقدم/الدفاع مع التحفظ على غياب التتبع، أثر اللاعبين حسب التشكيلة والتقييمات المتوفرة، وقراءة التبديلات/البطاقات والأهداف وفق ظرف المباراة.
- يحافظ على علامات منع التكرار `korova-match:<id>` و`KOROVA_TACTICS_MATCH_ID:<id>`، ويترك سطر مصدر الأرقام الحالي `مصدر الأرقام: Worker الموقع` كما هو، مع العبارة `المصدر: أرقام هذه المواجهة فقط.`
- ينشئ SVG للنتيجة ولوحة تشكيل تقريبية، ويصرّح بأن اللوحة ليست بيانات تمركز فعلية.
- المراجع الكبيرة في الملحق تُستخدم للمفاهيم والمقارنة فقط، ولا تُنسب إليها أرقام Worker ولا تُدّعى مراجعة صفحة لم تُفتح.

## الملفات

- `korova-tactics-engine.mjs` — التحليل الحتمي.
- `korova-tactics-render.mjs` — بناء المقال والرسوم؛ لا يظهر إحالة التحليل إلا لنص تحليلي متخصص مستخرج، ويميّز بوضوح بين النص الكامل والمقتطف.
- `korova-tactics-nim.mjs` — استدعاء NVIDIA NIM المتوافق مع OpenAI، مع حظر نقطة NVIDIA API التجريبية والتحقق من أن إحالات النموذج لا تتجاوز روابط المصادر التي جرى العثور عليها.
- `korova-tactics-publish.mjs` — OAuth، العثور على منشور موجود، تحديثه بـ Blogger `PUT` أو إنشاء منشور جديد.
- `korova-tactics-sources.mjs` — يبحث بالترتيب في Coaches’ Voice ثم The Guardian ثم The Athletic، مع إبقاء المصادر الثلاثة ضمن مسار البحث؛ وبعدها فقط ينتقل للمصادر البديلة. يُصنّف تقرير Guardian على أنه تحليل تكتيكي فقط إذا توفر نص كامل كافٍ ويتضمن إشارات تكتيكية متعددة؛ وإلا يبقى تغطية صحفية. صفحات Box Score في The Athletic تبقى بيانات، ولا تُقدّم كتحليل. يشترط تطابق تاريخ المباراة أو تاريخ نشر قريب مع عنوان يتناول المواجهة؛ النتيجة وحدها لا تثبت تطابق المباراة. يزيل تكرار روابط المصدر ويعتبر النص الخام فقط مادة مستخرجة.
- `korova-tactics.yml` — تشغيل يدوي لمباراة واحدة أو ترقية المنشورات القديمة.
- `korova-tactics.test.mjs` — اختبارات محلية دون شبكة حقيقية.
- `uploads/SOURCES-TACTICAL-ADDENDUM.md` — إضافة المصادر، مع إبقاء `SOURCES.md` كما هو.

## إعداد GitHub Actions — Cloudflare Workers AI (الافتراضي)

انسخ ملفات `korova-tactics-*.mjs` و`korova-tactics.yml` إلى جذر مستودع GitHub Actions، وضع ملف المصدر الإضافي بمجلد `uploads/` للتوثيق. الـworkflow يدوي فقط. Cloudflare Workers AI هو مزوّد الذكاء الافتراضي عندما يتوفر نص تحليلي متخصص كامل ومطابق للمباراة. إذا لم يوجد هذا النص، يستخدم المحرك قراءة حتمية متحفظة بدلاً من اختلاق إحالة أو ادعاء خطة تكتيكية. NVIDIA يبقى خياراً احتياطياً يمكن اختياره.

في مستودع GitHub افتح **Settings → Secrets and variables → Actions** ثم أضف: 

**Repository variables** (زر **New repository variable**):
- `CLOUDFLARE_ACCOUNT_ID` — معرّف الحساب من صفحة Cloudflare Workers AI.
- `AI_PROVIDER` — اكتب `cloudflare` (وهو الافتراضي حتى لو تركت المتغير غير موجود).
- `CLOUDFLARE_MODEL` — اختياري؛ الافتراضي `@cf/meta/llama-3.3-70b-instruct-fp8-fast`.

**Repository secrets** (زر **New repository secret**):
- `CLOUDFLARE_API_TOKEN` — من لوحة Cloudflare افتح **Workers AI → Use REST API → Create a Workers AI API Token**، ثم انسخ التوكن مرة واحدة إلى هذا السر. إذا أنشأته يدوياً، امنحه صلاحية Workers AI المناسبة. لا تضعه في ملف أو ترسله في المحادثة.
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REFRESH_TOKEN`
- `TAVILY_API_KEY` — للبحث الآلي عن صفحات تخص المباراة.

Workers AI يعطي حصة مجانية قدرها **10,000 Neurons يومياً**؛ بعد استهلاكها تتطلب الطلبات الإضافية خطة Workers Paid وتُحاسب حسب الاستهلاك. العدد الفعلي للتحليلات يختلف حسب النموذج وطول نص المباراة والمصادر. نموذج Cloudflare الافتراضي هو Llama 3.3 70B. [التسعير الرسمي](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [توثيق النموذج](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/).

**إذا أردت الرجوع إلى NVIDIA بدلاً من Cloudflare:** غيّر `AI_PROVIDER` إلى `nvidia`، وأضف `NVIDIA_API_KEY` كسِرّ و`NVIDIA_API_URL` كمتغير أو سرّ (عنوان endpoint إنتاجي مرخّص ومتوافق مع Chat Completions). يمكن استخدام `NVIDIA_BASE_URL` بدلاً منه، و`NVIDIA_MODEL` أو `NVIDIA_AI_MODEL` اختيارياً؛ الافتراضي `nvidia/nemotron-3-ultra-550b-a55b`. لا تستخدم `integrate.api.nvidia.com` لأنها نقطة تجربة محظورة في مسار الإنتاج.

إذا غاب إعداد المزوّد أو فشل التحليل أو لم تجتز المخرجات والتحقق من إحالات المصادر، يتوقف التشغيل قبل أي كتابة إلى Blogger. إعدادات Worker/Cloudflare الموجودة لا تنتقل تلقائياً إلى GitHub Actions، لذلك يلزم إضافة Account ID والتوكن إلى المستودع كما سبق.

أنشئ مفتاح Tavily المجاني (ما تحتاجش اشتراك مدفوع ولا بطاقة بنكية)، ثم خزّنه كسِرّ GitHub باسم `TAVILY_API_KEY` فقط (ما تحطوش في ملف أو كود). توثيق Tavily يذكر 1,000 رصيد بحث شهري مجاني؛ كل بحث أساسي يستهلك رصيداً واحداً [الرصيد والتسعير الرسمي](https://docs.tavily.com/documentation/api-credits). الواجهة تستعمل `POST https://api.tavily.com/search` وترويسة `Authorization: Bearer ...` [دليل API الرسمي](https://docs.tavily.com/api-reference/introduction).

الافتراضي Blog ID هو `5853455550669758392`؛ إذا كان الناشر الحالي عندك يستعمل Blog ID مختلف، أضف متغير `BLOGGER_BLOG_ID`. ولتغيير Worker أضف `KOROVA_WORKER_URL`.

## الاستخدام اليدوي

من Actions شغّل يدوياً **KOROVA TACTICS — Upgrade & Publish**. أُزيل التشغيل الدوري كي لا تُحدّث المقالات الحية تلقائياً:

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

تشغيل workflow أو أوامر النشر يغيّر Blogger فعلياً؛ شغّلها يدوياً فقط بعد ضبط الأسرار والمتغيرات ومراجعة `match_id`. الاختبارات تستعمل شبكة وهمية.
