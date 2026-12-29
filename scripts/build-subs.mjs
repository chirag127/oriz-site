// Rebuild selected consumers with concurrency 4. Failed builds are reported; output is not backed up.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITES } from './sites.mjs';
import { selectSites, siteSources } from './stage-sites.mjs';

export function selectBuildSites(sites, names = []) {
  const packages = new Map();
  for (const site of selectSites(sites, names)) {
    if (site.noBuild || site.redirectOnly) continue;
    for (const source of siteSources(site)) {
      if (source.noBuild || source.redirectOnly || source.dir === 'site') continue;
      const dir = path.normalize(source.dir);
      const previous = packages.get(dir);
      if (previous && ((previous.prefix || '') !== (source.prefix || '') || previous.baseArg !== source.baseArg)) throw new Error(`Conflicting build options for ${dir}`);
      if (!previous) packages.set(dir, site.sources ? { ...source, name: site.name } : source);
    }
  }
  return [...packages.values()];
}

export function buildCommand(site, manifest) {
  const script = manifest.scripts?.build;
  if (!script) throw new Error('No package build script');
  // Includes broker-compare's `npm run data && astro build` prerequisite.
  if (site.baseArg && !/(?:^|&&\s*)astro build\s*$/.test(script)) throw new Error('baseArg requires a package build script ending in astro build');
  if (site.baseArg && !/^\/[a-zA-Z0-9/_-]+$/.test(site.baseArg)) throw new Error('Invalid build base');
  return { command: 'pnpm', args: ['--config.enable-pre-post-scripts=true', 'run', 'build', ...(site.baseArg ? ['--base', site.baseArg] : [])] };
}

export async function buildMain(names = process.argv.slice(2), { root = path.resolve(import.meta.dirname, '..'), sites = SITES } = {}) {
  const todo = selectBuildSites(sites, names);
  const plans = todo.map((site) => {
    const cwd = path.join(root, site.dir);
    return { site, cwd, ...buildCommand(site, JSON.parse(readFileSync(path.join(cwd, 'package.json'), 'utf8'))) };
  });
  if (plans.length) {
    const preparation = spawnSync(process.execPath, [path.join(root, 'scripts/sync-kit.mjs'), '--apply', ...todo.flatMap((site) => ['--target', site.dir])], { cwd: root, stdio: 'inherit' });
    if (preparation.error || preparation.status !== 0) throw new Error('Shared Kit preparation failed; consumer builds were not started.');
  }
  const run = ({ site, cwd, command, args }) => new Promise((resolve) => {
    const child = spawn(command, args, { cwd, shell: process.platform === 'win32', env: { ...process.env, MSYS_NO_PATHCONV: '1', ORIZ_PATH_PREFIX: site.prefix } });
    let tail = '';
    child.stdout.on('data', (data) => { tail = (tail + data).slice(-600); });
    child.stderr.on('data', (data) => { tail = (tail + data).slice(-600); });
    const timer = setTimeout(() => child.kill(), 420000);
    child.on('error', (error) => { clearTimeout(timer); resolve({ site, ok: false, why: error.message }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ site, ok: code === 0, why: code === 0 ? '' : tail.replace(/\x1b\[[0-9;]*m/g, '').slice(-300) }); });
  });
  const queue = [...plans];
  const results = [];
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const result = await run(queue.shift());
      results.push(result);
      console.log(result.ok ? 'OK  ' : 'FAIL', result.site.name, result.why.replace(/\s+/g, ' '));
    }
  }));
  console.log(`built ${results.filter((result) => result.ok).length}/${results.length}`);
  return results.some((result) => !result.ok) ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  buildMain().then((code) => { process.exitCode = code; }).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
