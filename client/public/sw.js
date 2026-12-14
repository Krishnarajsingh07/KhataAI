/* KhataAI service worker — static shell only.
 *
 * Privacy & security (deliberate design):
 *   • API responses are NEVER cached, so financial records, customer data,
 *     bills, balances and authentication results never end up in Cache Storage.
 *   • Requests carrying an Authorization header are never intercepted.
 *   • Non-GET requests (all writes) are never intercepted.
 *   • Cross-origin requests are never cached.
 *   • Only same-origin, immutable build assets (under /assets/) and a small
 *     allow-list of static files are cached.
 *   • Navigations are network-first with a dedicated offline fallback page.
 */
const CACHE = 'khataai-static-v1';
const OFFLINE_URL = '/offline.html';
const PRECACHE = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-maskable.svg',
  '/favicon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Only immutable, same-origin static assets are eligible for caching.
const isCacheableAsset = (url) =>
  url.origin === self.location.origin &&
  (/^\/assets\//.test(url.pathname) ||
    url.pathname === OFFLINE_URL ||
    /^\/(icon|icon-maskable|favicon)\.svg$/.test(url.pathname) ||
    url.pathname === '/manifest.webmanifest');

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Never touch writes or credential-bearing requests.
  if (request.method !== 'GET') return;
  if (request.headers.has('authorization')) return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // NEVER cache the API — this is where financial/customer/auth data lives.
  if (url.pathname.startsWith('/api/')) return;

  // Never cache cross-origin resources.
  if (url.origin !== self.location.origin) return;

  // SPA navigations: network-first, offline page when there is no connection.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const offline = await caches.match(OFFLINE_URL, { ignoreSearch: true });
        return (
          offline ||
          new Response('You are offline.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        );
      })
    );
    return;
  }

  // Static build assets: cache-first (content-hashed, safe to store).
  if (isCacheableAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
  }

  // Everything else is network-only and never stored.
});
