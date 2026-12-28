import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const origin = 'https://oriz.test';
const urlOf = (input) => new URL(typeof input === 'string' ? input : input.url, origin).href;

// Execute the shipped worker with isolated CacheStorage and network doubles.
// Native Request/Response preserve cloning/body semantics; no server or browser is used.
function worker() {
  const stores = new Map();
  const listeners = new Map();
  const calls = [];
  const deleted = [];
  let network = () => new Response('initial public content');
  let claims = 0;
  let skips = 0;
  const fetch = async (input, options) => {
    const request = new Request(typeof input === 'string' ? urlOf(input) : input, options);
    calls.push(request);
    return network(request);
  };
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      return {
        async match(request) { return entries.get(urlOf(request))?.clone(); },
        async put(request, response) { entries.set(urlOf(request), response.clone()); },
        async delete(request) { return entries.delete(urlOf(request)); },
        async addAll(requests) {
          for (const request of requests) {
            const response = await fetch(request);
            if (!response.ok) throw new TypeError('Precache request failed');
            entries.set(urlOf(request), response.clone());
          }
        },
      };
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { deleted.push(name); return stores.delete(name); },
    async match(request) {
      for (const entries of stores.values()) {
        const response = entries.get(urlOf(request));
        if (response) return response.clone();
      }
    },
  };
  runInNewContext(source, {
    self: {
      addEventListener(type, listener) { listeners.set(type, listener); },
      skipWaiting() { skips++; return Promise.resolve(); },
      clients: { claim() { claims++; return Promise.resolve(); } },
      location: { origin },
    },
    location: { origin },
    caches, fetch, URL, Request, Response, Headers,
  }, { filename: 'sw.js' });
  async function dispatch(type, request) {
    const pending = [];
    let response;
    listeners.get(type)({
      request,
      waitUntil(promise) { pending.push(promise); },
      respondWith(promise) { response = promise; },
    });
    let result;
    try {
      result = await response;
    } finally {
      // waitUntil can be added while the response promise is resolving.
      await Promise.all(pending);
    }
    return result;
  }
  return {
    stores, calls, deleted,
    get claims() { return claims; },
    get skips() { return skips; },
    setNetwork(handler) { network = handler; },
    offline() { network = () => { throw new TypeError('Network offline'); }; },
    install: () => dispatch('install'),
    activate: () => dispatch('activate'),
    fetch: (request) => dispatch('fetch', request),
    seed: async (name, path, body) => (await caches.open(name)).put(urlOf(path), new Response(body)),
    cached: async (name, path) => (await caches.open(name)).match(urlOf(path)),
  };
}

function request(path, { navigate = false, ...options } = {}) {
  const req = new Request(new URL(path, origin), options);
  // Navigation requests are browser-created; Node disallows constructing their mode.
  if (navigate) Object.defineProperty(req, 'mode', { value: 'navigate' });
  return req;
}

async function installed() {
  const sw = worker();
  await sw.install();
  const [cache] = sw.stores.keys();
  sw.calls.length = 0;
  return { sw, cache };
}

test('online navigation replaces an old cached homepage with the newest public page', async () => {
  const { sw, cache } = await installed();
  await sw.seed(cache, '/', 'old homepage');
  await sw.seed('oriz-home-v2', '/', 'older homepage');
  sw.setNetwork(() => new Response('new teal homepage'));
  const response = await sw.fetch(request('/', { navigate: true, credentials: 'include' }));
  assert.equal(await response.text(), 'new teal homepage');
  assert.equal(await (await sw.cached(cache, '/')).text(), 'new teal homepage');
  assert.equal(sw.calls.length, 1);
  assert.equal(sw.calls[0].credentials, 'omit', 'cookies cannot personalize a cached public response');
  assert.equal(sw.calls[0].cache, 'no-cache', 'HTTP cache must also revalidate');
});

test('offline navigation uses only this version and the exact requested public page', async () => {
  const sw = worker();
  await sw.seed('oriz-tools-v5', '/about/', 'unrelated tool cache');
  await sw.install();
  const cache = [...sw.stores.keys()].find((name) => name !== 'oriz-tools-v5');
  await sw.seed(cache, '/about/', 'current offline about');
  sw.offline();
  assert.equal(await (await sw.fetch(request('/about/', { navigate: true }))).text(), 'current offline about');
  await assert.rejects(sw.fetch(request('/help/', { navigate: true })), /Network offline/);
});

test('install uses a new application cache and precaches anonymous public pages and icons', async () => {
  const sw = worker();
  await sw.install();
  const [cache] = sw.stores.keys();
  assert.notEqual(cache, 'oriz-home-v3');
  assert.equal(sw.skips, 1);
  for (const path of ['/', '/about/', '/contact/', '/privacy/', '/terms/', '/legal/privacy/', '/legal/terms/', '/manifest.webmanifest', '/favicon.svg', '/pwa-192.png', '/pwa-512.png', '/pwa-512-maskable.png']) {
    assert.ok(await sw.cached(cache, path), `${path} is available offline after install`);
  }
  assert.ok(sw.calls.length > 0);
  for (const call of sw.calls) {
    assert.equal(new URL(call.url).origin, origin);
    assert.equal(call.credentials, 'omit');
    assert.equal(call.cache, 'reload');
  }
});

