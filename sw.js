// sw.js - يخزن واجهة النظام للعمل دون اتصال (البيانات تتطلب الخادم)
'use strict';
const CACHE = 'hr-osol-v1029'; // ارفع الرقم مع كل تعديل في الواجهة (وارفع APP_VERSION في core.js بنفس الرقم)
const ASSETS = ['/', '/index.html', '/styles.css', '/i18n-dict.js', '/i18n.js', '/company-sections.js', '/company-activities.js', '/company-roles.js', '/core.js', '/sheet.js', '/views1.js', '/views2.js', '/views3.js', '/views4.js', '/views5.js', '/acct.js', '/acct2.js', '/acct3.js', '/acct4.js', '/acct5.js', '/acct6.js', '/theme.css', '/theme-odoo.css', '/site.css', '/site.js', '/dash.js', '/round2.js', '/manifest.webmanifest', '/logo.svg', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png', '/favicon-32.png', '/fonts/cairo-var.woff2', '/fonts/inter-var.woff2'];

self.addEventListener('install', (e) => {
  // reload = تجاوز كاش المتصفح وجيب أحدث نسخة من السيرفر
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(ASSETS.map((u) => fetch(new Request(u, { cache: 'reload' })).then((r) => { if (r.ok) return c.put(u, r); }).catch(() => {})))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// الشبكة الأول (أحدث نسخة دايمًا)، والكاش بس لو مفيش نت أو السيرفر بطيء أكتر من 6 ثواني
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.endsWith('.apk')) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const net = fetch(e.request, { cache: 'no-cache' }).then((res) => { if (res.ok) c.put(e.request, res.clone()); return res; });
    // v754: ملفات الواجهة (js/css/html) بتستنى الشبكة لآخر لحظة — الكاش القديم مش بديل عن نسخة جديدة بعد النشر
    const critical = /\.(js|css)$/.test(url.pathname) || url.pathname === '/' || url.pathname.endsWith('.html');
    try {
      return await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), critical ? 45000 : 6000))]);
    } catch (err) {
      const hit = await c.match(e.request, { ignoreSearch: true });
      return hit || net;
    }
  })());
});
