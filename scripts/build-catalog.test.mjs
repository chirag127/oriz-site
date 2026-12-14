import { test } from 'node:test'; import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os';
import { buildCatalog } from './build-catalog.mjs';
test('builds counts from oriz.json files', () => {
  const d = mkdtempSync(join(tmpdir(), 'cat-'));
  try {
    mkdirSync(join(d, 'a')); mkdirSync(join(d, 'b'));
    writeFileSync(join(d, 'a/oriz.json'), JSON.stringify({ name: 'A', path: '/a/', category: 'a', description: 'x', status: 'live', icon: 'i', items: [{ name: 'p', path: '/a/p/', status: 'live' }, { name: 'q', path: '/a/q/', status: 'planned' }] }));
    const c = buildCatalog(d, '2026-01-01');
    assert.equal(c.categories, 1); assert.equal(c.items, 1); assert.equal(c.asOf, '2026-01-01');
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('rejects a missing field', () => {
  const d = mkdtempSync(join(tmpdir(), 'cat-'));
  try { mkdirSync(join(d, 'a')); writeFileSync(join(d, 'a/oriz.json'), '{"name":"A"}'); assert.throws(() => buildCatalog(d), /missing path/); }
  finally { rmSync(d, { recursive: true, force: true }); }
});
