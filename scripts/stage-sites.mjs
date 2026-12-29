// Offline staging: no credentials, providers, or tracking injection.
import { cpSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export function selectSites(sites, names = []) {
  const unknown = names.filter((name) => !sites.some((site) => site.name === name));
  if (unknown.length) throw new Error(`Unknown sites: ${unknown.join(', ')}`);
  return sites.filter((site) => !names.length || names.includes(site.name));
}

const validPrefix = (prefix) => typeof prefix === 'string' && prefix.split('/').every((part) => /^[a-zA-Z0-9_-]+$/.test(part));

export function siteSources(site) {
  if (site.sources === undefined) return [site];
  if (!Array.isArray(site.sources) || !site.sources.length) throw new Error('Composite Worker requires sources');
  if (site.dir !== undefined || site.prefix !== undefined || site.asIs || site.redirectOnly || site.host || site.noRoutes || site.patterns || site.homeArticles !== undefined || site.rewrite || site.extraRedirects || site.worker !== undefined || site.hostRedirects !== undefined) throw new Error('Composite Worker routes and transformations must come from its sources');
  const prefixes = new Set();
  for (const source of site.sources) {
    if (!source || typeof source.dir !== 'string' || !source.dir) throw new Error('Invalid site directory');
    if (!validPrefix(source.prefix)) throw new Error('Invalid URL prefix');
    if (source.sources !== undefined || source.asIs || source.redirectOnly || source.host || source.noRoutes || source.patterns || source.homeArticles !== undefined || source.worker !== undefined || source.hostRedirects !== undefined) throw new Error('Composite sources must be mounted build outputs');
    if (prefixes.has(source.prefix)) throw new Error(`Duplicate source prefix: ${source.prefix}`);
    prefixes.add(source.prefix);
  }
  return site.sources;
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

const inside = (base, file) => {
  const relative = path.relative(base, file);
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
};

// Check every existing component, including dangling links, before traversing or
// replacing a directory. Missing suffixes are allowed for a new staging tree.
function safeDirectory(root, directory) {
  if (!inside(root, directory)) throw new Error(`Path escapes owned root: ${directory}`);
  const parts = path.relative(root, directory).split(path.sep).filter(Boolean);
  let current = root;
  const canonicalRoot = realpathSync(root);
  for (let index = 0; index <= parts.length; index++) {
    let stat;
    try { stat = lstatSync(current); } catch (error) {
      if (error.code === 'ENOENT') return false;
      throw error;
    }
    if (stat.isSymbolicLink()) throw new Error(`Symlink in staging path: ${current}`);
    if (!stat.isDirectory()) throw new Error(`Expected a directory: ${current}`);
    if (!inside(canonicalRoot, realpathSync(current))) throw new Error(`Path escapes owned root: ${current}`);
    if (index < parts.length) current = path.join(current, parts[index]);
  }
  return true;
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

function legacyHostPlan(site, root, sd) {
  if (!site.noBuild || site.sources !== undefined || site.dir !== undefined || site.prefix !== undefined || site.asIs || site.redirectOnly || site.host || site.noRoutes || site.patterns || site.homeArticles !== undefined || site.rewrite || site.extraRedirects) throw new Error('Legacy-host Worker must be a standalone noBuild entry');
  if (!site.hostRedirects || typeof site.hostRedirects !== 'object' || Array.isArray(site.hostRedirects) || !Object.keys(site.hostRedirects).length) throw new Error('Legacy-host Worker requires an exact host map');
  for (const [host, prefix] of Object.entries(site.hostRedirects)) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*\.oriz\.in$/.test(host) || typeof prefix !== 'string' || !/^apps\/[a-zA-Z0-9_-]+$/.test(prefix)) throw new Error('Invalid legacy host or app prefix');
  }
  if (typeof site.worker !== 'string' || !site.worker) throw new Error('Invalid legacy Worker entry');
  const entry = path.resolve(root, site.worker);
  const sourceRoot = path.dirname(entry);
  if (inside(sd, sourceRoot) || inside(sourceRoot, sd)) throw new Error(`Staging destination overlaps source directory: ${sd}`);
  safeDirectory(root, sourceRoot);
  const stat = lstatSync(entry);
  if (stat.isSymbolicLink()) throw new Error(`Symlink in Worker entry: ${entry}`);
  if (!stat.isFile()) throw new Error(`Expected a Worker file: ${entry}`);
  return {
    routes: Object.keys(site.hostRedirects).map((host) => ({ pattern: host, custom_domain: true })),
    files: new Map([
      ['legacy-app-hosts.mjs', { from: entry }],
      ['worker.mjs', { text: `import { legacyHostWorker } from './legacy-app-hosts.mjs';\nexport default legacyHostWorker(${JSON.stringify(site.hostRedirects)});\n` }],
    ]),
  };
}

export function stageSite(site, { root, stageRoot = path.join(root, '.stage', 'w') }) {
  if (!/^[a-zA-Z0-9_-]+$/.test(site.name)) throw new Error('Invalid site name');
  const composite = site.sources !== undefined;
  const legacyHosts = site.worker !== undefined || site.hostRedirects !== undefined;
  const sources = legacyHosts ? [] : siteSources(site);
  if (site.homeArticles !== undefined && (composite || legacyHosts || site.asIs || site.redirectOnly || site.host || site.noRoutes || site.patterns || !validPrefix(site.prefix) || site.prefix.includes('/') || !Array.isArray(site.homeArticles) || !site.homeArticles.length || site.homeArticles.some((article) => !validPrefix(article) || article.split('/').length !== 2 || !article.startsWith(`${site.prefix}/`)) || new Set(site.homeArticles).size !== site.homeArticles.length)) throw new Error('Invalid home article configuration');
  for (const source of sources) {
    const prefix = source.prefix || '';
    if (typeof prefix !== 'string' || (prefix && !validPrefix(prefix))) throw new Error('Invalid URL prefix');
  }
  root = path.resolve(root);
  stageRoot = path.resolve(stageRoot);
  const sd = path.join(stageRoot, site.name);
  const assets = path.join(sd, 'assets');
  safeDirectory(root, stageRoot);
  if (!inside(root, sd) || path.relative(root, sd) === '') throw new Error(`Staging destination must be a strict descendant of owned root: ${sd}`);
  const hadStage = safeDirectory(root, sd);
  safeDirectory(root, assets);
  const workerPlan = legacyHosts ? legacyHostPlan(site, root, sd) : undefined;
  const mapped = new Map();
  const rules = { _redirects: '', _headers: '' };
  const add = (target, asset) => {
    if (mapped.has(target)) throw new Error(`Asset collision at ${target}`);
    mapped.set(target, asset);
  };
  // Plan every source, transformation and generated asset before replacing a prior stage.
  for (const source of sources) {
    const prefix = source.prefix || '';
    let out;
    if (!site.redirectOnly || source.dir !== undefined) {
      if (typeof source.dir !== 'string' || !source.dir) throw new Error('Invalid site directory');
      const sourceRoot = path.resolve(root, source.dir);
      if (inside(sd, sourceRoot) || inside(sourceRoot, sd)) throw new Error(`Staging destination overlaps source directory: ${sd}`);
      safeDirectory(root, sourceRoot);
      out = ['dist-worker', 'dist', 'out'].map((dir) => path.join(sourceRoot, dir)).find((directory) => safeDirectory(root, directory));
      if (out && (inside(sd, out) || inside(out, sd))) throw new Error(`Staging destination overlaps build output: ${sd}`);
    }
    if (site.redirectOnly) continue;
    if (!out) throw new Error(`No build output for ${site.name}: ${source.dir}`);
    const files = filesIn(out);
    if (composite && !files.some((file) => file !== '_headers' && file !== '_redirects')) throw new Error(`No build assets for ${site.name}: ${source.dir}`);
    for (const file of files) {
      if (!source.asIs && ['_redirects', '_headers'].includes(file)) continue;
      const target = source.asIs || !prefix || file.startsWith(`${prefix}/`) ? file : `${prefix}/${file}`;
      const from = path.join(out, file);
      // Preserve existing explicitly configured tags; never add tracking at staging time.
      add(target, source.rewrite && file.endsWith('.html') ? { text: source.rewrite(readFileSync(from, 'utf8'), out) } : { from });
    }
    if (!source.asIs) {
      for (const kind of ['_redirects', '_headers']) {
        if (files.includes(kind)) rules[kind] += scopeRules(readFileSync(path.join(out, kind), 'utf8'), prefix, kind);
      }
      if (!composite && prefix && mapped.has(`${prefix}/404.html`)) add('404.html', mapped.get(`${prefix}/404.html`));
    }
    if (source.extraRedirects) {
      const text = source.extraRedirects().join('\n') + '\n';
      if (composite) rules._redirects += scopeRules(text, prefix, '_redirects');
      else if (source.asIs && mapped.has('_redirects')) {
        const previous = mapped.get('_redirects');
        previous.text = `${readFileSync(previous.from, 'utf8').trimEnd()}\n${text}`;
      } else rules._redirects = (rules._redirects ? `${rules._redirects.trimEnd()}\n` : '') + text;
    }
  }
  if (site.homeArticles) {
    const homeSource = path.join(root, 'site');
    if (inside(sd, homeSource) || inside(homeSource, sd)) throw new Error(`Staging destination overlaps source directory: ${sd}`);
    const homeOutput = path.join(homeSource, 'dist');
    if (inside(sd, homeOutput) || inside(homeOutput, sd)) throw new Error(`Staging destination overlaps build output: ${sd}`);
    if (!safeDirectory(root, homeOutput)) throw new Error('Missing home build output');
    for (const article of site.homeArticles) {
      const directory = path.join(homeOutput, article);
      if (!safeDirectory(root, directory)) throw new Error(`Missing home article: ${article}`);
      const files = filesIn(directory);
      if (!files.includes('index.html')) throw new Error(`Missing home article: ${article}`);
      for (const file of files) add(`${article}/${file}`, { from: path.join(directory, file) });
    }
  }
  if (site.redirectOnly) {
    add('_redirects', { text: `${site.redirectOnly.join('\n')}\n` });
    const to = escapeHtml(site.redirectOnly[0].trim().split(/\s+/)[1]);
    add('index.html', { text: `<!doctype html><meta charset="utf-8"><title>Moved</title><link rel="canonical" href="${to}"><p>This page moved to <a href="${to}">${to}</a>.</p>\n` });
  } else if (!workerPlan) {
    // A composite has no privileged source: retain each app's own 404 at its mount,
    // and use a neutral Worker-level fallback rather than promoting the first app's page.
    if (composite) add('404.html', { text: '<!doctype html><meta charset="utf-8"><title>Not found</title><h1>Page not found</h1>\n' });
    for (const [kind, text] of Object.entries(rules)) if (text) add(kind, { text });
  }
  for (const target of mapped.keys()) {
    let parent = path.posix.dirname(target);
    while (parent !== '.') {
      if (mapped.has(parent)) throw new Error(`Asset collision at ${parent}`);
      parent = path.posix.dirname(parent);
    }
  }
  const routes = workerPlan ? workerPlan.routes : site.host
    ? [{ pattern: site.host, custom_domain: true }]
    : site.noRoutes
      ? [{ pattern: 'oriz.in', custom_domain: true }]
      : (site.patterns || sources.map((source) => source.prefix || '')).flatMap((p) => [{ pattern: `oriz.in/${p}`, zone_name: 'oriz.in' }, { pattern: `oriz.in/${p}/*`, zone_name: 'oriz.in' }]);
  const config = {
    name: site.name, compatibility_date: '2026-12-01', workers_dev: false, routes,
    ...(workerPlan ? { main: './worker.mjs' } : { assets: site.redirectOnly ? { directory: './assets', not_found_handling: 'none' } : { directory: './assets', html_handling: 'auto-trailing-slash', not_found_handling: '404-page' } }),
  };
  // Populate once in a sibling transaction directory, never by recursively staging
  // a temporary source. Keep the last complete stage until all copies succeed.
  mkdirSync(stageRoot, { recursive: true });
  const transaction = mkdtempSync(path.join(stageRoot, `.${site.name}-`));
  const next = path.join(transaction, 'next');
  const previous = path.join(transaction, 'previous');
  let backedUp = false;
  let installed = false;
  try {
    const destinationRoot = workerPlan ? next : path.join(next, 'assets');
    mkdirSync(destinationRoot, { recursive: true });
    for (const [target, asset] of workerPlan ? workerPlan.files : mapped) {
      const destination = path.join(destinationRoot, target);
      mkdirSync(path.dirname(destination), { recursive: true });
      if (asset.text !== undefined) writeFileSync(destination, asset.text);
      else cpSync(asset.from, destination, { force: false, errorOnExist: true });
    }
    writeFileSync(path.join(next, 'wrangler.jsonc'), JSON.stringify(config, null, 2));
    if (hadStage) {
      renameSync(sd, previous);
      backedUp = true;
    }
    renameSync(next, sd);
    installed = true;
  } catch (error) {
    if (backedUp && !installed) {
      renameSync(previous, sd);
      backedUp = false;
    }
    throw error;
  } finally {
    // If restoring the old stage itself fails, retain its backup for recovery.
    if (!backedUp || installed) rmSync(transaction, { recursive: true, force: true });
  }
  return sd;
}
