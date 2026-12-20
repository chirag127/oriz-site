// Stage each site's build output under its URL prefix and deploy it as an assets-only Worker.
// Usage: node scripts/deploy.mjs [--dry] [name...]. Token comes from C:/ws/.env and is never printed.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SITES } from './sites.mjs';
import { injectBeacon } from './beacon.mjs';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const dry = args.includes('--dry');
const only = args.filter((a) => !a.startsWith('--'));
const stageRoot = path.join(root, '.stage', 'w');
const wrangler = path.join(root, 'site/node_modules/wrangler/bin/wrangler.js');

const env = { ...process.env };
for (const line of readFileSync('C:/ws/.env', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^(CLOUDFLARE_ACCOUNT_ID|CLOUDFLARE_API_TOKEN|CF_WEB_ANALYTICS_TOKEN_ORIZ_IN)=(.*)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}
// Beacon token for oriz.in pages. Kept out of the wrangler child env.
const beaconToken = env.CF_WEB_ANALYTICS_TOKEN_ORIZ_IN || '';
delete env.CF_WEB_ANALYTICS_TOKEN_ORIZ_IN;
delete env.CLOUDFLARE_API_KEY; delete env.CLOUDFLARE_EMAIL;

const pick = (dir) => ['dist-worker', 'dist', 'out'].map((d) => path.join(dir, d)).find((d) => existsSync(d));
const copyInto = (src, dst, skip = [], overwrite = true) => {
  mkdirSync(dst, { recursive: true });
  for (const e of readdirSync(src)) {
    if (skip.includes(e)) continue;
    cpSync(path.join(src, e), path.join(dst, e), { recursive: true, force: overwrite });
  }
};
const keepLines = (file, prefix) => {
  if (!existsSync(file)) return '';
  return readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => !/ 200$/.test(l)).filter((l) => l.startsWith(`/${prefix}`) || l.startsWith('  ') || l.startsWith('/*')).join('\n');
};

function stageRedirectOnly(s, sd) {
  // A Worker that only answers with 301s (for example an old subdomain that moved under oriz.in).
  const assets = path.join(sd, 'assets');
  mkdirSync(assets, { recursive: true });
  writeFileSync(path.join(assets, '_redirects'), s.redirectOnly.join('\n') + '\n');
  const to = s.redirectOnly[0].split(' ')[1];
  writeFileSync(path.join(assets, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Moved</title><link rel="canonical" href="${to}"><p>This page moved to <a href="${to}">${to}</a>.</p>\n`);
}

function stage(s) {
  if (s.redirectOnly) {
    const sd = path.join(stageRoot, s.name);
    rmSync(sd, { recursive: true, force: true });
    stageRedirectOnly(s, sd);
    const cfg = { name: s.name, compatibility_date: '2026-12-01', workers_dev: false, routes: [{ pattern: s.host, custom_domain: true }], assets: { directory: './assets', not_found_handling: 'none' } };
    writeFileSync(path.join(sd, 'wrangler.jsonc'), JSON.stringify(cfg, null, 2));
    return sd;
  }
  const out = pick(path.join(root, s.dir));
  if (!out) throw new Error('no build output');
  const sd = path.join(stageRoot, s.name);
  rmSync(sd, { recursive: true, force: true });
  const assets = path.join(sd, 'assets');
  if (s.asIs) {
    copyInto(out, assets);
  } else {
    const dst = path.join(assets, s.prefix);
    const nested = path.join(out, s.prefix);
    if (existsSync(nested)) copyInto(nested, dst);
    copyInto(out, dst, [s.prefix.split('/')[0], '_redirects', '_headers'], false);
    for (const f of ['_redirects', '_headers']) {
      const txt = keepLines(path.join(out, f), s.prefix);
      if (txt.trim()) writeFileSync(path.join(assets, f), txt + '\n');
    }
    const nf = path.join(dst, '404.html');
    if (existsSync(nf) && !existsSync(path.join(assets, '404.html'))) cpSync(nf, path.join(assets, '404.html'));
  }
  // Cloudflare Web Analytics on every oriz.in page (owner 2026-12-20). Other hosts and private sites skip it.
  if (!s.host && !s.noBeacon && beaconToken) { const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.name.endsWith('.html')) { const h = readFileSync(f, 'utf8'); const n = injectBeacon(h, beaconToken); if (n !== h) writeFileSync(f, n); } } }; walk(assets); }
  if (s.rewrite) { const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.name.endsWith('.html')) { const h = readFileSync(f, 'utf8'); const n = s.rewrite(h, out); if (n !== h) writeFileSync(f, n); } } }; walk(assets); }
  if (s.extraRedirects) { const f = path.join(assets, '_redirects'); const prev = existsSync(f) ? readFileSync(f, 'utf8').trimEnd() + '\n' : ''; writeFileSync(f, prev + s.extraRedirects().join('\n') + '\n'); }
  const routes = s.host
    ? [{ pattern: s.host, custom_domain: true }]
    : s.noRoutes
      ? [{ pattern: 'oriz.in', custom_domain: true }]
      : (s.patterns || [s.prefix]).flatMap((p) => [{ pattern: `oriz.in/${p}`, zone_name: 'oriz.in' }, { pattern: `oriz.in/${p}/*`, zone_name: 'oriz.in' }]);
  const cfg = { name: s.name, compatibility_date: '2026-12-01', workers_dev: false, routes, assets: { directory: './assets', html_handling: 'auto-trailing-slash', not_found_handling: '404-page' } };
  writeFileSync(path.join(sd, 'wrangler.jsonc'), JSON.stringify(cfg, null, 2));
  return sd;
}

const run = (s) => new Promise((res) => {
  let sd;
  try { sd = stage(s); } catch (e) { return res({ s, ok: false, why: String(e.message) }); }
  if (dry) return res({ s, ok: true, why: 'staged' });
  const p = spawn(process.execPath, [wrangler, 'deploy', '--config', path.join(sd, 'wrangler.jsonc')], { cwd: sd, env });
  let tail = '';
  p.stdout.on('data', (d) => (tail = (tail + d).slice(-800)));
  p.stderr.on('data', (d) => (tail = (tail + d).slice(-800)));
  const t = setTimeout(() => p.kill(), 300000);
  p.on('close', (c) => { clearTimeout(t); res({ s, ok: c === 0, why: c === 0 ? '' : tail.replace(/\x1b\[[0-9;]*m/g, '') }); });
});

const todo = SITES.filter((s) => !only.length || only.includes(s.name));
const q = [...todo]; const results = [];
await Promise.all(Array.from({ length: 3 }, async () => { while (q.length) { const r = await run(q.shift()); results.push(r); console.log(r.ok ? 'OK  ' : 'FAIL', r.s.name, r.why.replace(/\s+/g, ' ').slice(0, 400)); } }));
console.log(`deployed ${results.filter((r) => r.ok).length}/${results.length}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
