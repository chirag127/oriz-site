// Central, offline-only propagation. No application build, deployment, or manifest migration.
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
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
async function buildKit(root, kit, runner) {
  const design = path.join(kit, 'packages/oriz-design');
  const shell = path.join(kit, 'packages/oriz-shell');
  const compiler = path.join(kit, 'node_modules/typescript/bin/tsc');
  for (const file of [path.join(design, 'scripts/build-static.mjs'), path.join(kit, 'scripts/clean.ts'), compiler]) {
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
  await invoke(runner, process.execPath, ['scripts/build-static.mjs'], design, 'build-design');
  await invoke(runner, process.execPath, ['../../scripts/clean.ts', 'dist'], shell, 'clean-shell');
  await invoke(runner, process.execPath, [compiler, '-p', 'tsconfig.build.json'], shell, 'build-shell');
}
async function inspectPackage(root, consumer, name, spec, canonical, expected) {
  const row = { name: `@chirag127/${name}`, spec, status: 'unsupported', detail: '' };
  const kitWorkspace = consumer === path.join(root, KIT, 'site') && spec === 'workspace:*';
  if (!kitWorkspace && (typeof spec !== 'string' || !/^(link|file):/.test(spec))) { row.detail = 'Pinned/registry dependency is not enrolled; no migration performed.'; return row; }
  const declared = kitWorkspace ? canonical : path.resolve(consumer, spec.slice(spec.indexOf(':') + 1));
  await safePath(root, declared);
  if (!(await exists(declared)) || await realpath(declared) !== await realpath(canonical)) { row.detail = 'Alternate local package is not canonical Kit; no migration performed.'; return row; }
  const installed = path.join(consumer, 'node_modules', '@chirag127', name);
  await safePath(root, installed);
  if (!(await exists(installed))) { row.status = 'missing'; row.detail = `Missing ${slash(path.relative(root, installed))}; run --apply with offline prerequisites installed.`; return row; }
  if (await realpath(installed) === await realpath(canonical)) { row.status = 'linked'; row.detail = 'Direct canonical link; no install required.'; return row; }
  if (kitWorkspace || spec.startsWith('link:')) { row.status = 'stale'; row.detail = 'Declared link is not installed as a canonical direct link; repair the local install separately.'; return row; }
  const actual = await filesUnder(root, installed, new Set(['node_modules', '.git']));
  const differing = [...new Set([...expected.keys(), ...actual.keys()])].filter((file) => expected.get(file) !== actual.get(file));
  row.status = differing.length ? 'stale' : 'current';
  row.detail = differing.length ? `Snapshot differs: ${differing.join(', ')}` : `All ${expected.size} shipped/exported files match.`;
  return row;
}
async function refresh(root, consumer, manifest, runner, pnpm) {
  const lock = path.join(consumer, 'pnpm-lock.yaml');
  const workspace = path.join(consumer, 'pnpm-workspace.yaml');
  if (!(await exists(lock))) throw new Error(`Missing offline prerequisite ${slash(path.relative(root, lock))}; supply the consumer-local frozen lock separately. An ancestor lock must not be substituted.`);
  const localWorkspace = await exists(workspace);
  if (!localWorkspace) {
    for (let directory = path.dirname(consumer); inside(root, directory); directory = path.dirname(directory)) {
      const ancestor = path.join(directory, 'pnpm-workspace.yaml');
      if (await exists(ancestor)) {
        await ordinaryFile(root, ancestor);
        throw new Error(`Ancestor workspace ${slash(path.relative(root, ancestor))} may govern this consumer; safe isolated refresh cannot be established. Preserve its policy and configure consumer-local workspace/lock explicitly, or refresh through that workspace separately. No --ignore-workspace bypass attempted.`);
      }
      if (directory === root) break;
    }
  }
  const protectedFiles = [lock, path.join(consumer, 'package.json'), ...(localWorkspace ? [workspace] : [])];
  for (const file of protectedFiles) await ordinaryFile(root, file);
  if (manifest.packageManager && !manifest.packageManager.startsWith('pnpm@')) throw new Error(`Unsupported package manager ${manifest.packageManager}; no automatic migration.`);
  const before = await Promise.all(protectedFiles.map((file) => readFile(file)));
  const version = (await invoke(runner, pnpm.command, [...pnpm.prefix, '--version'], root, 'pnpm-version')).trim();
  if (!/^12\./.test(version)) throw new Error(`Installed pnpm ${version || '(unknown)'} is unsupported; pnpm 12 offline flags are required.`);
  const help = await invoke(runner, pnpm.command, [...pnpm.prefix, 'install', '--help'], root, 'pnpm-help');
  for (const flag of ['--offline', '--frozen-lockfile', '--ignore-scripts']) if (!help.includes(flag)) throw new Error(`Installed pnpm does not advertise ${flag}; refresh blocked.`);
  // Preserve a consumer's yaml (including overrides). Truly standalone consumers
  // must not accidentally join an ancestor workspace or refresh another leaf.
  const args = [...pnpm.prefix, 'install', '--offline', '--frozen-lockfile', '--ignore-scripts', '--config.recursive-install=false', '--pm-on-fail=error', ...(!localWorkspace ? ['--ignore-workspace'] : [])];
  let failure;
  try { await invoke(runner, pnpm.command, args, consumer, 'refresh-snapshot'); } catch (error) { failure = error; }
  const after = await Promise.all(protectedFiles.map((file) => readFile(file)));
  if (before.some((bytes, index) => !bytes.equals(after[index])) || (!localWorkspace && await exists(workspace))) throw new Error('Frozen refresh changed manifest/lock/workspace configuration; stopped without restoring or relaxing it. Review the unexpected change.');
  if (failure) throw new Error(`${errorText(failure)}; preserve the local yaml/lock and provision missing offline cache or the exact declared pnpm version separately. No force/policy bypass attempted.`);
  return `pnpm ${args.slice(pnpm.prefix.length).join(' ')}`;
}

/**
 * syncKit({root, mode:'check'|'apply', targets:[], runner, pnpmCommand})
 * targets are exact root-relative consumer directories; [] discovers every future consumer.
 * Returns {ok, mode, build, consumers, static, issues}; check never runs commands or writes.
 * pnpmCommand is an installed executable override; runner is injectable for isolated tests.
 */
export async function syncKit({ root = ROOT, mode = 'check', targets = [], runner = runCommand, pnpmCommand } = {}) {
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
  let pnpm;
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
        if (stale.some((pkg) => pkg.spec.startsWith('link:') || pkg.spec.startsWith('workspace:'))) throw new Error('Missing/incorrect direct link: provision the local link separately; snapshots alone are automatically refreshed.');
        if (row.packages.some((pkg) => pkg.status === 'unsupported')) throw new Error('Consumer mixes unsupported pins/alternate sources; no install performed. Resolve enrollment explicitly.');
        pnpm ??= pnpmCommand ? { command: pnpmCommand, prefix: [] } : runner === runCommand ? await installedPnpm() : { command: 'pnpm', prefix: [] };
        row.detail = await refresh(root, consumer, manifest, runner, pnpm);
        await inspect();
        if (row.packages.some((pkg) => ['stale', 'missing'].includes(pkg.status))) throw new Error('Offline frozen install completed but shipped-file parity is still stale; no force, deletion, or node_modules copying attempted.');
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
