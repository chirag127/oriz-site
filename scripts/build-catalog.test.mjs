import { test } from 'node:test'; import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os';
import { assemble, buildCatalog, buildRemote, checkCatalog, probe, repoNames } from './build-catalog.mjs';

const entry = (over = {}) => ({ name: 'A', path: '/a/', category: 'a', description: 'x', status: 'live', icon: 'i', items: [], ...over });

test('builds counts from oriz.json files', () => {
  const d = mkdtempSync(join(tmpdir(), 'cat-'));
  try {
    mkdirSync(join(d, 'a')); mkdirSync(join(d, 'b'));
    writeFileSync(join(d, 'a/oriz.json'), JSON.stringify(entry({ items: [{ name: 'p', path: '/a/p/', status: 'live' }, { name: 'q', path: '/a/q/', status: 'planned' }] })));
    const c = buildCatalog(d, '2026-01-01');
    assert.equal(c.categories, 1); assert.equal(c.items, 1); assert.equal(c.asOf, '2026-01-01');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('rejects a missing field', () => {
  const d = mkdtempSync(join(tmpdir(), 'cat-'));
  try { mkdirSync(join(d, 'a')); writeFileSync(join(d, 'a/oriz.json'), '{"name":"A"}'); assert.throws(() => buildCatalog(d), /missing path/); }
  finally { rmSync(d, { recursive: true, force: true }); }
});

test('merges entries with the same path and drops .gitkeep', () => {
  const c = assemble([
    entry({ items: [{ name: '.gitkeep', path: '/a/.gitkeep/', status: 'planned' }, { name: 'p', path: '/a/p/', status: 'live' }] }),
    entry({ items: [{ name: 'p', path: '/a/p/', status: 'live' }, { name: 'r', path: '/a/r/', status: 'live' }] }),
  ], '2026-01-01');
  assert.equal(c.categories, 1);
  assert.deepEqual(c.entries[0].items.map((i) => i.name), ['p', 'r']);
  assert.equal(c.items, 2);
});

test('checkCatalog rejects a stale liveCount', () => {
  const c = assemble([entry({ items: [{ name: 'p', path: '/a/p/', status: 'live' }] })], '2026-01-01');
  c.entries[0].liveCount = 5;
  assert.throws(() => checkCatalog(c), /liveCount/);
});

test('repoNames reads github urls from .gitmodules', () => {
  assert.deepEqual(repoNames('[submodule "x"]\n\tpath = subs/b\n\turl = https://github.com/chirag127/oriz-b.git\n[submodule "y"]\n\turl = https://github.com/chirag127/oriz-a.git\n'), ['oriz-a', 'oriz-b']);
});

test('local build reads the children of a container repo (oriz-misc)', () => {
  const d = mkdtempSync(join(tmpdir(), 'cat-'));
  try {
    mkdirSync(join(d, 'oriz-misc/subs/oriz-kit'), { recursive: true }); mkdirSync(join(d, 'oriz-misc/subs/oriz-status'), { recursive: true });
    writeFileSync(join(d, 'oriz-misc/subs/oriz-kit/oriz.json'), JSON.stringify(entry({ path: '/docs/' })));
    writeFileSync(join(d, 'oriz-misc/subs/oriz-status/oriz.json'), JSON.stringify(entry({ path: '/status/' })));
    const c = buildCatalog(d, '2026-01-01');
    assert.deepEqual(c.entries.map((e) => e.path), ['/docs/', '/status/']);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('remote build reads a container repo .gitmodules instead of its oriz.json', async () => {
  const asked = [];
  const get = async (url) => {
    asked.push(url);
    if (url.endsWith('/oriz-misc/main/.gitmodules')) return { ok: true, status: 200, text: async () => '[submodule "subs/oriz-kit"]\n\turl = https://github.com/chirag127/oriz-kit.git\n' };
    if (url.endsWith('/oriz-kit/main/oriz.json')) return { ok: true, status: 200, text: async () => JSON.stringify(entry({ path: '/docs/' })) };
    return { ok: false, status: 404, text: async () => '' };
  };
  const c = await buildRemote(['oriz-kit', 'oriz-misc'], '2026-01-01', get);
  assert.deepEqual(c.entries.map((e) => e.path), ['/docs/']);
  assert.ok(!asked.some((u) => u.endsWith('/oriz-misc/main/oriz.json')));
  assert.equal(asked.filter((u) => u.endsWith('/oriz-kit/main/oriz.json')).length, 1);
});

test('probe marks unreachable items and keeps only xml sitemaps', async () => {
  const pages = new Set(['/a/', '/a/p/']);
  const get = async (url) => {
    const p = new URL(url).pathname;
    const xml = p === '/a/sitemap.xml';
    return { status: pages.has(p) || xml ? 200 : 404, headers: { get: () => (xml ? 'application/xml' : 'text/html') }, body: null };
  };
  const base = assemble([entry({ items: [{ name: 'p', path: '/a/p/', status: 'live' }, { name: 'q', path: '/a/q/', status: 'live' }] })], '2026-01-01');
  const c = await probe(base, { origin: 'https://example.test', hubs: [], get });
  assert.equal(c.entries[0].liveCount, 1);
  assert.equal(c.entries[0].items.find((i) => i.name === 'q').reachable, false);
  assert.deepEqual(c.sitemaps, ['/a/sitemap.xml']);
});
