import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rename, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runCommand, syncKit } from './sync-kit.mjs';

const KIT = 'subs/oriz-misc/subs/oriz-kit';
const MARKER = '/* Generated from @chirag127/oriz-design/src/static.css; do not edit vendor copies. */';
const names = ['oriz-design', 'oriz-shell'];
const normalized = (file) => file.split(path.sep).join('/');
async function put(file, contents) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, contents);
}
async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'oriz-sync-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const kit = path.join(root, KIT);
  const pkg = (name) => path.join(kit, 'packages', name);
  await put(path.join(kit, 'package.json'), JSON.stringify({ private: true, packageManager: 'pnpm@12.28.0' }));
  await put(path.join(kit, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0\n');
  await put(path.join(kit, 'pnpm-workspace.yaml'), 'packages:\n  - packages/*\n');
  await put(path.join(kit, 'scripts/clean.ts'), '// Fixture clean entrypoint\n');
  await put(path.join(kit, 'tsconfig.base.json'), '{}\n');
  await put(path.join(kit, 'node_modules/typescript/bin/tsc'), '// Fixture compiler\n');
  for (const name of names) {
    await put(path.join(pkg(name), 'package.json'), JSON.stringify({
      name: `@chirag127/${name}`, version: '0.1.0', type: 'module',
      files: name === 'oriz-design' ? ['src', 'dist/static.css', 'README.md'] : ['src/astro', 'src/shell', 'dist', 'shell.css', 'README.md'],
      exports: name === 'oriz-design'
        ? { './globals.css': './src/globals.css', './static.css': './dist/static.css', './package.json': './package.json' }
        : { '.': './dist/index.js', './client': './dist/client.js', './ui/*': './dist/ui/*.js', './BaseLayout.astro': './src/astro/BaseLayout.astro', './shell.css': './shell.css' },
    }));
    await put(path.join(pkg(name), 'README.md'), `${name}\n`);
  }
  await put(path.join(pkg('oriz-design'), 'src/globals.css'), ':root { --primary: red; }\n');
  await put(path.join(pkg('oriz-design'), 'src/static.css'), '@import "./globals.css";\n');
  await put(path.join(pkg('oriz-design'), 'scripts/build-static.mjs'), '// Fixture build entrypoint\n');
  for (const name of ['tailwindcss', 'tw-animate-css']) await put(path.join(pkg('oriz-design'), 'node_modules', name, 'package.json'), '{}\n');
  await put(path.join(pkg('oriz-shell'), 'src/astro/BaseLayout.astro'), '<html><slot /></html>\n');
  await put(path.join(pkg('oriz-shell'), 'src/shell/client.ts'), 'export const theme = "current";\n');
  await put(path.join(pkg('oriz-shell'), 'src/ui/button.tsx'), 'export const button = "destructive";\n');
  await put(path.join(pkg('oriz-shell'), 'shell.css'), '.shell { display: grid; }\n');
  await put(path.join(pkg('oriz-shell'), 'tsconfig.build.json'), '{}\n');
  const calls = [];
  let failure;
  let refreshEffect = true;
  let afterRefresh;
  let pnpmVersion = '12.28.0';
  let members = [];
  const cachedVersions = new Map();
  const store = path.join(root, 'tool-store');
  await mkdir(store);
  async function snapshot(directory) {
    const manifest = JSON.parse(await readFile(path.join(directory, 'package.json'), 'utf8'));
    for (const name of names) {
      const installed = path.join(directory, 'node_modules/@chirag127', name);
      await rm(installed, { recursive: true, force: true });
      if (manifest.dependencies?.[`@chirag127/${name}`]?.startsWith('link:')) {
        await mkdir(path.dirname(installed), { recursive: true });
        await symlink(pkg(name), installed, 'junction');
        continue;
      }
      const files = name === 'oriz-design'
        ? ['package.json', 'README.md', 'src/globals.css', 'src/static.css', 'dist/static.css']
        : ['package.json', 'README.md', 'src/astro/BaseLayout.astro', 'src/shell/client.ts', 'shell.css', 'dist/index.js', 'dist/client.js', 'dist/ui/button.js'];
      // Simulate the package manager's packaged installation, not a copied node_modules tree.
      for (const file of files) await put(path.join(installed, file), await readFile(path.join(pkg(name), file)));
    }
  }
  const runner = async (command, args, options) => {
    calls.push({ command, args, ...options });
    if (failure?.purpose === options.purpose) return { code: 1, stdout: '', stderr: failure.message };
    if (options.purpose === 'npm-version') return { code: 0, stdout: '11.21.3\n', stderr: '' };
    if (options.purpose === 'npm-help') return { code: 0, stdout: '--ignore-scripts --no-audit --no-fund', stderr: '' };
    if (options.purpose === 'pnpm-version') return { code: 0, stdout: `${cachedVersions.get(command) ?? cachedVersions.get(args[0]) ?? pnpmVersion}\n`, stderr: '' };
    if (options.purpose === 'pnpm-store-path') return { code: 0, stdout: `${store}\n`, stderr: '' };
    if (options.purpose === 'pnpm-workspace-member') return { code: 0, stdout: JSON.stringify(members.map((file) => ({ path: file }))), stderr: '' };
    if (options.purpose === 'pnpm-help') return { code: 0, stdout: '--offline --[no-]frozen-lockfile --ignore-scripts', stderr: '' };
    if (options.purpose === 'build-design') await put(path.join(pkg('oriz-design'), 'dist/static.css'), `${MARKER}\n${await readFile(path.join(pkg('oriz-design'), 'src/globals.css'), 'utf8')}`);
    if (options.purpose === 'build-shell') {
      const outDir = args.indexOf('--outDir');
      const output = outDir < 0 ? path.join(pkg('oriz-shell'), 'dist') : args[outDir + 1];
      await put(path.join(output, 'index.js'), 'export const shell = true;\n');
      await put(path.join(output, 'client.js'), await readFile(path.join(pkg('oriz-shell'), 'src/shell/client.ts')));
      await put(path.join(output, 'ui/button.js'), await readFile(path.join(pkg('oriz-shell'), 'src/ui/button.tsx')));
    }
    if (options.purpose === 'refresh-snapshot' || options.purpose === 'refresh-npm') {
      const selected = args.indexOf('--filter');
      const directory = selected < 0 ? options.cwd : path.resolve(options.cwd, args[selected + 1]);
      if (refreshEffect) await snapshot(directory);
      await afterRefresh?.(options.cwd);
    }
    return { code: 0, stdout: '', stderr: '' };
  };
  async function consumer(relative, protocol = 'link', overrides = {}) {
    const directory = path.join(root, relative);
    const dependencies = Object.fromEntries(names.map((name) => [`@chirag127/${name}`, `${protocol}:${normalized(path.relative(directory, pkg(name)))}`]));
    await put(path.join(directory, 'package.json'), JSON.stringify({ name: relative.replaceAll('/', '-'), private: true, packageManager: 'pnpm@12.28.0', dependencies: { ...dependencies, ...overrides } }));
    await put(path.join(directory, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0\n');
    await put(path.join(directory, 'pnpm-workspace.yaml'), 'overrides:\n  "@chirag127/oz-ai": "file:./vendor/local.tgz"\nallowBuilds:\n  esbuild: true\n');
    if (protocol === 'link') {
      await mkdir(path.join(directory, 'node_modules/@chirag127'), { recursive: true });
      for (const name of names) await symlink(pkg(name), path.join(directory, 'node_modules/@chirag127', name), 'junction');
    }
    return directory;
  }
  const run = (options = {}) => syncKit({ root, runner, ...options });
  return { root, kit, pkg, calls, runner, run, consumer, snapshot,
    pnpmVersion: (version) => { pnpmVersion = version; },
    members: (paths) => { members = paths; },
    cachedPnpm: async (version, packageName = 'pnpm', native = true) => {
      const directory = path.join(store, 'links', packageName.startsWith('@') ? packageName : `@/${packageName}`, version, 'fixture-hash/node_modules', packageName);
      await put(path.join(directory, 'package.json'), JSON.stringify({ name: packageName, version }));
      const executable = path.join(directory, native ? (process.platform === 'win32' ? 'pnpm.exe' : 'pnpm') : 'bin/pnpm.cjs');
      // These headers are inspected by sync; the injected runner never executes them.
      await put(executable, native ? Buffer.from(process.platform === 'win32' ? [0x4d, 0x5a, 0, 0] : [0x7f, 0x45, 0x4c, 0x46]) : '// Bootstrap launcher: must never execute.\n');
      cachedVersions.set(executable, version);
      return executable;
    },
    fail: (purpose, message) => { failure = { purpose, message }; },
    noRefresh: () => { refreshEffect = false; },
    afterRefresh: (fn) => { afterRefresh = fn; },
  };
}
async function tree(directory) {
  const found = {};
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) await walk(file);
      else found[normalized(path.relative(directory, file))] = { bytes: (await readFile(file)).toString('base64'), mtime: (await stat(file)).mtimeMs };
    }
  }
  await walk(directory);
  return found;
}
const refreshCalls = (f) => f.calls.filter((call) => call.purpose === 'refresh-snapshot');

