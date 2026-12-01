/* Service worker: caches the 3D models, the model-viewer library and fonts
   so repeat visits load from the device instead of the network.
   Bump VERSION whenever you replace a model.glb on GitHub to force a refresh. */
const VERSION = 'v1';
const ASSET_CACHE = 'assets-' + VERSION;
const PAGE_CACHE = 'page-' + VERSION;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== ASSET_CACHE && k !== PAGE_CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

function isHeavyAsset(url) {
  return url.pathname.endsWith('.glb') ||
         /\.(jpe?g|png|webp|avif)$/i.test(url.pathname) ||     // product photos
         url.hostname === 'ajax.googleapis.com' ||          // model-viewer library
         url.hostname === 'fonts.googleapis.com' ||
         url.hostname === 'fonts.gstatic.com' ||
         url.hostname === 'cdn.jsdelivr.net';                // QR code library
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;   // let ranged / non-GET requests through
  const url = new URL(req.url);

  // Cache-first: models, library, fonts (they rarely change)
  if (isHeavyAsset(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(ASSET_CACHE);
      const hit = await cache.match(req, { ignoreVary: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
      return res;
    })());
    return;
  }

  // Stale-while-revalidate: the page itself (shows instantly, updates in background)
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(PAGE_CACHE);
      const hit = await cache.match(req);
      const network = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || network;
    })());
  }
});
