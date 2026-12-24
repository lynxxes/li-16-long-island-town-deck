const CACHE_NAME = 'li16-town-deck-v4';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icon.svg',
  './app.js',
  './data/biomes.js',
  './data/nassau.js',
  './data/suffolkWest.js',
  './data/suffolkEast.js',
  './data/landmarks.js',
  './data/atlas.js',
  './data/themes.js',
  './audio/prng.js',
  './audio/clicks.js',
  './audio/instruments.js',
  './audio/composer.js',
  './audio/foley.js',
  './audio/engine.js',
  './audio/wav-export.js',
  './engine/spriteRenderer.js',
  './visuals/visualizer.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (!response || response.status !== 200 || response.type !== 'basic') {
          return response;
        }
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