test('linked packages become fresh after one canonical build and never install', async (t) => {
  const f = await fixture(t);
  await f.consumer('site');
  await f.consumer('subs/family/subs/nested/site');
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, true);
  assert.equal(result.build.status, 'built');
  assert.deepEqual(result.consumers.map((row) => row.packages.map((pkg) => pkg.status)), [['linked', 'linked'], ['linked', 'linked']]);
  assert.equal(f.calls.filter((call) => call.purpose === 'build-design').length, 1);
  assert.equal(f.calls.filter((call) => call.purpose === 'build-shell').length, 1);
  assert.equal(refreshCalls(f).length, 0);
  assert.equal((await f.run()).ok, true);
});

test('stale packaged sources and dist refresh offline then have complete parity', async (t) => {
  const f = await fixture(t);
  const directory = await f.consumer('subs/cards/site', 'file');
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, true);
  assert.equal(result.consumers[0].status, 'refreshed');
  await put(path.join(directory, 'node_modules/@chirag127/oriz-shell/src/astro/BaseLayout.astro'), '<html>obsolete</html>');
  await put(path.join(directory, 'node_modules/@chirag127/oriz-shell/dist/client.js'), 'obsolete client');
  await put(path.join(directory, 'node_modules/@chirag127/oriz-shell/dist/removed.js'), 'removed export');
  const stale = await f.run();
  assert.equal(stale.ok, false);
  assert.match(stale.consumers[0].packages[1].detail, /src\/astro\/BaseLayout\.astro/);
  assert.match(stale.consumers[0].packages[1].detail, /dist\/client\.js/);
  assert.match(stale.consumers[0].packages[1].detail, /dist\/removed\.js/);
  const lock = await readFile(path.join(directory, 'pnpm-lock.yaml'));
  const yaml = await readFile(path.join(directory, 'pnpm-workspace.yaml'));
  assert.equal((await f.run({ mode: 'apply' })).ok, true);
  assert.equal((await f.run()).ok, true);
  const call = refreshCalls(f).at(-1);
  assert.equal(call.cwd, directory);
  assert.deepEqual(call.args, ['install', '--offline', '--frozen-lockfile', '--ignore-scripts', '--config.recursive-install=false', '--pm-on-fail=error']);
  assert.equal(call.env.PNPM_CONFIG_PM_ON_FAIL, 'error');
  assert.equal(call.env.COREPACK_ENABLE_NETWORK, '0');
  assert.deepEqual(await readFile(path.join(directory, 'pnpm-lock.yaml')), lock);
  assert.deepEqual(await readFile(path.join(directory, 'pnpm-workspace.yaml')), yaml);
});

test('default discovery finds future consumers and skips generated trees and canonical tooling', async (t) => {
  const f = await fixture(t);
  await f.consumer('site');
  assert.equal((await f.run({ mode: 'apply' })).ok, true);
  await f.consumer('subs/new-family/subs/new-product/site/second');
  for (const skipped of ['node_modules', '.git', 'dist', 'out', '.astro', '.runtime', '.playwright-cli', 'vendor']) {
    await put(path.join(f.root, 'subs/new-family', skipped, 'package.json'), '{invalid JSON');
  }
  await put(path.join(f.kit, 'examples/ignored/package.json'), '{invalid JSON');
  const result = await f.run();
  assert.equal(result.ok, true);
  assert.deepEqual(result.consumers.map((row) => row.path), ['site', 'subs/new-family/subs/new-product/site/second']);
});

test('targeted mode never installs or recurses into other leaves', async (t) => {
  const f = await fixture(t);
  await f.consumer('subs/selected/site');
  const other = await f.consumer('subs/other/site', 'file');
  await f.consumer('subs/selected/site/independent', 'file');
  await f.consumer('subs/selected/site/subs/nested/site', 'file');
  const before = await tree(other);
  const result = await f.run({ mode: 'apply', targets: ['subs/selected/site', 'subs/selected/site'] });
  assert.equal(result.ok, true);
  assert.deepEqual(result.consumers.map((row) => row.path), ['subs/selected/site']);
  assert.equal(refreshCalls(f).length, 0);
  assert.deepEqual(await tree(other), before);
});

