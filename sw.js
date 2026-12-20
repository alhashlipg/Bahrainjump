/* Jump Bahrain service worker
   - الصفحة: من الشبكة أولاً (عشان النتائج والتحديثات تطلع على طول)، ولو ما في إنترنت تفتح آخر نسخة محفوظة.
   - الأيقونات والملفات الثابتة: من الذاكرة أولاً.
   عند أي تغيير كبير غيّر رقم VERSION. */
var VERSION = 'jb-v4';
var SHELL = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; })
      .map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  var u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== self.location.origin) return;
  if (u.pathname.indexOf('/api/') === 0 || u.pathname.indexOf('/admin') === 0) return; // البيانات الحية وصفحة الإدارة: من الشبكة دائمًا
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (res) {
      var copy = res.clone();
      if (u.pathname === '/' || u.pathname === '/index.html') caches.open(VERSION).then(function (c) { c.put('./index.html', copy); });
      return res;
    }).catch(function () { return caches.match('./index.html'); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    return hit || fetch(req).then(function (res) {
      if (res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
      return res;
    });
  }));
});
