const CACHE = 'oriz-home-v4';
const PUBLIC_PAGES = new Set([
  '/', '/about/', '/contact/', '/privacy/', '/terms/', '/settings/', '/help/',
  '/data/', '/notes/', '/signup/', '/reviews/', '/legal/', '/legal/about/',
  '/legal/privacy/', '/legal/terms/', '/legal/contact/', '/legal/cookies/',
  '/legal/grievance/', '/legal/editorial/', '/legal/disclaimer/', '/legal/affiliate/',
  '/watch/', '/watch/judge-a-video-explainer/', '/find/', '/find/find-the-official-source/',
  '/shop/', '/shop/compare-before-you-buy/', '/civic/', '/travel/', '/travel/domestic-trip-checklist/',
  '/home/', '/home/monthly-home-safety-check/', '/tech/', '/tech/secure-your-accounts/',
  '/health/', '/work/', '/work/one-page-cv-checklist/', '/causes/', '/causes/check-a-charity-before-you-donate/',
  '/personal/', '/personal/back-up-your-phone-and-documents/',
]);
const PUBLIC_ASSETS = new Set([
  '/manifest.webmanifest', '/favicon.svg', '/pwa-192.png', '/pwa-512.png', '/pwa-512-maskable.png',
]);
const PRECACHE = [
  '/', '/about/', '/contact/', '/privacy/', '/terms/', '/legal/privacy/', '/legal/terms/',
  ...PUBLIC_ASSETS,
];

function cacheable(response) {
  return response.status === 200
    && response.type !== 'opaque'
    && !response.redirected
    && (!response.url || new URL(response.url).origin === location.origin)
    && !/\b(?:private|no-store)\b/i.test(response.headers.get('Cache-Control') || '')
    && !/(?:^|,)\s*(?:\*|cookie|authorization)\s*(?:,|$)/i.test(response.headers.get('Vary') || '');
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(PRECACHE.map(async (path) => {
      const request = new Request(new URL(path, location.origin), {
        credentials: 'omit', cache: 'reload', redirect: 'error',
      });
      const response = await fetch(request);
      if (!cacheable(response)) throw new TypeError(`Cannot precache ${path}`);
      await cache.put(request, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => /^oriz-home-v\d+$/.test(name) && name !== CACHE)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function networkFirst(request, event) {
  // These routes are static and anonymous. Never send ambient cookies or HTTP auth
  // when refreshing their shared offline copy; auth/API/tool routes bypass us.
  const publicRequest = new Request(request, { credentials: 'omit', cache: 'no-cache' });
  let response;
  try {
    response = await fetch(publicRequest);
  } catch (error) {
    const cache = await caches.open(CACHE);
    const offline = await cache.match(publicRequest);
    if (offline) return offline;
    throw error;
  }
  if (cacheable(response)) {
    const copy = response.clone();
    event.waitUntil(caches.open(CACHE).then((cache) => cache.put(publicRequest, copy)));
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.search
    || request.cache === 'no-store' || request.headers.has('Authorization')
    || request.headers.has('Cookie') || request.headers.has('Range')) return;

  const navigation = request.mode === 'navigate';
  const staticAsset = PUBLIC_ASSETS.has(url.pathname)
    || /^\/_astro\/[^/]+\.(?:css|js|woff2?|ttf|otf|png|jpe?g|gif|svg|webp|avif|ico)$/.test(url.pathname);
  if (navigation ? !PUBLIC_PAGES.has(url.pathname)
    : !staticAsset || request.credentials === 'include') return;

  event.respondWith(networkFirst(request, event));
});