test('opted-in maintained static CSS refreshes safely while arbitrary CSS remains untouched', async (t) => {
  const f = await fixture(t);
  await f.consumer('site');
  const info = path.join(f.root, 'subs/new-site/gh-info');
  await put(path.join(info, 'index.html'), '<html class="oriz-static"><link rel="stylesheet" href="./oriz-design.css"></html>');
  await put(path.join(info, 'oriz-design.css'), `${MARKER}\nold CSS`);
  const arbitrary = path.join(f.root, 'subs/custom/info');
  await put(path.join(arbitrary, 'index.html'), '<body class="oriz-static"><link href="oriz-design.css" rel="stylesheet"></body>');
  await put(path.join(arbitrary, 'oriz-design.css'), '/* hand maintained */ body { color: purple; }');
  const ignored = path.join(f.root, 'subs/ignored/info');
  await put(path.join(ignored, 'index.html'), '<html><!-- class="oriz-static" --><link rel="stylesheet" href="oriz-design.css"></html>');
  await put(path.join(ignored, 'oriz-design.css'), `${MARKER}\nuntouched`);
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, false);
  assert.equal(result.static.find((row) => row.path.includes('new-site')).status, 'refreshed');
  assert.equal(result.static.find((row) => row.path.includes('custom')).status, 'unsupported');
  assert.equal(result.static.length, 2);
  assert.deepEqual(await readFile(path.join(info, 'oriz-design.css')), await readFile(path.join(f.pkg('oriz-design'), 'dist/static.css')));
  assert.equal(await readFile(path.join(arbitrary, 'oriz-design.css'), 'utf8'), '/* hand maintained */ body { color: purple; }');
  assert.equal(await readFile(path.join(ignored, 'oriz-design.css'), 'utf8'), `${MARKER}\nuntouched`);
  await put(path.join(info, 'oriz-design.css'), `${MARKER}\nstale again`);
  assert.equal((await f.run()).static.find((row) => row.path.includes('new-site')).status, 'stale');
});

test('check is strictly read-only even without build state, missing artifacts and stale snapshots', async (t) => {
  const f = await fixture(t);
  await f.consumer('site', 'file');
  const before = await tree(f.root);
  const result = await f.run();
  assert.equal(result.ok, false);
  assert.equal(result.build.status, 'build-needed');
  assert.equal(f.calls.length, 0);
  assert.deepEqual(await tree(f.root), before);
});

test('unchanged apply is idempotent and mtime-only changes do not rebuild', async (t) => {
  const f = await fixture(t);
  await f.consumer('site', 'file');
  assert.equal((await f.run({ mode: 'apply' })).ok, true);
  const source = path.join(f.pkg('oriz-design'), 'src/globals.css');
  await utimes(source, new Date(2000), new Date(2000));
  const before = await tree(f.root);
  f.calls.length = 0;
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, true);
  assert.equal(result.build.status, 'current');
  assert.equal(f.calls.length, 0);
  assert.deepEqual(await tree(f.root), before);
});

test('source and client/button changes rebuild once and propagate snapshot and static bytes', async (t) => {
  const f = await fixture(t);
  const directory = await f.consumer('subs/product/site', 'file');
  const info = path.join(f.root, 'subs/product/site/gh-info');
  await put(path.join(info, 'index.html'), '<html class="oriz-static"><link rel="stylesheet" href="oriz-design.css">');
  await put(path.join(info, 'oriz-design.css'), `${MARKER}\nold`);
  assert.equal((await f.run({ mode: 'apply' })).ok, true);
  await put(path.join(f.pkg('oriz-design'), 'src/globals.css'), ':root { --primary: blue; }\n');
  await put(path.join(f.pkg('oriz-shell'), 'src/shell/client.ts'), 'export const theme = "new";\n');
  await put(path.join(f.pkg('oriz-shell'), 'src/ui/button.tsx'), 'export const button = "fixed-destructive";\n');
  f.calls.length = 0;
  assert.equal((await f.run()).build.status, 'build-needed');
  assert.equal(f.calls.length, 0);
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, true);
  assert.equal(result.build.status, 'built');
  assert.equal(f.calls.filter((call) => call.purpose === 'build-shell').length, 1);
  assert.equal(refreshCalls(f).length, 1);
  assert.match(await readFile(path.join(directory, 'node_modules/@chirag127/oriz-shell/dist/client.js'), 'utf8'), /new/);
  assert.match(await readFile(path.join(directory, 'node_modules/@chirag127/oriz-shell/dist/ui/button.js'), 'utf8'), /fixed-destructive/);
  assert.match(await readFile(path.join(info, 'oriz-design.css'), 'utf8'), /blue/);
  assert.equal((await f.run()).ok, true);
});

test('staged shell builds keep live output readable and publish before pruning obsolete files', async (t) => {
  const f = await fixture(t);
  const directory = await f.consumer('site', 'file');
  assert.equal((await f.run({ mode: 'apply' })).ok, true);
  const dist = path.join(f.pkg('oriz-shell'), 'dist');
  const oldClient = await readFile(path.join(dist, 'client.js'));
  await put(path.join(dist, 'obsolete/nested.js'), 'obsolete emitted module');
  await utimes(path.join(dist, 'index.js'), new Date(2000), new Date(2000));
  const unchanged = await stat(path.join(dist, 'index.js'));
  const updated = 'export const theme = "staged";\n';
  await put(path.join(f.pkg('oriz-shell'), 'src/shell/client.ts'), updated);
  let compiling = false;
  const runner = async (command, args, options) => {
    if (options.purpose === 'build-shell') {
      compiling = true;
      assert.deepEqual(await readFile(path.join(dist, 'client.js')), oldClient);
      const stage = args[args.indexOf('--outDir') + 1];
      assert.notEqual(stage, dist);
      await put(path.join(stage, 'client.js'), 'partial staged output');
      assert.deepEqual(await readFile(path.join(dist, 'client.js')), oldClient);
      assert.equal(await readFile(path.join(dist, 'obsolete/nested.js'), 'utf8'), 'obsolete emitted module');
    }
    return f.runner(command, args, options);
  };
  const result = await f.run({ mode: 'apply', runner });
  assert.equal(compiling, true);
  assert.equal(result.ok, true, result.build.detail);
  assert.equal(await readFile(path.join(dist, 'client.js'), 'utf8'), updated);
  assert.equal((await stat(path.join(dist, 'index.js'))).mtimeMs, unchanged.mtimeMs);
  await assert.rejects(readFile(path.join(dist, 'obsolete/nested.js')), { code: 'ENOENT' });
  assert.equal(await readFile(path.join(directory, 'node_modules/@chirag127/oriz-shell/dist/client.js'), 'utf8'), updated);
  assert.deepEqual(await readdir(path.join(f.pkg('oriz-shell'), '.runtime')), []);
  assert.equal((await f.run()).ok, true);
});

