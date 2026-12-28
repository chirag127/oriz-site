// Central, offline-only propagation. No application build, deployment, or manifest migration.
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, open, readFile, readdir, readlink, realpath, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KIT = 'subs/oriz-misc/subs/oriz-kit';
const PACKAGES = ['oriz-design', 'oriz-shell'];
const SKIP = new Set(['node_modules', '.git', 'dist', 'out', '.astro', '.runtime', '.playwright-cli', 'vendor', '.next', '.stage', '.wrangler', 'coverage', 'test-results', 'playwright-report']);
const MARKER = '/* Generated from @chirag127/oriz-design/src/static.css; do not edit vendor copies. */';
const slash = (value) => value.split(path.sep).join('/');
const inside = (base, value) => { const rel = path.relative(base, value); return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel)); };
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const exists = async (file) => { try { await lstat(file); return true; } catch (error) { if (error.code === 'ENOENT') return false; throw error; } };
const errorText = (error) => error instanceof Error ? error.message : String(error);

// Resolve existing path components before reading or writing. A missing final path is fine.
async function safePath(root, file) {
  if (!inside(root, file)) throw new Error(`Path escapes owned root: ${file}`);
  let current = file;
  while (!(await exists(current))) current = path.dirname(current);
  if (!inside(root, await realpath(current))) throw new Error(`Symlink escapes owned root: ${file}`);
}
async function ordinaryFile(root, file) {
  await safePath(root, file);
  const stat = await lstat(file);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`Expected a regular, non-symlink file: ${file}`);
  return stat;
}
async function atomicWrite(root, file, bytes) {
  await safePath(root, file);
  if (await exists(file)) await ordinaryFile(root, file);
  await mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, bytes, { flag: 'wx' });
    await safePath(root, file);
    await rename(temp, file);
  } finally { await rm(temp, { force: true }); }
}
async function walk(directory, visit, { skip = SKIP, prune, rejectSymlinks = false } = {}) {
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (skip.has(entry.name)) continue;
    const file = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) {
      if (rejectSymlinks) throw new Error(`Package payload must not contain symlinks: ${file}`);
      continue;
    }
    if (entry.isDirectory()) {
      if (!(await prune?.(file))) await walk(file, visit, { skip, prune, rejectSymlinks });
    } else if (entry.isFile()) await visit(file);
  }
}
function attributes(tag) {
  return Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map((m) => [m[1].toLowerCase(), m[2] ?? m[3] ?? m[4]]));
}
function staticOptIn(html) {
  const text = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  const opted = [...text.matchAll(/<(?:html|body)\b[^>]*>/gi)].some(([tag]) => attributes(tag).class?.split(/\s+/).includes('oriz-static'));
  return opted && [...text.matchAll(/<link\b[^>]*>/gi)].some(([tag]) => {
    const attr = attributes(tag);
    return attr.rel?.toLowerCase().split(/\s+/).includes('stylesheet') && /^(?:\.\/)?oriz-design\.css(?:[?#][^\s]*)?$/.test(attr.href ?? '');
  });
}
async function discover(root, kit, targets) {
  const manifests = new Set(); const statics = new Set();
  const visit = async (file, includeManifest = true) => {
    if (includeManifest && path.basename(file) === 'package.json') manifests.add(file);
    if (/\.html?$/i.test(file) && staticOptIn(await readFile(file, 'utf8'))) statics.add(path.join(path.dirname(file), 'oriz-design.css'));
  };
  const kitSite = path.join(kit, 'site');
  const permitted = (directory) => (inside(path.join(root, 'site'), directory) || inside(path.join(root, 'subs'), directory)) && (!inside(kit, directory) || directory === kitSite) && !slash(path.relative(root, directory)).split('/').some((part) => SKIP.has(part));
  if (targets.length) {
    for (const target of new Set(targets)) {
      if (path.isAbsolute(target) || target.split(/[\\/]/).includes('..')) throw new Error(`Target must be a root-relative owned consumer directory: ${target}`);
      const directory = path.resolve(root, target);
      if (!permitted(directory)) throw new Error(`Target is outside consumer trees or inside canonical Kit: ${target}`);
      await safePath(root, directory);
      const stat = await lstat(directory);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error(`Target is not a regular directory: ${target}`);
      if (await exists(path.join(directory, 'package.json'))) manifests.add(path.join(directory, 'package.json'));
      // Only this consumer's static files: never walk another nested package or subs tree.
      await walk(directory, (file) => visit(file, false), { prune: async (dir) => path.basename(dir) === 'subs' || await exists(path.join(dir, 'package.json')) });
    }
  } else {
    // Kit's website is a consumer, but its packages, examples and tooling are not.
    for (const directory of [path.join(root, 'site'), path.join(root, 'subs'), kitSite]) {
      if (!(await exists(directory))) continue;
      await safePath(root, directory);
      if ((await lstat(directory)).isSymbolicLink()) throw new Error(`Consumer tree is a symlink: ${directory}`);
      await walk(directory, visit, { prune: async (dir) => directory === kitSite ? path.basename(dir) === 'subs' || await exists(path.join(dir, 'package.json')) : inside(kit, dir) });
    }
  }
  return { manifests: [...manifests].sort(), statics: [...statics].sort() };
}
async function filesUnder(root, directory, skip) {
  const files = new Map();
  await safePath(root, directory);
  await walk(directory, async (file) => {
    await ordinaryFile(root, file);
    files.set(slash(path.relative(directory, file)), hash(await readFile(file)));
  }, { skip, rejectSymlinks: true });
  return files;
}
function digestFiles(files) { return hash(JSON.stringify([...files].sort(([a], [b]) => a.localeCompare(b)))); }
function exportPaths(value) {
  if (typeof value === 'string') return [value];
  return value && typeof value === 'object' ? Object.values(value).flatMap(exportPaths) : [];
}
function packagePatterns(manifest) {
  const patterns = [...(manifest.files ?? ['**']), ...exportPaths(manifest.exports), ...exportPaths(manifest.bin), ...[manifest.main, manifest.module, manifest.types, manifest.style].filter(Boolean), 'package.json', 'README*', 'LICENSE*', 'LICENCE*', 'COPYING*'].map((p) => p.replace(/^\.\//, '').replace(/\/$/, ''));
  for (const pattern of patterns) if (path.isAbsolute(pattern) || pattern.split(/[\\/]/).includes('..') || pattern.startsWith('!')) throw new Error(`Unsupported unsafe package file pattern: ${pattern}`);
  return patterns;
}
const matches = (file, pattern) => file === pattern || file.startsWith(`${pattern}/`) || path.matchesGlob(file, pattern);
async function shippedFiles(root, directory) {
  await safePath(root, directory);
  await ordinaryFile(root, path.join(directory, 'package.json'));
  const manifest = await json(path.join(directory, 'package.json'));
  const patterns = packagePatterns(manifest);
  const files = await filesUnder(root, directory, new Set(['node_modules', '.git']));
  const shipped = new Map([...files].filter(([file]) => patterns.some((pattern) => matches(file, pattern))));
  for (const exported of exportPaths(manifest.exports)) {
    const pattern = exported.replace(/^\.\//, '');
    if (![...shipped.keys()].some((file) => matches(file, pattern))) throw new Error(`Missing exported artifact ${path.join(directory, pattern)}`);
  }
  return shipped;
}
async function sourceFingerprint(root, kit) {
  const files = new Map();
  for (const name of PACKAGES) {
    const directory = path.join(kit, 'packages', name);
    for (const [file, value] of await filesUnder(root, directory, SKIP)) {
      if (!file.endsWith('.tsbuildinfo') && !file.endsWith('.log')) files.set(`${name}/${file}`, value);
    }
  }
  for (const name of ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'tsconfig.json', 'tsconfig.base.json', 'scripts/clean.ts']) {
    const file = path.join(kit, name);
    if (await exists(file)) { await ordinaryFile(root, file); files.set(`kit/${name}`, hash(await readFile(file))); }
  }
  return digestFiles(files);
}
async function artifacts(root, kit) {
  const packages = new Map();
  for (const name of PACKAGES) packages.set(name, await shippedFiles(root, path.join(kit, 'packages', name)));
  return { packages, fingerprint: hash(JSON.stringify([...packages].map(([name, files]) => [name, digestFiles(files)]))) };
}

/** Runner contract: (executable, args, {cwd, env, purpose}) => {code, stdout, stderr}. No shell.
 * Real subprocesses have a 60-second deadline and retain at most 64K characters per stream.
 * timeoutMs/maxOutputChars may be reduced by isolated runner tests.
 */
export async function runCommand(command, args, { cwd, env, timeoutMs = 60_000, maxOutputChars = 65_536 }) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || !Number.isSafeInteger(maxOutputChars) || maxOutputChars <= 0) throw new Error('Runner limits must be positive integers.');
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, env, shell: false, windowsHide: true, detached: process.platform !== 'win32' });
    let stdout = ''; let stderr = ''; let settled = false; let timedOut = false; let grace;
    const finish = (code, message = '') => {
      if (settled) return;
      settled = true;
      clearTimeout(timer); clearTimeout(grace);
      if (message) stderr = `${stderr}\n${message}`.slice(-maxOutputChars);
      resolve({ code, stdout, stderr });
    };
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => { stdout = (stdout + chunk).slice(-maxOutputChars); });
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-maxOutputChars); });
    const timer = setTimeout(() => {
      timedOut = true;
      if (child.pid && process.platform === 'win32') {
        const killer = spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32/taskkill.exe'), ['/PID', String(child.pid), '/T', '/F'], { shell: false, windowsHide: true, stdio: 'ignore' });
        killer.on('error', () => child.kill('SIGKILL'));
        const killDeadline = setTimeout(() => killer.kill('SIGKILL'), 1_000);
        killer.on('close', () => clearTimeout(killDeadline));
      } else if (child.pid) {
        try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
      }
      grace = setTimeout(() => {
        // Settle on close, not on the kill request: Windows retains the child's
        // working-directory handle until exit, so callers cannot clean up sooner.
        child.kill('SIGKILL'); child.stdout.destroy(); child.stderr.destroy();
      }, 1_500);
    }, timeoutMs);
    child.on('error', (error) => finish(1, error.message));
    child.on('close', (code) => finish(timedOut ? 1 : code, timedOut ? `Timed out after ${timeoutMs}ms; subprocess terminated.` : ''));
  });
}
async function installedPnpm() {
  // Prefer an installed implementation, not Corepack/npm shims that can download versions.
  for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
    if (!dir) continue;
    const candidates = process.platform === 'win32'
      ? [[path.join(dir, 'pnpm.exe'), []], [path.join(dir, 'node_modules/pnpm/pnpm.exe'), []], [process.execPath, [path.join(dir, 'node_modules/pnpm/bin/pnpm.cjs')]]]
      : [[process.execPath, [path.join(dir, 'node_modules/pnpm/bin/pnpm.cjs')]], [path.join(dir, 'pnpm'), []]];
    for (const [command, prefix] of candidates) {
      const file = prefix[0] ?? command;
      if (!(await exists(file))) continue;
      if (!prefix.length && process.platform !== 'win32') {
        const resolved = await realpath(file);
        const header = (await readFile(resolved)).subarray(0, 4096).toString();
        if (/corepack/i.test(header)) continue;
      }
      return { command, prefix };
    }
  }
  throw new Error('No installed pnpm implementation found; install the required tooling separately (this command never downloads it).');
}
const offlineEnv = () => ({ ...process.env, COREPACK_ENABLE_NETWORK: '0', PNPM_CONFIG_PM_ON_FAIL: 'error', PNPM_CONFIG_RUNTIME_ON_FAIL: 'error', PNPM_CONFIG_OFFLINE: 'true', CI: 'true' });
async function invoke(runner, command, args, cwd, purpose) {
  const result = await runner(command, args, { cwd, env: offlineEnv(), purpose });
  if (result.code !== 0) throw new Error(`${purpose}: ${result.stderr?.trim() || result.stdout?.trim() || `exit ${result.code}`}`);
  return result.stdout ?? '';
}
function declaredPnpm(manifest) {
  const pins = [];
  if (manifest.packageManager) {
    const match = /^pnpm@(\d+\.\d+\.\d+(?:-[\w.-]+)?)(?:\+sha(?:224|256|384|512)\.[\da-f]+)?$/i.exec(manifest.packageManager);
    if (!match) throw new Error(`Unsupported package manager declaration ${manifest.packageManager}; an exact pnpm version is required, without migration.`);
    pins.push(match[1]);
  }
  const engine = manifest.devEngines?.packageManager;
  if (engine) {
    if (engine.name !== 'pnpm' || !/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(engine.version ?? '')) throw new Error('Unsupported devEngines.packageManager declaration; preserve its policy and provision the declared tooling separately.');
    pins.push(engine.version);
  }
  if (new Set(pins).size > 1) throw new Error('Conflicting packageManager and devEngines.packageManager versions; preserve both declarations and resolve their policy explicitly.');
  return pins[0];
}
async function selectPnpm(root, manifest, runner, available) {
  const required = declaredPnpm(manifest);
  available.version ??= (await invoke(runner, available.command, [...available.prefix, '--version'], root, 'pnpm-version')).trim();
  if (!required || available.version === required) return available;
  available.selections ??= new Map();
  if (available.selections.has(required)) return available.selections.get(required);
  // pnpm documents this exact tool cache layout at pnpm.io/global-virtual-store.
  // Inspect only the requested version below the reported store, never homes/ancestors.
  available.store ??= (await invoke(runner, available.command, [...available.prefix, 'store', 'path'], root, 'pnpm-store-path')).trim();
  if (!path.isAbsolute(available.store)) throw new Error('Installed pnpm did not report an absolute store path; exact-version discovery is blocked.');
  const dependencyStore = await realpath(available.store);
  // `pnpm with` uses a separate package-manager store in the same pnpm-owned
  // home as the default store. Inspect only these exact version directories.
  const stores = [dependencyStore];
  if (path.basename(path.dirname(dependencyStore)) === 'store') {
    const toolStore = path.join(path.dirname(path.dirname(dependencyStore)), 'package-manager-store', path.basename(dependencyStore));
    if (await exists(toolStore)) stores.unshift(await realpath(toolStore));
  }
  const inspected = [];
  for (const store of stores) {
    for (const packageName of ['pnpm', '@pnpm/exe']) {
      const versionDirectory = path.join(store, 'links', packageName.startsWith('@') ? packageName : `@/${packageName}`, required);
      inspected.push(slash(versionDirectory));
      await safePath(store, versionDirectory);
      if (!(await exists(versionDirectory))) continue;
    for (const entry of (await readdir(versionDirectory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      const directory = path.join(versionDirectory, entry.name, 'node_modules', packageName);
      const file = path.join(directory, 'package.json');
      if (!(await exists(file))) continue;
      await ordinaryFile(store, file);
      const cached = await json(file);
      if (cached.name !== packageName || cached.version !== required) continue;
      // Cached launchers may bootstrap missing native payloads. Execute only
      // an already-materialized native binary, including pnpm 10's @pnpm/exe.
      const candidates = [[path.join(directory, process.platform === 'win32' ? 'pnpm.exe' : 'pnpm'), []]];
      for (const [command, prefix] of candidates) {
        const executable = prefix[0] ?? command;
        if (!(await exists(executable))) continue;
        await ordinaryFile(store, executable);
        // Modern pnpm's JS wrappers can fetch a native payload; do not run those.
        if (!prefix.length) {
          const handle = await open(executable, 'r');
          const header = Buffer.alloc(4);
          try { await handle.read(header, 0, header.length, 0); } finally { await handle.close(); }
          const magic = header.toString('hex');
          const native = process.platform === 'win32' ? header.subarray(0, 2).toString() === 'MZ' : ['7f454c46', 'feedface', 'feedfacf', 'cefaedfe', 'cffaedfe', 'cafebabe', 'bebafeca'].includes(magic);
          if (!native) continue;
        }
        const version = (await invoke(runner, command, [...prefix, '--version'], root, 'pnpm-version')).trim();
        if (version !== required) continue;
        const selected = { command, prefix, version };
        available.selections.set(required, selected);
        return selected;
      }
    }
  }
  }
  throw new Error(`Missing offline prerequisite pnpm@${required}; available pnpm is ${available.version}. No installed exact executable found in ${inspected.join(', ')}. Provision that exact version separately or supply an already-installed pnpmCommand; no download, version bypass, or manifest change attempted.`);
}
async function buildKit(root, kit, runner) {
  const design = path.join(kit, 'packages/oriz-design');
  const shell = path.join(kit, 'packages/oriz-shell');
  const compiler = path.join(kit, 'node_modules/typescript/bin/tsc');
  for (const file of [path.join(design, 'scripts/build-static.mjs'), compiler]) {
    await safePath(root, file);
    if (!(await exists(file))) throw new Error(`Missing installed build prerequisite: ${file}; provision Kit's locked dependencies separately.`);
  }
  for (const name of ['tailwindcss', 'tw-animate-css']) {
    const file = path.join(design, 'node_modules', name, 'package.json');
    await safePath(root, file);
    if (!(await exists(file))) throw new Error(`Missing installed build prerequisite: ${file}; provision Kit's locked dependencies separately.`);
  }
  for (const directory of [path.join(design, 'dist'), path.join(shell, 'dist')]) {
    await safePath(root, directory);
    if (await exists(directory) && (await lstat(directory)).isSymbolicLink()) throw new Error(`Generated output must not be a symlink: ${directory}`);
  }
  // The design builder writes this file directly; validating only dist is insufficient.
  const staticCss = path.join(design, 'dist/static.css');
  await safePath(root, staticCss);
  if (await exists(staticCss)) await ordinaryFile(root, staticCss);
  const dist = path.join(shell, 'dist');
  // Compile into a fresh tree: cleaning live dist leaves linked dev servers with
  // cached missing-module errors. Publish complete files, then prune old output.
  if (await exists(dist)) await filesUnder(root, dist, new Set());
  const runtime = path.join(shell, '.runtime');
  await safePath(root, runtime);
  await mkdir(runtime, { recursive: true });
  const stage = await mkdtemp(path.join(runtime, 'sync-shell-'));
  try {
    await invoke(runner, process.execPath, ['scripts/build-static.mjs'], design, 'build-design');
    await invoke(runner, process.execPath, [compiler, '-p', 'tsconfig.build.json', '--outDir', stage], shell, 'build-shell');
    for (const directory of [stage, dist]) {
      await safePath(root, directory);
      if (await exists(directory) && (await lstat(directory)).isSymbolicLink()) throw new Error(`Generated output must not be a symlink: ${directory}`);
    }
    const emitted = await filesUnder(root, stage, new Set());
    const previous = await exists(dist) ? await filesUnder(root, dist, new Set()) : new Map();
    for (const [file, digest] of emitted) {
      if (previous.get(file) !== digest) await atomicWrite(root, path.join(dist, file), await readFile(path.join(stage, file)));
    }
    for (const file of previous.keys()) {
      if (!emitted.has(file)) {
        const obsolete = path.join(dist, file);
        await ordinaryFile(root, obsolete);
        await rm(obsolete);
      }
    }
  } finally {
    await safePath(root, stage);
    await rm(stage, { recursive: true, force: true });
  }
}
async function inspectPackage(root, consumer, name, spec, canonical, expected) {
  const row = { name: `@chirag127/${name}`, spec, status: 'unsupported', detail: '' };
  const kitWorkspace = consumer === path.join(root, KIT, 'site') && spec === 'workspace:*';
  if (!kitWorkspace && (typeof spec !== 'string' || !/^(link|file):/.test(spec))) { row.detail = 'Pinned/registry dependency is not enrolled; no migration performed.'; return row; }
  const declared = kitWorkspace ? canonical : path.resolve(consumer, spec.slice(spec.indexOf(':') + 1));
  await safePath(root, declared);
  if (!(await exists(declared)) || await realpath(declared) !== await realpath(canonical)) { row.detail = 'Alternate local package is not canonical Kit; no migration performed.'; return row; }
  const installed = path.join(consumer, 'node_modules', '@chirag127', name);
  await safePath(root, path.dirname(installed));
  if (!(await exists(installed))) { row.status = 'missing'; row.detail = `Missing ${slash(path.relative(root, installed))}; run --apply with offline prerequisites installed.`; return row; }
  let resolved;
  try { resolved = await realpath(installed); } catch (error) {
    if (error.code !== 'ENOENT' || !(await lstat(installed)).isSymbolicLink()) throw error;
    const target = path.resolve(path.dirname(installed), await readlink(installed));
    if (!inside(root, target)) throw new Error(`Dangling installed symlink escapes owned root: ${installed}`);
    row.status = 'missing';
    row.detail = `Dangling installed package link ${slash(path.relative(root, installed))} -> ${slash(path.relative(root, target))}; run --apply with the governing frozen lock, workspace policy, exact manager and offline cache provisioned.`;
    return row;
  }
  if (!inside(root, resolved)) throw new Error(`Symlink escapes owned root: ${installed}`);
  if (resolved === await realpath(canonical)) { row.status = 'linked'; row.detail = 'Direct canonical link; no install required.'; return row; }
  if (kitWorkspace || spec.startsWith('link:')) { row.status = 'stale'; row.detail = 'Declared link is not installed as a canonical direct link; run --apply for a frozen manager repair.'; return row; }
  const actual = await filesUnder(root, installed, new Set(['node_modules', '.git']));
  const differing = [...new Set([...expected.keys(), ...actual.keys()])].filter((file) => expected.get(file) !== actual.get(file));
  row.status = differing.length ? 'stale' : 'current';
  row.detail = differing.length ? `Snapshot differs: ${differing.join(', ')}` : `All ${expected.size} shipped/exported files match.`;
  return row;
}
async function installedNpm() {
  const directories = new Set([path.dirname(process.execPath), ...(process.env.PATH ?? '').split(path.delimiter)]);
  for (const directory of directories) {
    if (!directory) continue;
    const cli = path.join(directory, 'node_modules/npm/bin/npm-cli.js');
    if (await exists(cli)) return { command: process.execPath, prefix: [cli] };
    const bin = path.join(directory, 'npm');
    if (process.platform !== 'win32' && await exists(bin)) {
      const resolved = await realpath(bin);
      if (resolved.endsWith(`${path.sep}npm-cli.js`)) return { command: process.execPath, prefix: [resolved] };
    }
  }
  throw new Error('Missing installed npm CLI; provision the consumer-required npm separately. Kit sync never downloads tooling.');
}
function explicitManager(manifest) {
  const names = [];
  if (manifest.packageManager) names.push(manifest.packageManager.split('@')[0]);
  if (manifest.devEngines?.packageManager) names.push(manifest.devEngines.packageManager.name);
  if (new Set(names).size > 1) throw new Error('Conflicting packageManager and devEngines.packageManager ownership; preserve declarations and reconcile explicitly.');
  if (names.length && !['pnpm', 'npm'].includes(names[0])) throw new Error(`Unsupported declared package manager ${names[0]}; no migration attempted.`);
  return names[0];
}
async function governingWorkspace(root, consumer) {
  for (let directory = consumer; inside(root, directory); directory = path.dirname(directory)) {
    const yaml = path.join(directory, 'pnpm-workspace.yaml');
    if (await exists(yaml)) { await ordinaryFile(root, yaml); return directory; }
    if (directory === root) break;
  }
}
async function managerFor(root, consumer, manifest) {
  const declared = explicitManager(manifest);
  if (declared) return declared;
  const workspace = await governingWorkspace(root, consumer);
  if (workspace && workspace !== consumer && await exists(path.join(workspace, 'package.json'))) {
    await ordinaryFile(root, path.join(workspace, 'package.json'));
    const inherited = explicitManager(await json(path.join(workspace, 'package.json')));
    if (inherited) return inherited;
  }
  const npm = await exists(path.join(consumer, 'package-lock.json')) || await exists(path.join(consumer, 'npm-shrinkwrap.json'));
  const pnpm = await exists(path.join(consumer, 'pnpm-lock.yaml'));
  if (npm && pnpm) throw new Error('Ambiguous lock ownership without a declared package manager; preserve both locks and select the intended manager explicitly.');
  return npm ? 'npm' : 'pnpm';
}
async function protectedConfiguration(root, directories) {
  const entries = [];
  for (const directory of new Set(directories)) {
    for (const name of ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'package-lock.json', 'npm-shrinkwrap.json', '.npmrc', 'yarn.lock']) {
      const file = path.join(directory, name);
      if (await exists(file)) { await ordinaryFile(root, file); entries.push([file, hash(await readFile(file))]); }
      else entries.push([file, null]);
    }
  }
  return JSON.stringify(entries);
}
function hasImporter(text, importer) {
  let importers = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^importers:\s*$/.test(line)) { importers = true; continue; }
    if (/^\S/.test(line)) importers = false;
    if (!importers) continue;
    const match = /^  (?:'((?:[^']|'')*)'|"([^"\\]*)"|([^'"].*?)):\s*(?:\{\})?\s*$/.exec(line);
    if (match && (match[1]?.replaceAll("''", "'") ?? match[2] ?? match[3]) === importer) return true;
  }
  return false;
}
async function npmPolicy(root, consumer, manifest) {
  const npmLocks = [];
  for (const name of ['package-lock.json', 'npm-shrinkwrap.json']) if (await exists(path.join(consumer, name))) npmLocks.push(name);
  if (npmLocks.length !== 1 || (!explicitManager(manifest) && (await exists(path.join(consumer, 'pnpm-lock.yaml')) || await exists(path.join(consumer, 'yarn.lock'))))) throw new Error('Ambiguous npm lock ownership; preserve all locks and reconcile the intended manager explicitly before sync.');
  const pins = [];
  if (manifest.packageManager) {
    const match = /^npm@(\d+\.\d+\.\d+(?:-[\w.-]+)?)(?:\+sha(?:224|256|384|512)\.[\da-f]+)?$/i.exec(manifest.packageManager);
    if (!match) throw new Error(`npm lock conflicts with packageManager ${manifest.packageManager}; no migration attempted.`);
    pins.push(match[1]);
  }
  if (manifest.devEngines?.packageManager) {
    const engine = manifest.devEngines.packageManager;
    if (engine.name !== 'npm' || !/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(engine.version ?? '')) throw new Error('Unsupported npm devEngines.packageManager policy; an exact installed version is required.');
    pins.push(engine.version);
  }
  if (new Set(pins).size > 1) throw new Error('Conflicting npm package-manager pins; preserve and reconcile them explicitly.');
  for (let directory = consumer; inside(root, directory); directory = path.dirname(directory)) {
    if (await exists(path.join(directory, 'pnpm-workspace.yaml'))) throw new Error('npm consumer has a potentially governing pnpm workspace; safe isolated manager ownership is ambiguous.');
    const file = path.join(directory, 'package.json');
    if (await exists(file)) {
      await ordinaryFile(root, file);
      if ((await json(file)).workspaces) throw new Error(`npm workspace at ${slash(path.relative(root, directory))} requires a separately scoped workspace refresh; no workspace policy bypass attempted.`);
    }
    if (directory === root) break;
  }
  return { lock: npmLocks[0], required: pins[0] };
}
async function refreshNpm(root, consumer, manifest, runner, npm, verify) {
  const runtime = path.join(consumer, '.runtime/oriz-kit-sync');
  await safePath(root, runtime);
  await mkdir(runtime, { recursive: true });
  const lockFile = path.join(runtime, 'active');
  const token = randomUUID();
  let handle;
  try { handle = await open(lockFile, 'wx'); } catch (error) {
    if (error.code === 'EEXIST') throw new Error(`Another npm sync transaction owns ${slash(path.relative(root, lockFile))}; wait for it or inspect its recovery receipt before retrying.`);
    throw error;
  }
  const transaction = path.join(runtime, token);
  const modules = path.join(consumer, 'node_modules');
  const backup = path.join(transaction, 'previous-node_modules');
  const failed = path.join(transaction, 'failed-node_modules');
  const display = (file) => slash(path.relative(root, file));
  const configurationDirectories = [];
  for (let directory = consumer; inside(root, directory); directory = path.dirname(directory)) {
    configurationDirectories.push(directory);
    if (directory === root) break;
  }
  const configuration = () => protectedConfiguration(root, configurationDirectories);
  let moved = false; let attempted = false; let original;
  let priorDisposition = 'not moved'; let replacementDisposition = 'not started'; let lockDisposition = 'held';
  const problems = [];
  const args = [...npm.prefix, 'ci', '--offline', '--ignore-scripts', '--no-audit', '--no-fund'];
  try {
    await handle.writeFile(token);
    // Derive policy only from a fresh manifest under this transaction's lock.
    const before = await configuration();
    await ordinaryFile(root, path.join(consumer, 'package.json'));
    const fresh = await json(path.join(consumer, 'package.json'));
    if (JSON.stringify(fresh) !== JSON.stringify(manifest)) throw new Error('Consumer manifest changed since discovery; no installation moved. Retry from fresh discovery.');
    const policy = await npmPolicy(root, consumer, fresh);
    if (before !== await configuration()) throw new Error('Consumer configuration changed while deriving npm policy; no installation moved.');
    npm.version ??= (await invoke(runner, npm.command, [...npm.prefix, '--version'], root, 'npm-version')).trim();
    if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(npm.version) || (policy.required && npm.version !== policy.required)) throw new Error(`Missing offline prerequisite npm@${policy.required ?? 'supported version'}; installed npm is ${npm.version || 'unknown'}. Supply the exact installed npmCommand; no download or version bypass attempted.`);
    const help = await invoke(runner, npm.command, [...npm.prefix, 'ci', '--help'], root, 'npm-help');
    if (!help.includes('--ignore-scripts')) throw new Error('Installed npm does not advertise script-disabled ci; refresh blocked.');
    await mkdir(transaction);
    await safePath(root, modules);
    if (before !== await configuration()) throw new Error('Consumer configuration changed before npm refresh; no installation moved.');
    if (await exists(modules)) {
      const info = await lstat(modules);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('npm node_modules must be an ordinary directory before reversible refresh.');
      await rename(modules, backup);
      moved = true; priorDisposition = 'retained at backup';
    }
    attempted = true; replacementDisposition = 'installation attempted';
    await invoke(runner, npm.command, args, consumer, 'refresh-npm');
    if (before !== await configuration()) throw new Error('Frozen npm refresh changed manifest/lock/configuration; changes preserved for review, never overwritten.');
    await verify();
    replacementDisposition = 'installed and verified';
  } catch (error) {
    original = error;
    // Each recovery operation is independent. A failed move must never mask
    // the original install/parity error or prevent closing the transaction.
    if (attempted) {
      try {
        if (await exists(modules)) {
          await safePath(root, modules);
          if (await exists(failed)) throw new Error('Replacement recovery destination already exists; left untouched.');
          await rename(modules, failed);
          replacementDisposition = 'retained at replacement recovery path';
        } else replacementDisposition = 'no replacement present';
      } catch (recoveryError) {
        replacementDisposition = 'could not retain replacement; inspect installation and recovery paths';
        problems.push(`Replacement recovery failed: ${errorText(recoveryError)}`);
      }
    }
    if (moved) {
      try {
        if (await exists(modules)) priorDisposition = 'retained at backup; competing node_modules left untouched';
        else {
          await safePath(root, backup);
          const info = await lstat(backup);
          if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Prior installation is no longer an ordinary backup directory; left untouched.');
          await rename(backup, modules);
          priorDisposition = 'Prior node_modules restored';
        }
      } catch (recoveryError) {
        priorDisposition = 'restore failed; inspect backup and installation paths';
        problems.push(`Prior installation recovery failed: ${errorText(recoveryError)}`);
      }
    }
  } finally {
    try { await handle.close(); } catch (error) { problems.push(`Transaction handle cleanup failed: ${errorText(error)}`); }
    try {
      if (!(await exists(lockFile))) lockDisposition = 'already absent';
      else {
        await ordinaryFile(root, lockFile);
        if (await readFile(lockFile, 'utf8') !== token) {
          lockDisposition = 'retained; ownership changed';
          problems.push('Transaction lock ownership changed; competing receipt left untouched.');
        } else { await rm(lockFile); lockDisposition = 'removed'; }
      }
    } catch (error) {
      lockDisposition = 'cleanup failed; inspect active receipt';
      problems.push(`Transaction lock cleanup failed: ${errorText(error)}`);
    }
  }
  const receipt = `Recovery: installation=${display(modules)}; backup=${display(backup)} (${priorDisposition}); replacement=${display(failed)} (${replacementDisposition}); active=${display(lockFile)} (${lockDisposition}).`;
  if (original || problems.length) throw new Error(`${original ? errorText(original) : 'npm refresh completed but transaction cleanup failed'}. ${problems.join(' ')} ${receipt} Preserve native npm lock/configuration; provision missing offline cache or reconcile lock drift separately. No policy bypass attempted.`);
  return `npm@${npm.version} ${args.slice(npm.prefix.length).join(' ')}; ${receipt}`;
}
async function refresh(root, consumer, manifest, runner, pnpm) {
  const workspace = await governingWorkspace(root, consumer);
  const owner = workspace ?? consumer;
  const member = workspace && workspace !== consumer;
  const localLock = path.join(consumer, 'pnpm-lock.yaml');
  const sharedLock = path.join(owner, 'pnpm-lock.yaml');
  if (member && await exists(localLock) && await exists(sharedLock)) throw new Error('Ambiguous local and shared pnpm locks; preserve workspace policy and reconcile lock ownership explicitly.');
  const lock = member && await exists(sharedLock) ? sharedLock : localLock;
  if (!(await exists(lock))) throw new Error(`Missing offline prerequisite ${slash(path.relative(root, lock))}; supply the governing frozen lock separately. An unrelated ancestor lock must not be substituted.`);
  await ordinaryFile(root, lock);
  const before = await protectedConfiguration(root, [consumer, owner]);
  let ownerManifest = manifest;
  if (member) {
    await ordinaryFile(root, path.join(owner, 'package.json'));
    ownerManifest = await json(path.join(owner, 'package.json'));
    const consumerPin = declaredPnpm(manifest);
    const ownerPin = declaredPnpm(ownerManifest);
    if (consumerPin && ownerPin && consumerPin !== ownerPin) throw new Error('Consumer and governing pnpm workspace declare conflicting exact versions; preserve both policies and reconcile explicitly.');
    if (consumerPin) ownerManifest = manifest;
  }
  pnpm = await selectPnpm(root, ownerManifest, runner, pnpm);
  const version = pnpm.version;
  if (!/^(10|12)\./.test(version)) throw new Error(`Installed exact pnpm ${version || '(unknown)'} is unsupported by this offline invocation; only verified pnpm 10/12 flags are supported. Preserve the consumer's declared version and refresh separately; no version-policy bypass attempted.`);
  const versionPolicy = version.startsWith('10.')
    ? ['--config.manage-package-manager-versions=false', '--config.package-manager-strict-version=true']
    : ['--pm-on-fail=error'];
  const help = (await invoke(runner, pnpm.command, [...pnpm.prefix, 'install', '--help'], root, 'pnpm-help')).replaceAll('--[no-]', '--');
  for (const flag of ['--offline', '--frozen-lockfile', '--ignore-scripts']) if (!help.includes(flag)) throw new Error(`Installed pnpm does not advertise ${flag}; refresh blocked.`);
  const selection = [];
  if (member) {
    const relative = slash(path.relative(owner, consumer));
    if (!/^[\w./-]+$/.test(relative)) throw new Error('Workspace member path contains filter metacharacters; cannot select an exact importer safely.');
    const importer = lock === sharedLock ? relative : '.';
    if (!hasImporter(await readFile(lock, 'utf8'), importer)) throw new Error(`Governing frozen lock has no exact importer ${importer}; reconcile the member lock separately.`);
    selection.push('--filter', `./${relative}`, '--fail-if-no-match');
    const listed = JSON.parse(await invoke(runner, pnpm.command, [...pnpm.prefix, 'list', '--depth', '-1', '--json', '--lockfile-only', ...selection, ...versionPolicy], owner, 'pnpm-workspace-member'));
    if (!Array.isArray(listed) || listed.length !== 1 || typeof listed[0].path !== 'string' || path.resolve(listed[0].path) !== consumer) throw new Error('Governing workspace filter did not select exactly the requested consumer; no installation attempted.');
  }
  const args = [...pnpm.prefix, 'install', '--offline', '--frozen-lockfile', '--ignore-scripts', '--config.recursive-install=false', ...versionPolicy, ...selection, ...(!workspace ? ['--ignore-workspace'] : [])];
  if (before !== await protectedConfiguration(root, [consumer, owner])) throw new Error('Consumer/workspace configuration changed before frozen refresh; no installation attempted.');
  let failure;
  try { await invoke(runner, pnpm.command, args, member ? owner : consumer, 'refresh-snapshot'); } catch (error) { failure = error; }
  if (before !== await protectedConfiguration(root, [consumer, owner])) throw new Error('Frozen refresh changed manifest/lock/workspace configuration; stopped without restoring or relaxing it. Review the unexpected change.');
  if (failure) throw new Error(`${errorText(failure)}; preserve governing yaml/locks and provision missing offline cache or the exact declared pnpm version separately. No force/policy bypass attempted.`);
  return `pnpm@${version} (${pnpm.command}) ${args.slice(pnpm.prefix.length).join(' ')}${member ? `; governing workspace ${slash(path.relative(root, owner))}` : ''}`;
}

