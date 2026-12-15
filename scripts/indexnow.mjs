// Submits oriz.in page URLs to IndexNow (api.indexnow.org). Non-fatal: a network error logs and exits 0.
// Usage: node scripts/indexnow.mjs [--dry] [--all]
//   default: the home Worker pages listed in site/dist/sitemap-home.xml
//   --all:   also the child sitemaps listed in site/dist/sitemap.xml (fetched live, capped at 10000 URLs)
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HOST = 'oriz.in';
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const LIMIT = 10000;
const KEY_FILE = /^([0-9a-f]{32})\.txt$/;

export const locs = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));

export function buildPayload(key, urls) {
  const list = [...new Set(urls)].filter((u) => new URL(u).host === HOST).slice(0, LIMIT);
  return { host: HOST, key, keyLocation: `https://${HOST}/${key}.txt`, urlList: list };
}

export function findKey(publicDir) {
  const hit = readdirSync(publicDir).map((f) => KEY_FILE.exec(f)).find(Boolean);
  if (!hit) throw new Error(`no <32 hex>.txt key file in ${publicDir}`);
  const key = hit[1];
  if (readFileSync(join(publicDir, hit[0]), 'utf8').trim() !== key) throw new Error('key file content does not match its name');
  return key;
}

async function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const dist = join(root, 'site', 'dist');
  const key = findKey(join(root, 'site', 'public'));
  let urls = locs(readFileSync(join(dist, 'sitemap-home.xml'), 'utf8'));
  if (process.argv.includes('--all')) {
    const maps = locs(readFileSync(join(dist, 'sitemap.xml'), 'utf8')).filter((u) => !u.endsWith('/sitemap-home.xml'));
    for (const m of maps) {
      try {
        const r = await fetch(m, { signal: AbortSignal.timeout(15000) });
        if (r.ok) urls.push(...locs(await r.text()).filter((u) => !u.endsWith('.xml')));
      } catch (e) { console.warn(`indexnow: skip ${m}: ${e.message}`); }
    }
  }
  const payload = buildPayload(key, urls);
  console.log(`indexnow: ${payload.urlList.length} URLs`);
  if (process.argv.includes('--dry') || payload.urlList.length === 0) return;
  const r = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  console.log(`indexnow: HTTP ${r.status}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.warn(`indexnow: not submitted: ${e.message}`); });
}