test('failed staged shell compile preserves every live output and the prior build receipt', async (t) => {
  const f = await fixture(t);
  await f.consumer('site');
  assert.equal((await f.run({ mode: 'apply' })).ok, true);
  const dist = path.join(f.pkg('oriz-shell'), 'dist');
  await put(path.join(dist, 'obsolete.js'), 'retained until a successful compile');
  const before = await tree(dist);
  const state = path.join(f.root, 'node_modules/.cache/oriz-kit-sync/state.json');
  const receipt = await readFile(state);
  await put(path.join(f.pkg('oriz-shell'), 'src/shell/client.ts'), 'broken source');
  const runner = async (command, args, options) => {
    if (options.purpose === 'build-shell') {
      const stage = args[args.indexOf('--outDir') + 1];
      await put(path.join(stage, 'client.js'), 'partial failed emission');
      assert.deepEqual(await tree(dist), before);
      return { code: 1, stdout: '', stderr: 'synthetic compiler failure' };
    }
    return f.runner(command, args, options);
  };
  const result = await f.run({ mode: 'apply', runner });
  assert.equal(result.ok, false);
  assert.equal(result.build.status, 'failed');
  assert.match(result.build.detail, /synthetic compiler failure/);
  assert.deepEqual(await tree(dist), before);
  assert.deepEqual(await readFile(state), receipt);
  assert.deepEqual(await readdir(path.join(f.pkg('oriz-shell'), '.runtime')), []);
});

test('staged shell publication rejects symlink payloads without touching live or external files', async (t) => {
  const f = await fixture(t);
  await f.consumer('site');
  assert.equal((await f.run({ mode: 'apply' })).ok, true);
  const dist = path.join(f.pkg('oriz-shell'), 'dist');
  const before = await tree(dist);
  const outside = await mkdtemp(path.join(tmpdir(), 'oriz-stage-outside-'));
  t.after(() => rm(outside, { recursive: true, force: true }));
  await put(path.join(outside, 'sentinel'), 'untouched');
  await put(path.join(f.pkg('oriz-shell'), 'src/shell/client.ts'), 'export const changed = true;\n');
  const runner = async (command, args, options) => {
    const result = await f.runner(command, args, options);
    if (options.purpose === 'build-shell') {
      const stage = args[args.indexOf('--outDir') + 1];
      await symlink(outside, path.join(stage, 'escaped'), 'junction');
    }
    return result;
  };
  const result = await f.run({ mode: 'apply', runner });
  assert.equal(result.ok, false);
  assert.match(result.build.detail, /payload must not contain symlinks/);
  assert.deepEqual(await tree(dist), before);
  assert.equal(await readFile(path.join(outside, 'sentinel'), 'utf8'), 'untouched');
  assert.deepEqual(await readdir(path.join(f.pkg('oriz-shell'), '.runtime')), []);
});

test('missing installed build tooling stops before running commands or recording success', async (t) => {
  const f = await fixture(t);
  await f.consumer('site');
  await rm(path.join(f.kit, 'node_modules/typescript'), { recursive: true });
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, false);
  assert.equal(result.build.status, 'failed');
  assert.match(result.build.detail, /Missing installed build prerequisite/);
  assert.equal(f.calls.length, 0);
  assert.equal((await f.run()).build.status, 'build-needed');
});

test('standalone snapshots with no owned ancestor workspace refresh in isolation', async (t) => {
  const f = await fixture(t);
  const directory = await f.consumer('subs/standalone/site', 'file');
  await rm(path.join(directory, 'pnpm-workspace.yaml'));
  const result = await f.run({ mode: 'apply', targets: ['subs/standalone/site'] });
  assert.equal(result.ok, true);
  assert.equal(result.consumers[0].status, 'refreshed');
  assert.equal(refreshCalls(f)[0].cwd, directory);
  assert.deepEqual(refreshCalls(f)[0].args, ['install', '--offline', '--frozen-lockfile', '--ignore-scripts', '--config.recursive-install=false', '--pm-on-fail=error', '--ignore-workspace']);
  assert.equal((await f.run({ targets: ['subs/standalone/site'] })).ok, true);
});

