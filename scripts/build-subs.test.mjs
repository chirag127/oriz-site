import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildCommand, selectBuildSites, buildMain } from './build-subs.mjs';

const sites = [
  { name: 'root', dir: 'site' },
  { name: 'consumer', dir: 'consumer', prefix: 'tools/text' },
  { name: 'manual', dir: 'manual', noBuild: true },
  { name: 'redirect', dir: 'missing', redirectOnly: ['/ https://oriz.in/ 301'] },
];

test('build selection excludes root, manually built, and redirect-only Workers', () => {
  assert.deepEqual(selectBuildSites(sites), [sites[1]]);
  assert.deepEqual(selectBuildSites(sites, ['redirect', 'manual']), []);
  assert.deepEqual(selectBuildSites(sites, ['consumer']), [sites[1]]);
  assert.throws(() => selectBuildSites(sites, ['typo']), /Unknown sites: typo/);
});

test('composite build selection includes owning packages once and retains source build options', () => {
  const first = { dir: 'first', prefix: 'apps/first', baseArg: '/apps/first' };
  const second = { dir: 'second', prefix: 'apps/second' };
  const composite = { name: 'apps', sources: [
    first, second,
    { dir: 'site', prefix: 'apps/root' },
    { dir: 'manual', prefix: 'apps/manual', noBuild: true },
  ] };
  const expected = [{ ...first, name: 'apps' }, { ...second, name: 'apps' }];
  assert.deepEqual(selectBuildSites([...sites, composite], ['apps']), expected);
  assert.deepEqual(selectBuildSites([composite, { name: 'first-again', ...first, dir: 'first/.' }]), expected);
  assert.deepEqual(selectBuildSites([{ ...composite, noBuild: true }]), []);
  assert.deepEqual(selectBuildSites([{ ...composite, redirectOnly: ['/ /elsewhere/ 301'] }]), []);
  assert.throws(() => selectBuildSites([composite], ['first']), /Unknown sites: first/);
});

test('shared packages with incompatible mount or base options cannot build twice or silently reuse output', () => {
  const first = { dir: 'consumer', prefix: 'apps/first', baseArg: '/apps/first' };
  for (const change of [{ prefix: 'apps/second' }, { baseArg: '/apps/other' }]) {
    assert.throws(() => selectBuildSites([{ name: 'apps', sources: [first] }, { name: 'other-apps', sources: [{ ...first, ...change }] }]), /Conflicting build options/);
  }
});

test('malformed composite sources cannot silently select an empty build', () => {
  for (const sources of [[], null]) {
    assert.throws(() => selectBuildSites([{ name: 'apps', sources }]), /Composite Worker requires sources/);
  }
  assert.throws(() => selectBuildSites([{ name: 'apps', sources: [
    { dir: 'first', prefix: 'apps/shared' },
    { dir: 'second', prefix: 'apps/shared' },
  ] }]), /Duplicate source prefix/);
});

test('a missing secondary composite manifest fails before any preparation or build', async (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'oriz-build-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'first'));
  writeFileSync(path.join(root, 'first/package.json'), JSON.stringify({ scripts: { build: 'node build.mjs' } }));
  const composite = { name: 'apps', sources: [
    { dir: 'first', prefix: 'apps/first' },
    { dir: 'missing', prefix: 'apps/second' },
  ] };
  await assert.rejects(buildMain(['apps'], { root, sites: [composite] }), /ENOENT.*missing/);
  assert.equal(await buildMain(['apps'], { root, sites: [{ ...composite, noBuild: true }] }), 0);
});

test('base forwarding uses the package script and enables its lifecycle prerequisites', (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'oriz-build-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, 'package.json');
  for (const build of ['astro build', 'npm run data && astro build']) {
    writeFileSync(file, JSON.stringify({ scripts: { prebuild: 'node scripts/prepare.mjs', build } }));
    const manifest = JSON.parse(readFileSync(file, 'utf8'));
    assert.deepEqual(buildCommand({ baseArg: '/money/tools' }, manifest), {
      command: 'pnpm',
      args: ['--config.enable-pre-post-scripts=true', 'run', 'build', '--base', '/money/tools'],
    });
    assert.equal(manifest.scripts.build, build);
    assert.equal(manifest.scripts.prebuild, 'node scripts/prepare.mjs');
  }
});

test('ordinary builds retain Next and Vite package build contracts without Astro arguments', () => {
  for (const build of ['next build', 'tsc -b && vite build', 'node scripts/build.mjs']) {
    assert.deepEqual(buildCommand({}, { scripts: { build } }), {
      command: 'pnpm', args: ['--config.enable-pre-post-scripts=true', 'run', 'build'],
    });
    assert.throws(() => buildCommand({ baseArg: '/tools' }, { scripts: { build } }), /baseArg requires/);
  }
  assert.throws(() => buildCommand({}, {}), /No package build script/);
  assert.throws(() => buildCommand({ baseArg: '/tools;echo' }, { scripts: { build: 'astro build' } }), /Invalid build base/);
  assert.throws(() => buildCommand({ baseArg: '/tools' }, { scripts: { build: 'astro build && node post.mjs' } }), /baseArg requires/);
});

test('invalid selections and missing manifests reject before shared preparation or builds', async (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'oriz-build-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'consumer'));
  await assert.rejects(buildMain(['unknown'], { root, sites }), /Unknown sites/);
  await assert.rejects(buildMain(['consumer'], { root, sites }), /ENOENT/);
  assert.equal(await buildMain(['redirect'], { root, sites }), 0);
});
