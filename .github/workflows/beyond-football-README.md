# KOROVA – ما وراء كرة القدم: النشر المباشر على Blogger

هذه النسخة تستجيب لطلب تفعيل النشر المباشر بعد نجاح التوليد والحارس. تبقى داخل `korova-publisher` ولا تنشئ مشروعًا مستقلًا.

## الملفات المطلوب رفعها

ضع هذه الملفات مباشرة في `.github/workflows/`:

- `beyond-football-publish.mjs`: جديد؛ النشر على Blogger، منع التكرار، وكتابة رابط التدوينة في Summary.
- `beyond-football-publish.test.mjs`: جديد؛ 6 اختبارات للنشر والأمان.
- `beyond-football-prepare.yml`: استبدال؛ اسم العملية يصبح **Beyond Football Publish Live** وتنشر مباشرة.
- `beyond-football-validate.yml`: استبدال؛ يشغل اختبارات النشر مع بقية الاختبارات.
- `beyond-football-README.md`: استبدال بهذه التعليمات.

لا تحتاج إلى تغيير `beyond-football-render.mjs` أو `beyond-football-theme.css` أو ملفات الحارس الموجودة.

## التشغيل

1. افتح **Actions → Beyond Football Publish Live → Run workflow**.
2. في `matchId` اكتب الأرقام فقط، مثل `5749735`.
3. بعد نجاح العملية، افتح **Summary** في أعلى صفحة التشغيل.
4. ستجد **فتح التدوينة** مع رابط Blogger ومعرف المنشور.

لا يوجد Artifact عند النجاح؛ الرابط يظهر مباشرة في Summary. ملفات التصحيح تُرفع فقط إذا فشلت العملية.

## ماذا يحدث داخل العملية؟

1. تشغيل اختبارات الحارس والمولد والناشر.
2. جلب المباراة من Worker وتوليد المقال وتشغيل الحارس.
3. إعادة تشغيل الحارس داخل سكربت النشر قبل أي طلب OAuth.
4. فحص منشورات السلسلة بحثًا عن `matchId` لمنع تكرار المباراة.
5. النشر على Blogger بـ`isDraft=false`.
6. اشتراط رجوع `id` و`url` من Blogger قبل إعلان النجاح.
7. كتابة الرابط في `$GITHUB_STEP_SUMMARY`.

إذا كانت المباراة منشورة مسبقًا، تنجح العملية وتعرض الرابط الموجود من دون إنشاء تدوينة ثانية.

## إعدادات Blogger

يستخدم الناشر أسرار GitHub الموجودة في مشروعك بالفعل:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REFRESH_TOKEN`

لا ترسل قيمها في المحادثة ولا تضيفها إلى الملفات. يمكن ضبط متغير المستودع الاختياري `BEYOND_FOOTBALL_BLOG_ID`؛ وإلا يستخدم نفس المدونة الحالية المعتمدة في مشروع KOROVA.

## الاختبارات

```bash
node --test .github/workflows/beyond-football-guard.test.mjs .github/workflows/beyond-football-render.test.mjs .github/workflows/beyond-football-publish.test.mjs
```

المجموع: **37 اختبارًا**؛ 23 للحارس، 8 للمولد، و6 للناشر.

يغطي الناشر: نقص إعدادات OAuth، النشر Live، إضافة علامة `matchId`، منع التكرار، منع النشر عند فشل الحارس، أخطاء Blogger، وغياب رابط التأكيد.

## الحدود

- لا Cron ولا نشر مجدول؛ التشغيل يدوي ويؤدي إلى نشر Live مباشرة لأن المستخدم طلب ذلك.
- إحصائيات المباراة من Worker فقط، ولا يتغير مصدر البيانات أو قالب الموقع أو الأنظمة الأخرى.
- نجاح الاختبارات لا يُعلن نشرًا حقيقيًا؛ النجاح الفعلي يتطلب رابطًا مؤكدًا من Blogger.