async function workspaceConsumer(f) {
  const directory = await f.consumer('subs/legacy/site', 'file');
  await rm(path.join(directory, 'pnpm-workspace.yaml'));
  await rm(path.join(directory, 'pnpm-lock.yaml'));
  const owner = path.dirname(directory);
  await put(path.join(owner, 'package.json'), '{"private":true,"packageManager":"pnpm@12.28.0"}');
  await put(path.join(owner, 'pnpm-workspace.yaml'), 'packages:\n  - site\n  - other\noverrides:\n  react: 19.3.1\n');
  await put(path.join(owner, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\nimporters:\n  .: {}\n  site: {}\n  other: {}\n");
  await put(path.join(owner, 'other/package.json'), '{"name":"untouched"}');
  await put(path.join(owner, 'other/node_modules/sentinel'), 'unchanged');
  f.members([directory]);
  return { directory, owner };
}

test('governing pnpm workspace selects exact member/importer and preserves sibling and locks', async (t) => {
  const f = await fixture(t);
  const { directory, owner } = await workspaceConsumer(f);
  const sibling = await tree(path.join(owner, 'other'));
  const yaml = await readFile(path.join(owner, 'pnpm-workspace.yaml'));
  const lock = await readFile(path.join(owner, 'pnpm-lock.yaml'));
  const result = await f.run({ mode: 'apply', targets: ['subs/legacy/site'] });
  assert.equal(result.ok, true, result.consumers[0].detail);
  assert.equal(refreshCalls(f)[0].cwd, owner);
  assert.deepEqual(refreshCalls(f)[0].args.slice(-3), ['--filter', './site', '--fail-if-no-match']);
  assert.equal(refreshCalls(f)[0].args.includes('--ignore-workspace'), false);
  assert.deepEqual(await tree(path.join(owner, 'other')), sibling);
  assert.deepEqual(await readFile(path.join(owner, 'pnpm-workspace.yaml')), yaml);
  assert.deepEqual(await readFile(path.join(owner, 'pnpm-lock.yaml')), lock);
  assert.equal((await f.run({ targets: ['subs/legacy/site'] })).ok, true);
  assert.equal(await readFile(path.join(directory, 'node_modules/@chirag127/oriz-shell/dist/client.js'), 'utf8'), await readFile(path.join(f.pkg('oriz-shell'), 'dist/client.js'), 'utf8'));
});

test('workspace missing importer or nonexclusive membership fails before installation', async (t) => {
  for (const problem of ['importer', 'selection']) {
    const f = await fixture(t);
    const { directory, owner } = await workspaceConsumer(f);
    if (problem === 'importer') await put(path.join(owner, 'pnpm-lock.yaml'), 'importers:\n  elsewhere: {}\n');
    else f.members([directory, path.join(owner, 'other')]);
    const result = await f.run({ mode: 'apply', targets: ['subs/legacy/site'] });
    assert.equal(result.ok, false);
    assert.match(result.consumers[0].detail, /exact importer|exactly the requested consumer/);
    assert.equal(refreshCalls(f).length, 0);
  }
});

test('explicit pnpm manager wins over historical npm lock without changing either lock', async (t) => {
  for (const declaration of ['packageManager', 'devEngines']) {
    const f = await fixture(t);
    const directory = await f.consumer('subs/status/site', 'file');
    const file = path.join(directory, 'package.json');
    const manifest = JSON.parse(await readFile(file, 'utf8'));
    delete manifest.packageManager;
    if (declaration === 'packageManager') manifest.packageManager = 'pnpm@10.34.3';
    else manifest.devEngines = { packageManager: { name: 'pnpm', version: '10.34.3' } };
    await put(file, JSON.stringify(manifest));
    f.pnpmVersion('10.34.3');
    await put(path.join(directory, 'package-lock.json'), '{"historical":"untouched"}');
    const lock = await readFile(path.join(directory, 'pnpm-lock.yaml'));
    const result = await f.run({ mode: 'apply' });
    assert.equal(result.ok, true, result.consumers[0].detail);
    assert.equal(refreshCalls(f).length, 1);
    assert.equal(f.calls.some((call) => call.purpose.startsWith('npm') || call.purpose === 'refresh-npm'), false);
    assert.equal(await readFile(path.join(directory, 'package-lock.json'), 'utf8'), '{"historical":"untouched"}');
    assert.deepEqual(await readFile(path.join(directory, 'pnpm-lock.yaml')), lock);
  }
});

test('Kit docs participates in targeted and default discovery without admitting its tooling', async (t) => {
  const f = await fixture(t);
  await f.consumer(`${KIT}/site`, 'link', Object.fromEntries(names.map((name) => [`@chirag127/${name}`, 'workspace:*'])));
  await put(path.join(f.kit, 'examples/ignored/package.json'), '{invalid JSON');
  const targeted = await f.run({ mode: 'apply', targets: [`${KIT}/site`] });
  assert.equal(targeted.ok, true);
  assert.deepEqual(targeted.consumers[0].packages.map((pkg) => pkg.status), ['linked', 'linked']);
  assert.equal(refreshCalls(f).length, 0);
  assert.deepEqual((await f.run()).consumers.map((row) => row.path), [`${KIT}/site`]);
  await assert.rejects(f.run({ targets: [`${KIT}/packages/oriz-shell`] }), /Target/);
});

test('canonical static output symlinks block builders before external writes', async (t) => {
  const f = await fixture(t);
  await f.consumer('site');
  const outside = await mkdtemp(path.join(tmpdir(), 'oriz-css-outside-'));
  t.after(() => rm(outside, { recursive: true, force: true }));
  await put(path.join(outside, 'sentinel'), 'untouched');
  await mkdir(path.join(f.pkg('oriz-design'), 'dist'), { recursive: true });
  // Directory junctions exercise the same path boundary without requiring file-symlink privileges.
  await symlink(outside, path.join(f.pkg('oriz-design'), 'dist/static.css'), 'junction');
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, false);
  assert.match(result.build.detail, /Symlink escapes/);
  assert.equal(f.calls.length, 0);
  assert.equal(await readFile(path.join(outside, 'sentinel'), 'utf8'), 'untouched');
});

test('unexpected packaged symlink cannot disappear from shipped-file parity', async (t) => {
  const f = await fixture(t);
  const directory = await f.consumer('site', 'file');
  assert.equal((await f.run({ mode: 'apply' })).ok, true);
  const extra = path.join(directory, 'node_modules/@chirag127/oriz-shell/dist/removed.js');
  await symlink(f.pkg('oriz-design'), extra, 'junction');
  const before = f.calls.length;
  const result = await f.run();
  assert.equal(result.ok, false);
  assert.match(result.consumers[0].detail, /payload must not contain symlinks/);
  assert.equal(f.calls.length, before);
});

test('canonical manifest symlinks are rejected before attempting to parse their targets', async (t) => {
  const f = await fixture(t);
  await f.consumer('site');
  const outside = await mkdtemp(path.join(tmpdir(), 'oriz-manifest-outside-'));
  t.after(() => rm(outside, { recursive: true, force: true }));
  await put(path.join(outside, 'sentinel'), 'not a JSON manifest');
  const manifest = path.join(f.pkg('oriz-shell'), 'package.json');
  await rm(manifest);
  await symlink(outside, manifest, 'junction');
  const result = await f.run();
  assert.equal(result.ok, false);
  assert.match(result.build.detail, /payload must not contain symlinks/);
  assert.equal(f.calls.length, 0);
});

test('real command runner retains bounded tails and terminates stuck children', async (t) => {
  const f = await fixture(t);
  const output = await runCommand(process.execPath, ['-e', 'process.stdout.write("a".repeat(20000)+"END");process.stderr.write("b".repeat(20000)+"ERR")'], { cwd: f.root, env: process.env, maxOutputChars: 128, timeoutMs: 5_000 });
  assert.equal(output.code, 0);
  assert.equal(output.stdout.length, 128);
  assert.equal(output.stderr.length, 128);
  assert.ok(output.stdout.endsWith('END'));
  assert.ok(output.stderr.endsWith('ERR'));
  const stalled = await runCommand(process.execPath, ['-e', 'setInterval(()=>{}, 1000)'], { cwd: f.root, env: process.env, timeoutMs: 100 });
  assert.equal(stalled.code, 1);
  assert.match(stalled.stderr, /Timed out after 100ms/);
});

test('an already-installed exact pnpm is selected from its documented store without downloading', async (t) => {
  const f = await fixture(t);
  await f.consumer('subs/cached/site', 'file');
  f.pnpmVersion('12.31.0');
  const executable = await f.cachedPnpm('12.28.0');
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, true);
  assert.equal(refreshCalls(f)[0].command, executable);
  assert.equal(refreshCalls(f)[0].args[0], 'install');
  assert.match(result.consumers[0].detail, /pnpm@12\.28\.0/);
  assert.ok(!f.calls.some((call) => call.args.includes('with') || call.args.includes('self-update')));
});

test('exact pnpm 10 uses frozen offline flags and strict version policy', async (t) => {
  const f = await fixture(t);
  const directory = await f.consumer('subs/ten/site', 'file');
  const file = path.join(directory, 'package.json');
  const manifest = JSON.parse(await readFile(file, 'utf8'));
  manifest.packageManager = 'pnpm@10.34.3';
  await put(file, JSON.stringify(manifest));
  f.pnpmVersion('12.31.0');
  const executable = await f.cachedPnpm('10.34.3', '@pnpm/exe');
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, true);
  assert.equal(refreshCalls(f)[0].command, executable);
  assert.deepEqual(refreshCalls(f)[0].args, ['install', '--offline', '--frozen-lockfile', '--ignore-scripts', '--config.recursive-install=false', '--config.manage-package-manager-versions=false', '--config.package-manager-strict-version=true']);
  assert.equal((await f.run()).ok, true);
});

