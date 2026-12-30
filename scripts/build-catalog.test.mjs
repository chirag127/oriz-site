import { test } from 'node:test'; import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync, rmSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os';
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

const modules = (...rows) => rows.map(([path, url]) => `[submodule "${path}"]\n path = ${path}\n url = https://github.com/chirag127/${url}.git\n`).join('');

test('declared local contributors must all be initialized, without requiring arbitrary directories', () => {
  const root = mkdtempSync(join(tmpdir(), 'cat-'));
  try {
    const subs = join(root, 'subs');
    const topology = join(root, '.gitmodules');
    mkdirSync(join(subs, 'a'), { recursive: true });
    mkdirSync(join(subs, 'unrelated'));
    writeFileSync(topology, modules(['subs/a', 'a'], ['subs/b', 'b']));
    writeFileSync(join(subs, 'a/oriz.json'), JSON.stringify(entry()));
    assert.throws(() => buildCatalog(subs, '2026-01-01', topology), /Missing declared contributor manifests:[\s\S]*subs[\\/]b[\\/]oriz\.json[\s\S]*Initialize/);
    mkdirSync(join(subs, 'b'));
    writeFileSync(join(subs, 'b/oriz.json'), JSON.stringify(entry({ path: '/b/' })));
    assert.deepEqual(buildCatalog(subs, '2026-01-01', topology).entries.map((e) => e.path), ['/a/', '/b/']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('declared container requires its topology and every nested contributor', () => {
  const root = mkdtempSync(join(tmpdir(), 'cat-'));
  try {
    const subs = join(root, 'subs');
    const topology = join(root, '.gitmodules');
    const container = join(subs, 'oriz-misc');
    mkdirSync(container, { recursive: true });
    writeFileSync(topology, modules(['subs/oriz-misc', 'oriz-misc']));
    assert.throws(() => buildCatalog(subs, '2026-01-01', topology), /oriz-misc[\\/]\.gitmodules: missing submodule declaration/);
    writeFileSync(join(container, '.gitmodules'), modules(['subs/oriz-kit', 'oriz-kit'], ['subs/oriz-status', 'oriz-status']));
    mkdirSync(join(container, 'subs/oriz-kit'), { recursive: true });
    writeFileSync(join(container, 'subs/oriz-kit/oriz.json'), JSON.stringify(entry({ path: '/docs/' })));
    assert.throws(() => buildCatalog(subs, '2026-01-01', topology), /oriz-status[\\/]oriz\.json/);
    mkdirSync(join(container, 'subs/oriz-status'));
    writeFileSync(join(container, 'subs/oriz-status/oriz.json'), JSON.stringify(entry({ path: '/status/' })));
    assert.deepEqual(buildCatalog(subs, '2026-01-01', topology).entries.map((e) => e.path), ['/docs/', '/status/']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('duplicate repository checkouts must agree rather than restore removed items', () => {
  const root = mkdtempSync(join(tmpdir(), 'cat-'));
  try {
    const subs = join(root, 'subs');
    const topology = join(root, '.gitmodules');
    const direct = join(subs, 'oriz-kit/oriz.json');
    const container = join(subs, 'oriz-misc');
    const nested = join(container, 'subs/oriz-kit/oriz.json');
    mkdirSync(join(subs, 'oriz-kit'), { recursive: true });
    mkdirSync(join(container, 'subs/oriz-kit'), { recursive: true });
    writeFileSync(topology, modules(['subs/oriz-kit', 'oriz-kit'], ['subs/oriz-misc', 'oriz-misc']));
    writeFileSync(join(container, '.gitmodules'), modules(['subs/oriz-kit', 'oriz-kit']));
    const docs = entry({ path: '/docs/', items: [{ name: 'api', path: '/docs/api/', status: 'live' }] });
    writeFileSync(direct, JSON.stringify(docs));
    writeFileSync(nested, JSON.stringify(docs));
    assert.deepEqual(buildCatalog(subs, '2026-01-01', topology).entries[0].items.map((i) => i.path), ['/docs/api/']);
    writeFileSync(nested, JSON.stringify({ ...docs, items: [...docs.items, { name: 'retired', path: '/docs/retired/', status: 'live' }] }));
    assert.throws(() => buildCatalog(subs, '2026-01-01', topology), /Conflicting manifests[\s\S]*oriz-kit[\\/]oriz\.json[\s\S]*oriz-misc[\\/]subs[\\/]oriz-kit[\\/]oriz\.json[\s\S]*reconcile/);
    writeFileSync(nested, JSON.stringify({ ...docs, items: [{ ...docs.items[0], status: 'hold' }] }));
    assert.throws(() => buildCatalog(subs, '2026-01-01', topology), /Conflicting manifests/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('declared paths reject absolute, drive, UNC and parent traversal without reading them', () => {
  const root = mkdtempSync(join(tmpdir(), 'cat-'));
  try {
    const subs = join(root, 'subs');
    const topology = join(root, '.gitmodules');
    for (const path of ['/outside', 'C:/outside', 'C:outside', 'subs/D:/outside', 'subs/D:outside', 'subs\\D:\\outside', '\\\\server\\share', '../outside', 'subs/../../outside', 'subs\\..\\outside']) {
      writeFileSync(topology, modules([path, 'outside']));
      assert.throws(() => buildCatalog(subs, '2026-01-01', topology), /unsafe submodule path/, path);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('declared contributor and container junctions cannot escape their checkout', () => {
  const root = mkdtempSync(join(tmpdir(), 'cat-'));
  const outside = mkdtempSync(join(tmpdir(), 'cat-outside-'));
  try {
    const subs = join(root, 'subs');
    const topology = join(root, '.gitmodules');
    mkdirSync(subs);
    writeFileSync(join(outside, 'oriz.json'), JSON.stringify(entry()));
    writeFileSync(join(outside, '.gitmodules'), modules(['subs/child', 'child']));
    for (const name of ['child', 'oriz-misc']) {
      const link = join(subs, name);
      symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : 'dir');
      writeFileSync(topology, modules([`subs/${name}`, name]));
      assert.throws(() => buildCatalog(subs, '2026-01-01', topology), /linked path.*not allowed/);
      rmSync(link, { recursive: true, force: true });
    }
    const container = join(subs, 'oriz-misc');
    mkdirSync(container);
    symlinkSync(root, join(container, 'cycle'), process.platform === 'win32' ? 'junction' : 'dir');
    writeFileSync(join(container, '.gitmodules'), modules(['cycle/oriz-misc', 'oriz-misc']));
    writeFileSync(topology, modules(['subs/oriz-misc', 'oriz-misc']));
    assert.throws(() => buildCatalog(subs, '2026-01-01', topology), /linked path.*not allowed/);
  } finally { rmSync(root, { recursive: true, force: true }); rmSync(outside, { recursive: true, force: true }); }
});

test('duplicate canonical container declarations are rejected', () => {
  const root = mkdtempSync(join(tmpdir(), 'cat-'));
  try {
    const subs = join(root, 'subs');
    const topology = join(root, '.gitmodules');
    const container = join(subs, 'oriz-misc');
    mkdirSync(join(container, 'subs/child'), { recursive: true });
    writeFileSync(join(container, '.gitmodules'), modules(['subs/child', 'child']));
    writeFileSync(join(container, 'subs/child/oriz.json'), JSON.stringify(entry()));
    writeFileSync(topology, modules(['subs/oriz-misc', 'oriz-misc'], ['subs/./oriz-misc', 'oriz-misc']));
    assert.throws(() => buildCatalog(subs, '2026-01-01', topology), /repeated container checkout/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('distinct repositories can contribute to one category', () => {
  const root = mkdtempSync(join(tmpdir(), 'cat-'));
  try {
    const subs = join(root, 'subs');
    const topology = join(root, '.gitmodules');
    mkdirSync(join(subs, 'apps'), { recursive: true });
    mkdirSync(join(subs, 'legacy'));
    writeFileSync(topology, modules(['subs/apps', 'apps'], ['subs/legacy', 'legacy']));
    writeFileSync(join(subs, 'apps/oriz.json'), JSON.stringify(entry({ items: [{ name: 'app', path: '/a/app/', status: 'live' }] })));
    writeFileSync(join(subs, 'legacy/oriz.json'), JSON.stringify(entry({ description: 'legacy', items: [] })));
    assert.equal(buildCatalog(subs, '2026-01-01', topology).entries[0].items[0].path, '/a/app/');
  } finally { rmSync(root, { recursive: true, force: true }); }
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