test('activation deletes only obsolete root-home versions and keeps other tools intact', async () => {
  const { sw, cache } = await installed();
  for (const name of ['oriz-home-v1', 'oriz-home-v3', 'oriz-tools-v3', 'oriz-notes-v1', 'oriz-home-preview-v2', 'other-app']) {
    await sw.seed(name, '/', name);
  }
  await sw.activate();
  assert.deepEqual(sw.deleted.sort(), ['oriz-home-v1', 'oriz-home-v3']);
  assert.deepEqual([...sw.stores.keys()].sort(), [cache, 'oriz-tools-v3', 'oriz-notes-v1', 'oriz-home-preview-v2', 'other-app'].sort());
  assert.equal(sw.claims, 1);
});

test('current manifest, icons and Astro resources refresh online and work offline', async () => {
  const { sw, cache } = await installed();
  for (const path of ['/manifest.webmanifest', '/favicon.svg', '/pwa-512.png', '/_astro/page.new.css', '/_astro/page.new.js']) {
    await sw.seed(cache, path, 'old static resource');
    sw.setNetwork(() => new Response(`current ${path}`));
    assert.equal(await (await sw.fetch(request(path))).text(), `current ${path}`);
    assert.equal(await (await sw.cached(cache, path)).text(), `current ${path}`);
    sw.offline();
    assert.equal(await (await sw.fetch(request(path))).text(), `current ${path}`);
  }
});

for (const [label, path, options] of [
  ['cross-origin navigation', 'https://elsewhere.test/', { navigate: true }],
  ['cross-origin asset', 'https://elsewhere.test/logo.svg', {}],
  ['authorization header', '/', { navigate: true, headers: { Authorization: 'Bearer test-only' } }],
  ['cookie header', '/', { navigate: true, headers: { Cookie: 'session=test-only' } }],
  ['credentialed subresource', '/manifest.webmanifest', { credentials: 'include' }],
  ['API response', '/api/profile', {}],
  ['authentication page', '/auth/', { navigate: true }],
  ['unowned tool page', '/tools/editor/', { navigate: true }],
  ['query-bearing navigation', '/?token=test-only', { navigate: true }],
  ['POST request', '/', { method: 'POST' }],
  ['no-store request', '/', { navigate: true, cache: 'no-store' }],
  ['range request', '/_astro/page.js', { headers: { Range: 'bytes=0-10' } }],
]) {
  test(`${label} bypasses the worker even when an old cache contains the URL`, async () => {
    const { sw, cache } = await installed();
    await sw.seed(cache, path, 'must not be served');
    const result = await sw.fetch(request(path, options));
    assert.equal(result, undefined, 'browser handles the original request without CacheStorage');
    assert.equal(sw.calls.length, 0);
    assert.equal(await (await sw.cached(cache, path)).text(), 'must not be served');
  });
}

for (const [label, init] of [
  ['private', { headers: { 'Cache-Control': 'private, max-age=60' } }],
  ['no-store', { headers: { 'Cache-Control': 'no-store' } }],
  ['vary-star', { headers: { Vary: '*' } }],
  ['unauthorized', { status: 401 }],
  ['not found', { status: 404 }],
  ['server error', { status: 503 }],
]) {
  test(`${label} network responses never replace the offline public page`, async () => {
    const { sw, cache } = await installed();
    await sw.seed(cache, '/', 'safe offline page');
    sw.setNetwork(() => new Response('network result', init));
    const response = await sw.fetch(request('/', { navigate: true }));
    assert.equal(await response.text(), 'network result');
    assert.equal(response.status, init.status ?? 200);
    assert.equal(await (await sw.cached(cache, '/')).text(), 'safe offline page');
  });
}

test('redirected or cross-origin responses are never stored', async () => {
  const { sw, cache } = await installed();
  for (const attributes of [{ redirected: true }, { url: 'https://elsewhere.test/page' }, { type: 'opaque' }]) {
    sw.setNetwork(() => {
      const response = new Response('uncacheable');
      for (const [key, value] of Object.entries(attributes)) Object.defineProperty(response, key, { value });
      return response;
    });
    const response = await sw.fetch(request('/help/', { navigate: true }));
    assert.equal(await response.text(), 'uncacheable');
    assert.equal(await sw.cached(cache, '/help/'), undefined);
  }
});

test('PWA launch colors use the canonical light background and ink-blue primary', () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.background_color, '#f7f5f0');
  assert.equal(manifest.theme_color, '#174f78');
});