test('cached pnpm JavaScript bootstrap is never executed even with a matching version manifest', async (t) => {
  const f = await fixture(t);
  await f.consumer('subs/bootstrap/site', 'file');
  f.pnpmVersion('12.31.0');
  const launcher = await f.cachedPnpm('12.28.0', 'pnpm', false);
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, false);
  assert.match(result.consumers[0].detail, /Missing offline prerequisite pnpm@12\.28\.0/);
  assert.equal(f.calls.some((call) => call.command === launcher || call.args.includes(launcher)), false);
  assert.equal(refreshCalls(f).length, 0);
});

async function npmConsumer(f, lockName = 'package-lock.json') {
  const directory = await f.consumer('subs/npm/site', 'file');
  const manifestPath = path.join(directory, 'package.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  delete manifest.packageManager;
  await put(manifestPath, JSON.stringify(manifest));
  await rm(path.join(directory, 'pnpm-lock.yaml'));
  await rm(path.join(directory, 'pnpm-workspace.yaml'));
  await put(path.join(directory, lockName), '{"lockfileVersion":3,"packages":{}}');
  await put(path.join(directory, '.npmrc'), 'strict-peer-deps=true\ninstall-links=true\n');
  await put(path.join(directory, 'node_modules/retained.txt'), 'previous installation');
  return directory;
}

test('npm frozen refresh retains prior installation and preserves native locks and peer policy', async (t) => {
  for (const lockName of ['package-lock.json', 'npm-shrinkwrap.json']) {
    const f = await fixture(t);
    const directory = await npmConsumer(f, lockName);
    const before = await readFile(path.join(directory, lockName));
    const config = await readFile(path.join(directory, '.npmrc'));
    const result = await f.run({ mode: 'apply' });
    assert.equal(result.ok, true, result.consumers[0].detail);
    assert.equal(result.consumers[0].status, 'refreshed');
    assert.deepEqual(await readFile(path.join(directory, lockName)), before);
    assert.deepEqual(await readFile(path.join(directory, '.npmrc')), config);
    assert.equal(f.calls.filter((call) => call.purpose.startsWith('pnpm')).length, 0);
    const call = f.calls.find((entry) => entry.purpose === 'refresh-npm');
    assert.deepEqual(call.args, ['ci', '--offline', '--ignore-scripts', '--no-audit', '--no-fund']);
    const recovery = (await readdir(path.join(directory, '.runtime/oriz-kit-sync')))[0];
    assert.equal(await readFile(path.join(directory, '.runtime/oriz-kit-sync', recovery, 'previous-node_modules/retained.txt'), 'utf8'), 'previous installation');
    const count = f.calls.length;
    assert.equal((await f.run({ mode: 'apply' })).ok, true);
    assert.equal(f.calls.length, count);
    assert.equal((await f.run()).ok, true);
  }
});

test('npm cache and frozen-lock failures restore the prior installation without changing policy', async (t) => {
  for (const message of ['ENOTCACHED exact dependency unavailable', 'EUSAGE lockfile does not satisfy manifest']) {
    const f = await fixture(t);
    const directory = await npmConsumer(f);
    const lock = await readFile(path.join(directory, 'package-lock.json'));
    f.fail('refresh-npm', message);
    const result = await f.run({ mode: 'apply' });
    assert.equal(result.ok, false);
    assert.ok(result.consumers[0].detail.includes(message));
    assert.match(result.consumers[0].detail, /Prior node_modules restored/);
    assert.equal(await readFile(path.join(directory, 'node_modules/retained.txt'), 'utf8'), 'previous installation');
    assert.deepEqual(await readFile(path.join(directory, 'package-lock.json')), lock);
  }
});

test('npm parity failure preserves failed replacements and concurrent configuration edits', async (t) => {
  const f = await fixture(t);
  const directory = await npmConsumer(f);
  f.afterRefresh(async () => {
    await put(path.join(directory, 'node_modules/concurrent.txt'), 'keep competing work');
    await put(path.join(directory, '.npmrc'), 'strict-peer-deps=true\n# concurrent edit\n');
  });
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, false);
  assert.match(result.consumers[0].detail, /changed manifest\/lock\/configuration/);
  assert.equal(await readFile(path.join(directory, 'node_modules/retained.txt'), 'utf8'), 'previous installation');
  assert.match(await readFile(path.join(directory, '.npmrc'), 'utf8'), /concurrent edit/);
  const recovery = (await readdir(path.join(directory, '.runtime/oriz-kit-sync')))[0];
  assert.equal(await readFile(path.join(directory, '.runtime/oriz-kit-sync', recovery, 'failed-node_modules/concurrent.txt'), 'utf8'), 'keep competing work');
});

test('npm policy changes during tooling checks stop before moving the prior installation', async (t) => {
  const f = await fixture(t);
  const directory = await npmConsumer(f);
  const runner = async (command, args, options) => {
    if (options.purpose === 'npm-version') {
      assert.ok(await readFile(path.join(directory, '.runtime/oriz-kit-sync/active'), 'utf8'));
      const file = path.join(directory, 'package.json');
      const manifest = JSON.parse(await readFile(file, 'utf8'));
      manifest.packageManager = 'npm@1.0.0';
      await put(file, JSON.stringify(manifest));
    }
    return f.runner(command, args, options);
  };
  const result = await f.run({ mode: 'apply', runner });
  assert.equal(result.ok, false);
  assert.match(result.consumers[0].detail, /configuration changed before npm refresh/);
  assert.match(result.consumers[0].detail, /backup=.*not moved/);
  assert.equal(f.calls.some((call) => call.purpose === 'refresh-npm'), false);
  assert.equal(await readFile(path.join(directory, 'node_modules/retained.txt'), 'utf8'), 'previous installation');
});

test('npm replacement recovery failure retains the original error and all recovery paths', async (t) => {
  const f = await fixture(t);
  const directory = await npmConsumer(f);
  f.afterRefresh(async () => {
    const runtime = path.join(directory, '.runtime/oriz-kit-sync');
    const token = await readFile(path.join(runtime, 'active'), 'utf8');
    await put(path.join(runtime, token, 'failed-node_modules/competing.txt'), 'preserve recovery destination');
    throw new Error('EUSAGE original refresh failure');
  });
  const result = await f.run({ mode: 'apply' });
  const detail = result.consumers[0].detail;
  assert.equal(result.ok, false);
  assert.match(detail, /EUSAGE original refresh failure/);
  assert.match(detail, /Replacement recovery failed/);
  assert.match(detail, /backup=.*previous-node_modules/);
  assert.match(detail, /replacement=.*failed-node_modules/);
  assert.match(detail, /competing node_modules left untouched/);
  const runtime = path.join(directory, '.runtime/oriz-kit-sync');
  const token = (await readdir(runtime))[0];
  assert.equal(await readFile(path.join(runtime, token, 'previous-node_modules/retained.txt'), 'utf8'), 'previous installation');
  assert.equal(await readFile(path.join(runtime, token, 'failed-node_modules/competing.txt'), 'utf8'), 'preserve recovery destination');
});

