const cacheName = 'match-my-heart-v14';
const coreAssets = [
  './',
  './index.html',
  './style.css',
  './manifest.json',
  './globals.js',
  './saveandload.js',
  './ui.js',
  './powerups.js',
  './boosters.js',
  './level-initialize.js',
  './game-engine.js',
  './input.js',
  './debug.js',
  './level-end.js',
  './icon-192.png',
  './icon-512.png',
  './assets/theme/bg-cozy.jpg',
  './assets/ui/logo-ribbon.png',
  './assets/ui/banner-palyak.png',
  './assets/ui/banner-emlekeink.png',
  './assets/ui/banner-bolt.png',
  './assets/ui/btn-menu.png',
  './assets/ui/btn-close.png',
  './assets/ui/ice-tile-1.png',
  './assets/ui/ice-tile-2.png',
  './assets/ui/card-gold.png',
  './assets/ui/card-pink.png',
  './assets/ui/card-locked.png',
  './assets/ui/pill-cream.png',
  './assets/ui/btn-shop.png',
  './assets/ui/btn-play.png',
  './assets/ui/btn-gallery.png',
  './assets/ui/btn-home.png',
  './assets/ui/btn-restart.png',
  './assets/ui/leaf-sprig.png',
  './assets/ui/modal-card-bg.png',
  './assets/ui/score-pill-bg.png',
  './assets/hearts/heart-pink.png',
  './assets/hearts/heart-blue.png',
  './assets/hearts/heart-yellow.png',
  './assets/hearts/heart-green.png',
  './assets/hearts/heart-orange.png',
  './assets/hearts/heart-purple.png',
  './assets/hearts/heart-red.png',
  './assets/hearts/heart-pearl.png',
  './assets/icons/ice.png',
  './assets/icons/wall.png',
  './assets/icons/rocket.png',
  './assets/icons/bomb.png',
  './assets/icons/colorbomb.png',
  './assets/icons/hammer.png',
  './assets/icons/rowclear.png',
  './assets/icons/colclear.png',
  './assets/icons/freeswap.png',
  './assets/icons/shuffle.png',
  './assets/icons/life-heart.png',
  './assets/icons/heart-refill.png',
  './assets/icons/heart-limit.png',
  './assets/icons/star.png'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(cacheName).then((cache) => cache.addAll(coreAssets))
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== cacheName).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  const isDocumentOrCode =
    e.request.mode === 'navigate' ||
    /\.(html|js|css|json)$/i.test(url.pathname);

  if (isDocumentOrCode) {
    // Stale-while-revalidate for app shell so updates apply cleanly while staying instant offline
    e.respondWith(
      caches.open(cacheName).then((cache) =>
        cache.match(e.request).then((cached) => {
          const networkFetch = fetch(e.request)
            .then((res) => {
              if (res && res.ok) cache.put(e.request, res.clone());
              return res;
            })
            .catch(() => cached);
          return cached || networkFetch;
        })
      )
    );
    return;
  }

  // Cache-first for images/assets, dynamically caching level backgrounds (kep*.jpg) on first load
  e.respondWith(
    caches.open(cacheName).then((cache) =>
      cache.match(e.request).then((cached) => {
        if (cached) return cached;
        return fetch(e.request).then((res) => {
          if (res && res.ok) cache.put(e.request, res.clone());
          return res;
        });
      })
    )
  );
});
