// Service worker: שומר את מעטפת המשחק כדי שייפתח מיד, וכדי שמצב יחיד יעבוד גם בלי אינטרנט. החדר החי תמיד מהרשת.
const VERSION = 'trivia-v14';
const SHELL = ['/', '/index.html', '/app.css?v=14', '/guard.css?v=14', '/guard.js?v=14', '/app.js?v=14', '/engine.js?v=14', '/questions.js?v=14', '/qrcode.js?v=14', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION)
    .then((c) => Promise.all(SHELL.map((u) => fetch(u, { cache: 'reload' }).then((r) => (r.ok ? c.put(u, r) : null)).catch(() => null))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    // קודם מהרשת, כדי שגרסה חדשה תגיע מיד. העמוד השמור רק כשאין אינטרנט.
    const legal = /^\/(privacy|terms|accessibility|sheelot-trivia(-[a-z-]+)?)\.html$/.test(url.pathname); // גם עמודי התוכן נשמרים תחת הכתובת שלהם, ולא דורסים את המשחק השמור
    const page = legal ? url.pathname : '/index.html';
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(page, copy)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(page).then((hit) => hit || caches.match('/index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {}); }
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