test('npm backup restoration and receipt cleanup failures cannot mask the install failure', async (t) => {
  const f = await fixture(t);
  const directory = await npmConsumer(f);
  f.afterRefresh(async () => {
    const runtime = path.join(directory, '.runtime/oriz-kit-sync');
    const active = path.join(runtime, 'active');
    const token = await readFile(active, 'utf8');
    const backup = path.join(runtime, token, 'previous-node_modules');
    const retained = path.join(runtime, token, 'retained-prior');
    await rename(backup, retained);
    await symlink(retained, backup, 'junction');
    await rm(active);
    await mkdir(active);
    throw new Error('ENOTCACHED original offline failure');
  });
  const result = await f.run({ mode: 'apply' });
  const detail = result.consumers[0].detail;
  assert.equal(result.ok, false);
  assert.match(detail, /ENOTCACHED original offline failure/);
  assert.match(detail, /Prior installation recovery failed/);
  assert.match(detail, /Transaction lock cleanup failed/);
  assert.match(detail, /backup=.*previous-node_modules/);
  assert.match(detail, /replacement=.*failed-node_modules/);
  assert.match(detail, /active=.*cleanup failed/);
  const runtime = path.join(directory, '.runtime/oriz-kit-sync');
  const token = (await readdir(runtime)).find((name) => name !== 'active');
  assert.equal(await readFile(path.join(runtime, token, 'retained-prior/retained.txt'), 'utf8'), 'previous installation');
});

test('npm ambiguous locks, workspaces and exact-version mismatches fail before moving installations', async (t) => {
  for (const problem of ['lock', 'workspace', 'version']) {
    const f = await fixture(t);
    const directory = await npmConsumer(f);
    if (problem === 'lock') await put(path.join(directory, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0');
    if (problem === 'workspace') await put(path.join(f.root, 'package.json'), '{"workspaces":["subs/**"]}');
    if (problem === 'version') {
      const file = path.join(directory, 'package.json');
      const manifest = JSON.parse(await readFile(file, 'utf8'));
      manifest.packageManager = 'npm@11.0.0';
      await put(file, JSON.stringify(manifest));
    }
    const result = await f.run({ mode: 'apply' });
    assert.equal(result.ok, false);
    assert.equal(f.calls.filter((call) => call.purpose === 'refresh-npm').length, 0);
    assert.equal(await readFile(path.join(directory, 'node_modules/retained.txt'), 'utf8'), 'previous installation');
  }
});

test('npm concurrent transactions reject without moving either installation', async (t) => {
  const f = await fixture(t);
  const directory = await npmConsumer(f);
  const active = path.join(directory, '.runtime/oriz-kit-sync/active');
  await put(active, 'another live transaction');
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, false);
  assert.match(result.consumers[0].detail, /Another npm sync transaction/);
  assert.equal(await readFile(active, 'utf8'), 'another live transaction');
  assert.equal(await readFile(path.join(directory, 'node_modules/retained.txt'), 'utf8'), 'previous installation');
  assert.equal(f.calls.filter((call) => call.purpose === 'refresh-npm').length, 0);
});

test('npm successful exit with stale payload rolls back and retains replacement', async (t) => {
  const f = await fixture(t);
  const directory = await npmConsumer(f);
  f.afterRefresh(() => put(path.join(directory, 'node_modules/@chirag127/oriz-shell/dist/client.js'), 'stale client'));
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, false);
  assert.match(result.consumers[0].detail, /parity is still stale/);
  assert.match(result.consumers[0].detail, /Prior node_modules restored/);
  const recovery = (await readdir(path.join(directory, '.runtime/oriz-kit-sync')))[0];
  assert.equal(await readFile(path.join(directory, '.runtime/oriz-kit-sync', recovery, 'failed-node_modules/@chirag127/oriz-shell/dist/client.js'), 'utf8'), 'stale client');
  assert.equal(await readFile(path.join(directory, 'node_modules/retained.txt'), 'utf8'), 'previous installation');
});

test('real offline npm ci refreshes local packaged sources with unchanged native lock', async (t) => {
  const candidates = [...new Set([path.dirname(process.execPath), ...(process.env.PATH ?? '').split(path.delimiter)])]
    .filter(Boolean).map((directory) => path.join(directory, 'node_modules/npm/bin/npm-cli.js'));
  let npmCli;
  for (const candidate of candidates) {
    try { if ((await stat(candidate)).isFile()) { npmCli = candidate; break; } }
    catch (error) { if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error; }
  }
  if (!npmCli) { t.skip('No installed npm CLI available for isolated offline acceptance'); return; }
  const f = await fixture(t);
  // Build only fixture artifacts before generating this fixture's native lock.
  assert.equal((await f.run({ mode: 'apply' })).build.status, 'built');
  const directory = await npmConsumer(f);
  await rm(path.join(directory, 'package-lock.json'));
  const env = { ...process.env, npm_config_offline: 'true', npm_config_ignore_scripts: 'true', npm_config_audit: 'false', npm_config_fund: 'false' };
  const prepared = await runCommand(process.execPath, [npmCli, 'install', '--package-lock-only', '--offline', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: directory, env });
  assert.equal(prepared.code, 0, prepared.stderr);
  const lock = await readFile(path.join(directory, 'package-lock.json'));
  // Make installed packaged bytes stale, then exercise the actual npm CLI.
  await put(path.join(directory, 'node_modules/@chirag127/oriz-shell/dist/client.js'), 'outdated');
  const runner = (command, args, options) => options.purpose.startsWith('npm') || options.purpose === 'refresh-npm'
    ? runCommand(command, args, options) : f.runner(command, args, options);
  const result = await f.run({ mode: 'apply', runner, npmCommand: npmCli });
  assert.equal(result.ok, true, result.consumers[0].detail);
  assert.deepEqual(await readFile(path.join(directory, 'package-lock.json')), lock);
  assert.equal(await readFile(path.join(directory, 'node_modules/@chirag127/oriz-shell/dist/client.js'), 'utf8'), await readFile(path.join(f.pkg('oriz-shell'), 'dist/client.js'), 'utf8'));
  assert.equal((await f.run()).ok, true);
});

test('missing exact package-manager pins fail with an explicit offline prerequisite', async (t) => {
  for (const version of ['12.28.0', '10.34.3']) {
    const f = await fixture(t);
    const directory = await f.consumer('subs/pinned/site', 'file');
    const file = path.join(directory, 'package.json');
    const manifest = JSON.parse(await readFile(file, 'utf8'));
    manifest.packageManager = `pnpm@${version}`;
    await put(file, JSON.stringify(manifest));
    f.pnpmVersion('12.31.0');
    const result = await f.run({ mode: 'apply' });
    assert.equal(result.ok, false);
    assert.ok(result.consumers[0].detail.includes(`Missing offline prerequisite pnpm@${version}`));
    assert.match(result.consumers[0].detail, /available pnpm is 12\.31\.0/);
    assert.equal(refreshCalls(f).length, 0);
    assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), manifest);
  }
});

