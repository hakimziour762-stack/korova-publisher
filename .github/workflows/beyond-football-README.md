# إضافة KOROVA – ما وراء كرة القدم إلى korova-publisher

هذه الملفات تتبع نفس المشروع الحالي، وليست مشروعًا مستقلًا. توضع مباشرة داخل:

```text
korova-publisher/.github/workflows/
```

## الملفات

- `beyond-football-editorial.md`: الأساس التحريري مع الحفاظ على الأقسام السبعة وملف المواجهة.
- `beyond-football.config.json`: إعدادات الموسم والحداثة والأقسام والمصادر.
- `beyond-football-guard.mjs`: حارس التحقق قبل أي خطوة نشر.
- `beyond-football-guard.test.mjs`: 23 اختبارًا للحارس.
- `beyond-football-validate.yml`: Workflow للتحقق فقط، بلا نشر وبلا Secrets.

## التشغيل

من جذر `korova-publisher`:

```bash
node --test .github/workflows/beyond-football-guard.test.mjs
```

يتطلب Node.js 20 أو أحدث ولا يحتاج `npm install` ولا ملف `package.json` جديدًا.

## الاستخدام قبل النشر

```js
import { validateBeyondFootballArticle } from './beyond-football-guard.mjs';

const result = validateBeyondFootballArticle(articleInput);
if (!result.ok) {
  // منع Blogger POST وعرض الأخطاء للمراجعة.
  console.error(result.errors);
}
```

الحارس لا يجلب بيانات ولا يصححها ولا يخترعها ولا ينشر. يجب تمرير البيانات الحقيقية أولًا، ثم فحصها قبل أي POST.

## الحدود

- لا تعديل على `direct-news` أو التحليلات أو History أو التشكيلات أو Blogger أو Worker.
- لا يوجد مولد مقالات أو Workflow نشر جديد في هذه الحزمة.
- `sportmonks_test` يبقى غير معتمد حتى ينجح اختبار التغطية والدقة والترخيص.
- عند تغيير الموسم، حدّث `currentSeason` في `beyond-football.config.json` بقرار تحريري، وليس للسماح بمرور بيانات قديمة.
