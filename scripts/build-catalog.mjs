// Builds site/src/data/catalog.json from the oriz.json of every child repo.
//   node scripts/build-catalog.mjs                 local: reads subs/*/oriz.json
//   node scripts/build-catalog.mjs --remote        CI: reads oriz.json from each child repo on GitHub
//   node scripts/build-catalog.mjs --probe         also checks every live URL and sitemap on oriz.in
//   node scripts/build-catalog.mjs --check         only validates the committed catalog.json
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KEYS = ['name', 'path', 'category', 'description', 'items', 'status', 'icon'];
const STATUS = new Set(['live', 'planned', 'hold']);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PLACEHOLDER = new Set(['.gitkeep']);

export function validate(e, f) {
  for (const k of KEYS) if (!(k in e)) throw new Error(`${f}: missing ${k}`);
  if (!STATUS.has(e.status)) throw new Error(`${f}: bad status ${e.status}`);
  if (!Array.isArray(e.items)) throw new Error(`${f}: items must be an array`);
  for (const i of e.items) if (!i.name || !i.path || !STATUS.has(i.status)) throw new Error(`${f}: bad item ${JSON.stringify(i)}`);
  return e;
}

/** An item counts as live unless its status is not live or a probe found its URL unreachable. */
export const isLive = (i) => i.status === 'live' && i.reachable !== false;
const liveCount = (e) => e.items.filter(isLive).length;

/** Merges entries that share a path, drops placeholder items, and recomputes the counts. */
export function assemble(raw, asOf = new Date().toISOString().slice(0, 10), extra = {}) {
  const byPath = new Map();
  for (const e of raw) {
    const items = e.items.filter((i) => !PLACEHOLDER.has(i.name)).map((i) => ({ name: i.name, path: i.path, status: i.status, reachable: i.reachable ?? null }));
    const seen = byPath.get(e.path);
    if (!seen) {
      byPath.set(e.path, { name: e.name, path: e.path, category: e.category, description: e.description, status: e.status, icon: e.icon, reachable: e.reachable ?? null, items });
    } else {
      for (const i of items) if (!seen.items.some((x) => x.path === i.path)) seen.items.push(i);
    }
  }
  const entries = [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path)).map((e) => ({ ...e, liveCount: liveCount(e) }));
  return { asOf, categories: entries.length, items: entries.reduce((n, e) => n + e.liveCount, 0), hubs: [], sitemaps: [], ...extra, entries };
}

/** Container repos hold supporting repos in subs/ and have no oriz.json of their own (PRD 3.1). */
export const CONTAINERS = new Set(['oriz-misc']);

export function buildCatalog(subsDir, asOf) {
  const files = readdirSync(subsDir).sort().flatMap((d) => {
    if (!CONTAINERS.has(d)) return [join(subsDir, d, 'oriz.json')];
    const inner = join(subsDir, d, 'subs');
    return existsSync(inner) ? readdirSync(inner).sort().map((x) => join(inner, x, 'oriz.json')) : [];
  });
  const raw = files.filter(existsSync).map((f) => validate(JSON.parse(readFileSync(f, 'utf8')), f));
  return assemble(raw, asOf);
}

export function repoNames(gitmodules) {
  return [...gitmodules.matchAll(/url\s*=\s*https:\/\/github\.com\/chirag127\/([\w.-]+?)(?:\.git)?\s*$/gm)].map((m) => m[1]).sort();
}

export async function buildRemote(names, asOf, get = fetch) {
  const all = new Set();
  for (const n of names) {
    if (!CONTAINERS.has(n)) { all.add(n); continue; }
    const url = `https://raw.githubusercontent.com/chirag127/${n}/main/.gitmodules`;
    const res = await get(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    for (const c of repoNames(await res.text())) all.add(c);
  }
  const raw = [];
  for (const n of [...all].sort()) {
    const url = `https://raw.githubusercontent.com/chirag127/${n}/main/oriz.json`;
    const res = await get(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    raw.push(validate(JSON.parse(await res.text()), url));
  }
  return assemble(raw, asOf);
}

export function hubSlugs(feedFile) {
  const rows = JSON.parse(readFileSync(feedFile, 'utf8'));
  if (!Array.isArray(rows)) throw new Error(`${feedFile}: must be an array`);
  return [...new Set(rows.map((r) => r.hub))].sort();
}

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}

/** Checks live category and item URLs and the sitemaps that exist, then recomputes counts. Throws on a network error. */
export async function probe(catalog, { origin, hubs, get = fetch }) {
  const hit = async (path, wantXml) => {
    const res = await get(origin + path, { redirect: 'follow' });
    const ok = res.status === 200 && (!wantXml || /xml/i.test(res.headers.get('content-type') ?? ''));
    await res.body?.cancel?.();
    return ok;
  };
  const entries = await pool(catalog.entries, 8, async (e) => {
    const reachable = await hit(e.path, false);
    const items = await pool(e.items, 4, async (i) => (i.status === 'live' ? { ...i, reachable: await hit(i.path, false) } : i));
    const next = { ...e, reachable, items };
    return { ...next, liveCount: liveCount(next) };
  });
  const bases = [...entries.flatMap((e) => [e.path, ...e.items.filter((i) => i.status === 'live').map((i) => i.path)]), ...hubs.map((h) => `/blog/${h}/`)];
  const candidates = [...new Set(bases.flatMap((b) => [`${b}sitemap.xml`, `${b}sitemap-index.xml`]))].sort();
  const found = await pool(candidates, 8, async (p) => ((await hit(p, true)) ? p : null));
  return { ...catalog, hubs, entries, items: entries.reduce((n, e) => n + e.liveCount, 0), sitemaps: found.filter(Boolean) };
}

export function checkCatalog(c) {
  if (!DATE.test(c.asOf ?? '')) throw new Error('catalog.json: asOf must be YYYY-MM-DD');
  if (!Array.isArray(c.entries) || c.entries.length === 0) throw new Error('catalog.json: no entries');
  for (const e of c.entries) {
    validate(e, `catalog.json ${e.path}`);
    if (e.liveCount !== liveCount(e)) throw new Error(`catalog.json ${e.path}: liveCount does not match items`);
  }
  if (c.categories !== c.entries.length) throw new Error('catalog.json: categories does not match entries');
  return c;
}

async function main() {
  const root = resolve(import.meta.dirname, '..');
  const file = join(root, 'site/src/data/catalog.json');
  const args = new Set(process.argv.slice(2));
  if (args.has('--check')) {
    const c = checkCatalog(JSON.parse(readFileSync(file, 'utf8')));
    console.log(`catalog ok: ${c.categories} categories, ${c.items} live items, as of ${c.asOf}`);
    return;
  }
  let c = args.has('--remote')
    ? await buildRemote(repoNames(readFileSync(join(root, '.gitmodules'), 'utf8')))
    : buildCatalog(join(root, 'subs'));
  if (args.has('--probe')) {
    const guides = process.env.ORIZ_GUIDES_DIR?.trim() || join(root, 'subs/oriz-read/subs/oriz-read-guides/site');
    c = await probe(c, { origin: process.env.ORIZ_ORIGIN?.trim() || 'https://oriz.in', hubs: hubSlugs(join(guides, 'data', 'blog-feed.json')) });
  }
  checkCatalog(c);
  mkdirSync(join(root, 'site/src/data'), { recursive: true });
  writeFileSync(file, JSON.stringify(c, null, 2) + '\n');
  console.log(`catalog: ${c.categories} categories, ${c.items} live items, ${c.sitemaps.length} sitemaps`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
