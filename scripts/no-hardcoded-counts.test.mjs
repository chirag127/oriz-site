// Fails when a page writes a literal number next to tools/apps/guides/categories.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs'; import { join, resolve } from 'node:path';
const RE = /(?<![\w{$.\/-])\d+\+?\s+(free\s+)?(tools|apps|guides|categories)\b/gi;
export const scan = (s) => [...s.matchAll(RE)].map((m) => m[0]);
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(astro|tsx|md|mdx)$/.test(f) ? [p] : []; });
test('scan detects literals', () => { assert.deepEqual(scan('We have 40 tools'), ['40 tools']); assert.deepEqual(scan('{n} tools'), []); });
test('no hardcoded counts in site/src', () => {
  const hits = walk(resolve(import.meta.dirname, '../site/src')).flatMap((f) => scan(readFileSync(f, 'utf8')).map((h) => `${f}: ${h}`));
  assert.deepEqual(hits, []);
});
