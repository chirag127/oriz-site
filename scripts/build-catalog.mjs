// Reads every subs/*/oriz.json and writes site/src/data/catalog.json.
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const KEYS = ['name', 'path', 'category', 'description', 'items', 'status', 'icon'];
const STATUS = new Set(['live', 'planned', 'hold']);
export function validate(e, f) {
  for (const k of KEYS) if (!(k in e)) throw new Error(`${f}: missing ${k}`);
  if (!STATUS.has(e.status)) throw new Error(`${f}: bad status ${e.status}`);
  if (!Array.isArray(e.items)) throw new Error(`${f}: items must be an array`);
  for (const i of e.items) if (!i.name || !i.path || !STATUS.has(i.status)) throw new Error(`${f}: bad item ${JSON.stringify(i)}`);
  return e;
}
export function buildCatalog(subsDir, asOf = new Date().toISOString().slice(0, 10)) {
  const entries = readdirSync(subsDir).sort().map((d) => join(subsDir, d, 'oriz.json')).filter(existsSync)
    .map((f) => validate(JSON.parse(readFileSync(f, 'utf8')), f));
  const live = (e) => e.items.filter((i) => i.status === 'live').length;
  return { asOf, categories: entries.length, items: entries.reduce((n, e) => n + live(e), 0), entries: entries.map((e) => ({ ...e, liveCount: live(e) })) };
}
if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('build-catalog.mjs')) {
  const root = resolve(import.meta.dirname, '..');
  const out = join(root, 'site/src/data');
  mkdirSync(out, { recursive: true });
  const c = buildCatalog(join(root, 'subs'));
  writeFileSync(join(out, 'catalog.json'), JSON.stringify(c, null, 2) + '\n');
  console.log(`catalog: ${c.categories} categories, ${c.items} live items`);
}
