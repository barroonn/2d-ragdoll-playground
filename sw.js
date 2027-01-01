/* 2D Ragdoll Playground service worker — offline-first cache for the app shell.
   Navigations: network first (fresh HTML when online), fall back to cached index.html.
   Same-origin assets: cache first, then network (and remember what we fetched). */
const VERSION = 'rdp-v1.0.0';
const CORE = `${VERSION}-core`;
const RUNTIME = `${VERSION}-runtime`;

const CORE_FILES = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-maskable-512.png',
  'assets/fonts/lilita-one.woff2',
  'assets/fonts/nunito.woff2',
  'src/main.js',
  'src/pages.js',
  'src/engine.js',
  'src/physics.js',
  'src/hazards.js',
  'src/arenas.js',
  'src/render.js',
  'src/render-fx.js',
  'src/draw-actors.js',
  'src/audio.js',
  'src/state.js',
  'src/catalog.js',
  'src/emoji-list.js',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CORE);
    await Promise.all(CORE_FILES.map(async url => {
      try {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (res && (res.ok || res.type === 'opaque')) await cache.put(url, res);
      } catch (e) { /* best effort — runtime cache will fill gaps */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // App navigations → network first, cached shell as fallback.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(CORE);
        cache.put('index.html', fresh.clone()).catch(() => {});
        return fresh;
      } catch (e) {
        return (await caches.match('index.html')) || (await caches.match('./')) || new Response('Offline', { status: 503 });
      }
    })());
    return;
  }

  // Everything else same-origin → cache first, then network + runtime cache.
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: false });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok && (res.type === 'basic' || res.type === 'default')) {
        const cache = await caches.open(RUNTIME);
        cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    } catch (e) {
      const fallback = await caches.match(req, { ignoreSearch: true });
      if (fallback) return fallback;
      return new Response('Offline', { status: 503 });
    }
  })());
});
