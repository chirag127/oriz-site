import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyHostWorker } from './legacy-app-hosts.mjs';
import { SITES } from './sites.mjs';

const expected = {
  'convert.oriz.in': 'apps/convert',
  'color.oriz.in': 'apps/color',
  'diagram.oriz.in': 'apps/diagram',
  'qr.oriz.in': 'apps/qr',
  'img.oriz.in': 'apps/images',
  'invoice.oriz.in': 'apps/invoice',
  'resume.oriz.in': 'apps/resume',
  'hash.oriz.in': 'apps/hash',
  'md.oriz.in': 'apps/markdown',
  'dev.oriz.in': 'apps/dev',
  'json.oriz.in': 'apps/json',
  'play.oriz.in': 'apps/games',
  'quiz.oriz.in': 'apps/flashcards',
};
const site = SITES.find((entry) => entry.name === 'oriz-legacy-app-hosts');
const worker = legacyHostWorker(site.hostRedirects);

test('the legacy host allowlist contains only the approved mappings', () => {
  assert.deepEqual(site.hostRedirects, expected);
  assert.equal(site.noBuild, true);
  assert.ok(SITES.length < 70);
});

for (const [host, prefix] of Object.entries(expected)) {
  test(`${host} redirects its root and preserves deep pathname and query`, () => {
    for (const suffix of ['/', '/?from=legacy', '/folder/a%20b.json?x=1&x=2&encoded=%2F&space=+']) {
      const response = worker.fetch(new Request(`https://${host}${suffix}`));
      assert.equal(response.status, 301);
      assert.equal(response.headers.get('location'), `https://oriz.in/${prefix}${suffix}`);
    }
  });
}

test('unknown, suffix-matched and nonstandard-port hosts cannot redirect', () => {
  for (const host of ['oriz.in', 'unknown.oriz.in', 'convert.oriz.in.evil.invalid', 'other.convert.oriz.in', 'convert.oriz.in:8443', 'toString', '__proto__']) {
    const response = worker.fetch(new Request(`https://${host}/`, { headers: { host: 'convert.oriz.in', 'x-forwarded-host': 'convert.oriz.in' } }));
    assert.equal(response.status, 404);
    assert.equal(response.headers.has('location'), false);
  }
});

test('paths and redirect-like query parameters cannot change the fixed destination origin', () => {
  for (const suffix of ['//evil.invalid/a?next=https://evil.invalid', '/%2F%2Fevil.invalid/?url=//evil.invalid', '/a/../b?redirect_uri=https%3A%2F%2Fevil.invalid']) {
    const request = new Request(`http://convert.oriz.in${suffix}`);
    const incoming = new URL(request.url);
    const response = worker.fetch(request);
    const location = new URL(response.headers.get('location'));
    assert.equal(response.status, 301);
    assert.equal(location.origin, 'https://oriz.in');
    assert.equal(location.pathname, `/apps/convert${incoming.pathname}`);
    assert.equal(location.search, incoming.search);
  }
});
