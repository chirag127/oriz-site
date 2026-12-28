// Offline staging: no credentials, providers, or tracking injection.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export function selectSites(sites, names = []) {
  const unknown = names.filter((name) => !sites.some((site) => site.name === name));
  if (unknown.length) throw new Error(`Unknown sites: ${unknown.join(', ')}`);
  return sites.filter((site) => !names.length || names.includes(site.name));
}

export function scopeRules(text, prefix, kind) {
  const base = `/${prefix}`;
  const lines = [];
  let keep = false;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    if (kind === '_headers' && /^\s/.test(line)) {
      if (keep) lines.push(line);
      continue;
    }
    const fields = line.trim().split(/\s+/);
    const source = fields[0];
    keep = !prefix ? source.startsWith('/') : source === base || source.startsWith(`${base}/`) || source === '/*';
    if (kind === '_redirects' && fields[2] === '200') keep = false;
    if (keep) lines.push(prefix && source === '/*' ? line.replace('/*', `${base}/*`) : line);
  }
  return lines.length ? `${lines.join('\n')}\n` : '';
}

function filesIn(directory, relative = '') {
  const result = [];
  for (const entry of readdirSync(path.join(directory, relative), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) throw new Error(`Symlink in build output: ${file}`);
    if (entry.isDirectory()) result.push(...filesIn(directory, file));
    else if (entry.isFile()) result.push(file);
  }
  return result;
}

const escapeHtml = (value) => value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function stageSite(site, { root, stageRoot = path.join(root, '.stage', 'w') }) {
  if (!/^[a-zA-Z0-9_-]+$/.test(site.name)) throw new Error('Invalid site name');
  const prefix = site.prefix || '';
  if (prefix && !prefix.split('/').every((part) => /^[a-zA-Z0-9_-]+$/.test(part))) throw new Error('Invalid URL prefix');
  const sd = path.join(stageRoot, site.name);
  const assets = path.join(sd, 'assets');
  let out;
  const mapped = new Map();
  if (!site.redirectOnly) {
    out = ['dist-worker', 'dist', 'out'].map((dir) => path.join(root, site.dir, dir)).find(existsSync);
    if (!out) throw new Error(`No build output for ${site.name}`);
    for (const file of filesIn(out)) {
      if (!site.asIs && ['_redirects', '_headers'].includes(file)) continue;
      const target = site.asIs || !prefix || file.startsWith(`${prefix}/`) ? file : `${prefix}/${file}`;
      if (mapped.has(target)) throw new Error(`Asset collision at ${target}: ${mapped.get(target)} and ${file}`);
      mapped.set(target, file);
    }
    for (const target of mapped.keys()) {
      let parent = path.posix.dirname(target);
      while (parent !== '.') {
        if (mapped.has(parent)) throw new Error(`Asset collision at ${parent}`);
        parent = path.posix.dirname(parent);
      }
    }
  }
  rmSync(sd, { recursive: true, force: true });
  mkdirSync(assets, { recursive: true });
  if (site.redirectOnly) {
    writeFileSync(path.join(assets, '_redirects'), `${site.redirectOnly.join('\n')}\n`);
    const to = escapeHtml(site.redirectOnly[0].trim().split(/\s+/)[1]);
    writeFileSync(path.join(assets, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Moved</title><link rel="canonical" href="${to}"><p>This page moved to <a href="${to}">${to}</a>.</p>\n`);
  } else {
    for (const [target, file] of mapped) {
      const destination = path.join(assets, target);
      mkdirSync(path.dirname(destination), { recursive: true });
      cpSync(path.join(out, file), destination, { force: false, errorOnExist: true });
      // Preserve existing explicitly configured tags; never add tracking at staging time.
      if (site.rewrite && file.endsWith('.html')) writeFileSync(destination, site.rewrite(readFileSync(destination, 'utf8'), out));
    }
    if (!site.asIs) {
      for (const kind of ['_redirects', '_headers']) {
        const source = path.join(out, kind);
        if (!existsSync(source)) continue;
        const text = scopeRules(readFileSync(source, 'utf8'), prefix, kind);
        if (text) writeFileSync(path.join(assets, kind), text);
      }
      const nf = path.join(assets, prefix, '404.html');
      if (prefix && existsSync(nf)) cpSync(nf, path.join(assets, '404.html'), { force: false, errorOnExist: true });
    }
    if (site.extraRedirects) {
      const file = path.join(assets, '_redirects');
      const previous = existsSync(file) ? `${readFileSync(file, 'utf8').trimEnd()}\n` : '';
      writeFileSync(file, previous + site.extraRedirects().join('\n') + '\n');
    }
  }
  const routes = site.host
    ? [{ pattern: site.host, custom_domain: true }]
    : site.noRoutes
      ? [{ pattern: 'oriz.in', custom_domain: true }]
      : (site.patterns || [prefix]).flatMap((p) => [{ pattern: `oriz.in/${p}`, zone_name: 'oriz.in' }, { pattern: `oriz.in/${p}/*`, zone_name: 'oriz.in' }]);
  const config = { name: site.name, compatibility_date: '2026-12-01', workers_dev: false, routes, assets: site.redirectOnly ? { directory: './assets', not_found_handling: 'none' } : { directory: './assets', html_handling: 'auto-trailing-slash', not_found_handling: '404-page' } };
  writeFileSync(path.join(sd, 'wrangler.jsonc'), JSON.stringify(config, null, 2));
  return sd;
}
