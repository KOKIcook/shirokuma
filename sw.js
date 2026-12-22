// オフライン用：ゲーム一式を端末に保存し、通信なしでも開けるようにする
const CACHE = 'shirokuma-3a84295e5d';
const FILES = ['./', './index.html', './game.js', './lib/three.module.js', './icon.png', './manifest.json'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('shirokuma-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request.mode === 'navigate' ? './index.html' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
