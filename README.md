# Alameeere Unified API

تم تجميع وحدات JavaScript الثماني في تطبيق Express واحد، مع إبقاء كل وحدة تحت بادئة مستقلة لتفادي تعارض المسارات.

## الوحدات والمسارات
- `/topcinma` — من `topcinma.js`
- `/dramalive` — من `dramalive_api.js`
- `/floratv` — من `laroza_api.js`
- `/xtream` — من `Xtream.js`
- `/sham` — من `sham.js`
- `/sports` — من `yacintv.js`
- `/sports-web` — من `ytvweb.js`
- `/youtube` — من `yt.js`
- `/health` — فحص حالة الخدمة
- `/api` — قائمة الوحدات

## تشغيل محلي
1. ثبّت Node.js 20 أو أحدث.
2. انسخ `.env.example` إلى `.env` وأدخل القيم السرية بنفسك.
3. نفّذ `npm install` ثم `npm start`.
4. افتح `http://localhost:3000/health`.

## GitHub Pages
GitHub Pages يستضيف الواجهة الثابتة فقط ولا يشغّل Express/Node.js. مجلد `docs/` هو واجهة قابلة للنشر على GitHub Pages. بعد نشر API على استضافة تدعم Node.js، ضع عنوان API في `docs/config.js` ثم انشر مجلد `docs` على GitHub Pages.

## متغيرات البيئة
- `SECRET_KEY`: مفتاح طويل وعشوائي وثابت؛ استخدم القيمة نفسها بعد كل إعادة نشر.
- `SHAM_SERVER_URL`, `SHAM_USERNAME`, `SHAM_PASSWORD`: بيانات اتصال Xtream الخاصة بوحدة `sham.js`.

لا ترفع ملف `.env` إلى GitHub. تم حذف بيانات الدخول الثابتة من `sham.js` ونقلها إلى متغيرات البيئة. إذا كانت بيانات الدخول الأصلية قد نُشرت علناً، غيّرها لدى مزود الخدمة.

## تنبيه
الدمج يحافظ على منطق الوحدات ومساراتها الأصلية قدر الإمكان، لكنه لا يضمن أن المصادر الخارجية تعمل دائماً؛ قد تتغير مواقعها أو تحجب الطلبات أو تتطلب بيانات دخول صالحة. يجب اختبار كل مسار بعد النشر.