/**
 * syncKit({root, mode:'check'|'apply', targets:[], runner, pnpmCommand, npmCommand})
 * targets are exact root-relative consumer directories; [] discovers every future consumer.
 * Returns {ok, mode, build, consumers, static, issues}; check never runs commands or writes.
 * Manager command overrides name installed executables (npmCommand also accepts npm-cli.js).
 * runner is injectable for isolated tests; ordinary sync never provisions downloads.
 */
export async function syncKit({ root = ROOT, mode = 'check', targets = [], runner = runCommand, pnpmCommand, npmCommand } = {}) {
  if (!['check', 'apply'].includes(mode)) throw new Error(`Unknown sync mode: ${mode}`);
  root = await realpath(root);
  const kit = path.join(root, KIT);
  await safePath(root, kit);
  const result = { ok: true, mode, build: { status: 'current', detail: '' }, consumers: [], static: [], issues: [] };
  const fail = (message) => { result.ok = false; result.issues.push(message); };
  const discovered = await discover(root, kit, targets);
  const stateFile = path.join(root, 'node_modules/.cache/oriz-kit-sync/state.json');
  await safePath(root, stateFile);
  let source; let current; let state;
  try {
    source = await sourceFingerprint(root, kit);
    if (await exists(stateFile)) { await ordinaryFile(root, stateFile); state = await json(stateFile); }
    try { current = await artifacts(root, kit); } catch (error) { result.build.detail = errorText(error); }
    if (state?.version !== 1 || state.source !== source || !current || state.artifacts !== current.fingerprint) {
      result.build.status = 'build-needed';
      result.build.detail ||= 'Canonical source/artifacts do not match a previous successful sync build; run --apply.';
      if (mode === 'apply') {
        await buildKit(root, kit, runner);
        if (source !== await sourceFingerprint(root, kit)) throw new Error('Canonical Kit source changed during build; no successful fingerprint recorded. Retry after editing finishes.');
        current = await artifacts(root, kit);
        await atomicWrite(root, stateFile, `${JSON.stringify({ version: 1, source, artifacts: current.fingerprint }, null, 2)}\n`);
        result.build = { status: 'built', detail: 'Built canonical design and shell once using installed tooling; recorded content fingerprints.' };
      } else result.ok = false;
    }
  } catch (error) { result.build = { status: 'failed', detail: errorText(error) }; fail(result.build.detail); }
  let pnpm; let npm;
  for (const file of discovered.manifests) {
    const consumer = path.dirname(file);
    const row = { path: slash(path.relative(root, consumer)), status: 'current', packages: [], detail: '' };
    try {
      await ordinaryFile(root, file);
      const manifest = await json(file);
      const declarations = new Map();
      for (const section of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
        for (const name of PACKAGES) {
          const spec = manifest[section]?.[`@chirag127/${name}`];
          if (spec !== undefined) {
            if (declarations.has(name) && declarations.get(name) !== spec) throw new Error(`Conflicting ${name} declarations across dependency sections.`);
            declarations.set(name, spec);
          }
        }
      }
      if (!declarations.size) continue;
      const inspect = async () => {
        row.packages = [];
        for (const [name, spec] of declarations) row.packages.push(await inspectPackage(root, consumer, name, spec, path.join(kit, 'packages', name), current?.packages.get(name) ?? new Map()));
      };
      await inspect();
      const stale = row.packages.filter((pkg) => ['stale', 'missing'].includes(pkg.status));
      if (mode === 'apply' && stale.length && !['failed', 'build-needed'].includes(result.build.status)) {
        if (stale.some((pkg) => pkg.spec.startsWith('workspace:'))) throw new Error('Missing/incorrect canonical Kit workspace link: provision its own workspace installation separately.');
        if (row.packages.some((pkg) => pkg.status === 'unsupported')) throw new Error('Consumer mixes unsupported pins/alternate sources; no install performed. Resolve enrollment explicitly.');
        const verify = async () => {
          await inspect();
          if (row.packages.some((pkg) => !['linked', 'current'].includes(pkg.status))) throw new Error('Offline frozen install completed but shipped-file parity is still stale; no force, deletion, or node_modules copying attempted.');
        };
        if (await managerFor(root, consumer, manifest) === 'npm') {
          npm ??= npmCommand ? (/\.[cm]?js$/i.test(npmCommand) ? { command: process.execPath, prefix: [npmCommand] } : { command: npmCommand, prefix: [] }) : runner === runCommand ? await installedNpm() : { command: 'npm', prefix: [] };
          row.detail = await refreshNpm(root, consumer, manifest, runner, npm, verify);
        } else {
          pnpm ??= pnpmCommand ? { command: pnpmCommand, prefix: [] } : runner === runCommand ? await installedPnpm() : { command: 'pnpm', prefix: [] };
          row.detail = await refresh(root, consumer, manifest, runner, pnpm);
          await verify();
        }
        row.status = 'refreshed';
      }
      if (row.packages.some((pkg) => !['linked', 'current'].includes(pkg.status))) { row.status = 'needs-attention'; result.ok = false; }
      if (['failed', 'build-needed'].includes(result.build.status)) { row.status = 'blocked'; row.detail ||= 'Canonical build is required before freshness can be certified.'; result.ok = false; }
    } catch (error) { row.status = 'failed'; row.detail = errorText(error); result.ok = false; }
    result.consumers.push(row);
  }
  for (const file of discovered.statics) {
    const row = { path: slash(path.relative(root, file)), status: 'current', detail: '' };
    try {
      if (!(await exists(file))) throw new Error('Referenced adjacent CSS is missing; only existing maintained generated copies are enrolled. Restore the generated file explicitly.');
      await ordinaryFile(root, file);
      const bytes = await readFile(file);
      if (!bytes.toString('utf8').startsWith(MARKER)) { row.status = 'unsupported'; row.detail = 'Adjacent CSS is not a maintained generated copy; left untouched.'; result.ok = false; }
      else if (['failed', 'build-needed'].includes(result.build.status)) { row.status = 'blocked'; row.detail = 'Canonical build required before copying CSS.'; result.ok = false; }
      else {
        const css = path.join(kit, 'packages/oriz-design/dist/static.css');
        await ordinaryFile(root, css);
        const generated = await readFile(css);
        if (!generated.toString('utf8').startsWith(MARKER)) throw new Error('Canonical static CSS lacks the generated-file marker.');
        if (!bytes.equals(generated)) {
          row.status = 'stale'; row.detail = 'Generated bytes differ; run --apply.';
          if (mode === 'apply') { await atomicWrite(root, file, generated); row.status = 'refreshed'; row.detail = 'Copied canonical generated bytes atomically.'; }
          else result.ok = false;
        }
      }
    } catch (error) { row.status = 'failed'; row.detail = errorText(error); result.ok = false; }
    result.static.push(row);
  }
  return result;
}
async function cli(args) {
  let mode = 'check'; let selectedMode; const targets = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--help') { console.log('Usage: node scripts/sync-kit.mjs [--check | --apply] [--target <root-relative consumer dir>]...\nDefault: read-only check of all owned site/ and subs/ consumers. Targets do not recurse other consumers. Apply builds only canonical Kit, refreshes enrolled file snapshots offline, and updates opted-in maintained static CSS. Never builds/deploys apps.'); return; }
    if (args[i] === '--check' || args[i] === '--apply') {
      if (selectedMode && selectedMode !== args[i]) throw new Error('Choose only --check or --apply.');
      selectedMode = args[i]; mode = args[i].slice(2);
    } else if (args[i] === '--target' && args[i + 1] && !args[i + 1].startsWith('--')) targets.push(args[++i]);
    else throw new Error(`Unknown or incomplete argument: ${args[i]}`);
  }
  const result = await syncKit({ mode, targets });
  console.log(`KIT ${result.build.status}: ${result.build.detail}`);
  for (const consumer of result.consumers) {
    console.log(`${consumer.status.toUpperCase()} ${consumer.path}${consumer.detail ? `: ${consumer.detail}` : ''}`);
    for (const pkg of consumer.packages) console.log(`  ${pkg.status} ${pkg.name}: ${pkg.detail}`);
  }
  for (const row of result.static) console.log(`${row.status.toUpperCase()} ${row.path}: ${row.detail}`);
  for (const issue of result.issues) console.error(`FAIL ${issue}`);
  console.log(`${result.ok ? 'OK' : 'FAIL'} Kit ${mode}: ${result.consumers.length} consumers, ${result.static.length} static copies.`);
  process.exitCode = result.ok ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  cli(process.argv.slice(2)).catch((error) => { console.error(`FAIL ${errorText(error)}`); process.exitCode = 1; });
}
