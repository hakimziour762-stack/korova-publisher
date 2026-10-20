/* مشغّل خدمة خفيف: يمكّن تثبيت PWA دون تخزين مؤقت للبيانات الحساسة */
self.addEventListener("install", (e) => {
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(self.clients.claim());
});
self.addEventListener("fetch", (e) => {
  // شبكة أولًا دائمًا — لا بيانات قديمة في أداة نشر
  e.respondWith(
    fetch(e.request).catch(
      () =>
        new Response("غير متصل — أعد المحاولة عند عودة الشبكة", {
          status: 503,
          headers: { "content-type": "text/plain; charset=utf-8" },
        }),
    ),
  );
});
