// Crawl https://oriz.in from the root, follow internal links, report broken ones.
// Usage: node scripts/crawl.mjs [origin] [maxPages]
const origin = process.argv[2] || 'https://oriz.in';
const max = Number(process.argv[3] || 6000);
const seen = new Map(); const queue = ['/']; const from = new Map(); const broken = [];
const norm = (u, base) => { try { const x = new URL(u, base); if (x.origin !== origin) return null; x.hash = ''; return x.pathname + x.search; } catch { return null; } };
const skipExt = /\.(png|jpe?g|gif|svg|webp|ico|css|js|mjs|json|xml|txt|woff2?|webmanifest|pdf|zip|mp4|mp3|map|wasm)$/i;
async function visit(p) {
  let res;
  try { res = await fetch(origin + p, { redirect: 'follow', signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'oriz-link-check' } }); }
  catch (e) { broken.push({ p, code: 'ERR ' + e.message, src: from.get(p) }); return; }
  seen.set(p, res.status);
  if (res.status >= 400) { broken.push({ p, code: res.status, src: from.get(p) }); await res.arrayBuffer(); return; }
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('text/html')) { await res.arrayBuffer(); return; }
  const html = await res.text();
  const base = res.url;
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const n = norm(m[1], base);
    if (!n || seen.has(n) || queue.includes(n)) continue;
    if (skipExt.test(n.split('?')[0]) && !/\/$/.test(n)) { /* asset: still check it exists */ }
    if (!from.has(n)) from.set(n, p);
    queue.push(n);
  }
}
const seenQ = new Set(['/']);
let active = 0;
await new Promise((done) => {
  const pump = () => {
    while (active < 12 && queue.length && seen.size + active < max) {
      const p = queue.shift(); if (seen.has(p)) continue; seen.set(p, 0); active++;
      visit(p).finally(() => { active--; pump(); });
    }
    if (!active && (!queue.length || seen.size >= max)) done();
  };
  pump();
});
console.log(`crawled ${seen.size}, broken ${broken.length}`);
const byPrefix = {};
for (const b of broken) { const k = b.p.split('/').slice(0, 3).join('/'); (byPrefix[k] ||= []).push(b); }
for (const [k, v] of Object.entries(byPrefix).sort((a, b) => b[1].length - a[1].length)) console.log(`${v.length}\t${k}\t e.g. ${v[0].p} [${v[0].code}] from ${v[0].src}`);
import('node:fs').then((fs) => fs.writeFileSync(process.env.TEMP + '/oriz-broken.json', JSON.stringify(broken, null, 1)));