test('dangling installed package links report missing and retain actionable recovery', async (t) => {
  for (const protocol of ['link', 'file']) {
    const f = await fixture(t);
    const directory = await f.consumer('site', protocol);
    assert.equal((await f.run({ mode: 'apply' })).ok, true);
    const installed = path.join(directory, 'node_modules/@chirag127/oriz-shell');
    await rm(installed, { recursive: true, force: true });
    await symlink(path.join(directory, 'node_modules/.pnpm/missing'), installed, 'junction');
    const before = f.calls.length;
    const check = await f.run();
    assert.equal(check.ok, false);
    assert.equal(check.consumers[0].packages[1].status, 'missing');
    assert.match(check.consumers[0].packages[1].detail, /Dangling installed package link/);
    assert.doesNotMatch(check.consumers[0].detail, /ENOENT/);
    assert.equal(f.calls.length, before);
    const repaired = await f.run({ mode: 'apply' });
    assert.equal(repaired.ok, true, repaired.consumers[0].detail);
    assert.equal(repaired.consumers[0].packages[1].status, protocol === 'link' ? 'linked' : 'current');
  }
});

test('missing frozen lock blocks refresh instead of using an ancestor lock', async (t) => {
  const f = await fixture(t);
  const directory = await f.consumer('subs/cards/site', 'file');
  await rm(path.join(directory, 'pnpm-lock.yaml'));
  await put(path.join(f.root, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0\n');
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, false);
  assert.match(result.consumers[0].detail, /Missing offline prerequisite/);
  assert.match(result.consumers[0].detail, /ancestor lock must not be substituted/);
  assert.equal(refreshCalls(f).length, 0);
});

test('offline cache misses and frozen config failures remain actionable without retry or bypass', async (t) => {
  for (const message of ['ERR_PNPM_NO_OFFLINE_TARBALL missing cache', 'ERR_PNPM_LOCKFILE_CONFIG_MISMATCH overrides']) {
    const f = await fixture(t);
    const directory = await f.consumer('subs/documents/site', 'file');
    f.fail('refresh-snapshot', message);
    const yaml = await readFile(path.join(directory, 'pnpm-workspace.yaml'));
    const lock = await readFile(path.join(directory, 'pnpm-lock.yaml'));
    const result = await f.run({ mode: 'apply' });
    assert.equal(result.ok, false);
    assert.equal(result.consumers[0].status, 'failed');
    assert.ok(result.consumers[0].detail.includes(message));
    assert.match(result.consumers[0].detail, /No force\/policy bypass attempted/);
    assert.equal(refreshCalls(f).length, 1);
    assert.deepEqual(await readFile(path.join(directory, 'pnpm-workspace.yaml')), yaml);
    assert.deepEqual(await readFile(path.join(directory, 'pnpm-lock.yaml')), lock);
  }
});

test('successful refresh exit without shipped-file parity is still a failure', async (t) => {
  const f = await fixture(t);
  await f.consumer('subs/product/site', 'file');
  f.noRefresh();
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, false);
  assert.match(result.consumers[0].detail, /parity is still stale/);
  assert.equal(refreshCalls(f).length, 1);
});

test('unexpected lockfile mutation is reported, never silently repaired', async (t) => {
  const f = await fixture(t);
  await f.consumer('subs/product/site', 'file');
  f.afterRefresh((directory) => put(path.join(directory, 'pnpm-lock.yaml'), 'changed by bad runner\n'));
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, false);
  assert.match(result.consumers[0].detail, /Frozen refresh changed manifest\/lock\/workspace/);
  assert.equal(refreshCalls(f).length, 1);
});

test('pinned and alternate package declarations are reported unsupported without migration', async (t) => {
  const f = await fixture(t);
  const directory = await f.consumer('site', 'file', {
    '@chirag127/oriz-design': '0.1.0',
    '@chirag127/oriz-shell': 'file:../subs/alternate/oriz-shell',
  });
  await put(path.join(f.root, 'subs/alternate/oriz-shell/package.json'), '{}');
  const manifest = await readFile(path.join(directory, 'package.json'));
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, false);
  assert.deepEqual(result.consumers[0].packages.map((pkg) => pkg.status), ['unsupported', 'unsupported']);
  assert.equal(refreshCalls(f).length, 0);
  assert.deepEqual(await readFile(path.join(directory, 'package.json')), manifest);
});

test('symlink escapes and invalid target paths never read or modify external consumers', async (t) => {
  const f = await fixture(t);
  const outside = await mkdtemp(path.join(tmpdir(), 'oriz-outside-'));
  t.after(() => rm(outside, { recursive: true, force: true }));
  await put(path.join(outside, 'package.json'), '{invalid JSON');
  await mkdir(path.join(f.root, 'subs'), { recursive: true });
  await symlink(outside, path.join(f.root, 'subs/escape'), 'junction');
  const before = await tree(outside);
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, true);
  assert.equal(result.consumers.length, 0);
  for (const target of ['../elsewhere', 'subs/escape', KIT, 'subs/escape/package.json']) {
    await assert.rejects(f.run({ mode: 'apply', targets: [target] }), /Target|escapes/);
  }
  assert.deepEqual(await tree(outside), before);
});

test('installed package escape and static CSS symlinks are blocked without external writes', async (t) => {
  const f = await fixture(t);
  const directory = await f.consumer('site', 'file');
  const outside = await mkdtemp(path.join(tmpdir(), 'oriz-outside-'));
  t.after(() => rm(outside, { recursive: true, force: true }));
  await put(path.join(outside, 'package.json'), '{}');
  await mkdir(path.join(directory, 'node_modules/@chirag127'), { recursive: true });
  await symlink(outside, path.join(directory, 'node_modules/@chirag127/oriz-shell'), 'junction');
  await put(path.join(directory, 'info/index.html'), '<html class="oriz-static"><link rel="stylesheet" href="oriz-design.css">');
  await put(path.join(outside, 'oriz-design.css'), `${MARKER}\nexternal`);
  // An in-root file symlink is also never replaced (works without Windows file-symlink privileges).
  await symlink(outside, path.join(directory, 'info/oriz-design.css'), 'junction');
  const before = await tree(outside);
  const result = await f.run({ mode: 'apply' });
  assert.equal(result.ok, false);
  assert.match(result.consumers[0].detail, /Symlink escapes/);
  assert.equal(result.static[0].status, 'failed');
  assert.equal(refreshCalls(f).length, 0);
  assert.deepEqual(await tree(outside), before);
});
