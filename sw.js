const CACHE_NAME = 'lexispark-v17';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './assets/ai/apple.jpg',
  './assets/ai/author.jpg',
  './assets/ai/break_the_ice.jpg',
  './assets/ai/dog.jpg',
  './assets/ai/get.jpg',
  './assets/ai/gratitude.jpg',
  './assets/ai/incomprehensible.jpg',
  './assets/ai/look_up.jpg',
  './assets/ai/piece_of_cake.jpg',
  './assets/ai/prompt.jpg',
  './assets/ai/prototype.jpg',
  './assets/ai/resilient.jpg',
  './assets/ai/zone_bubbles.jpg',
  './js/sfx.js',
  './js/db.js',
  './js/morphology.js',
  './js/merriam.js?v=17',
  './js/ai-chat.js?v=17',
  './js/app.js?v=17',
  './games/arcade.html',
  './data/affixes.json?v=11',
  './data/phrases.json?v=11',
  './data/lexicon-50k.json?v=11'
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
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (url.pathname.endsWith('lexicon-50k.json')) {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request))
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
