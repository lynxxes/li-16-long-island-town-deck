const CACHE_NAME = 'li16-town-deck-v18';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './favicon.png',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './app.js',
  './data/biomes.js',
  './data/townDna.js',
  './data/nassau.js',
  './data/suffolkWest.js',
  './data/suffolkEast.js',
  './data/landmarks.js',
  './data/businesses.js',
  './data/atlas.js',
  './data/themes.js',
  './audio/prng.js',
  './audio/clicks.js',
  './audio/instruments.js',
  './audio/composer.js',
  './audio/foley.js',
  './audio/engine.js',
  './audio/wav-export.js',
  './engine/audioEngine.js',
  './engine/spriteRenderer.js',
  './engine/bootScreen.js',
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

// Network-first for same-origin requests so updates appear immediately while preserving full offline support
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('', { status: 503 });
        })
      )
  );
});
