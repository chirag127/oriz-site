import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { stageSite, selectSites, scopeRules } from './stage-sites.mjs';
import { deployMain } from './deploy.mjs';

function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'oriz-stage-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (name, content) => { const file = path.join(root, name); mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, content); };
  return { root, put };
}
const site = { name: 'fixture', dir: 'consumer', prefix: 'tools/text' };

test('mounts root and already-prefixed assets without dropping sibling directories', (t) => {
  const { root, put } = fixture(t);
  put('consumer/dist/index.html', '<head></head>root');
  put('consumer/dist/tools/text/about/index.html', 'nested');
  put('consumer/dist/tools/icons/icon.svg', 'sibling');
  put('consumer/dist/_astro/main.js', 'asset');
  put('consumer/dist/404.html', 'missing');
  const sd = stageSite(site, { root });
  const read = (file) => readFileSync(path.join(sd, 'assets', file), 'utf8');
  assert.equal(read('tools/text/index.html'), '<head></head>root');
  assert.equal(read('tools/text/about/index.html'), 'nested');
  assert.equal(read('tools/text/tools/icons/icon.svg'), 'sibling');
  assert.equal(read('tools/text/_astro/main.js'), 'asset');
  assert.equal(read('404.html'), 'missing');
  assert.equal(existsSync(path.join(sd, 'assets/tools/text/tools/text')), false);
  assert.deepEqual(JSON.parse(readFileSync(path.join(sd, 'wrangler.jsonc'), 'utf8')).routes, [
    { pattern: 'oriz.in/tools/text', zone_name: 'oriz.in' },
    { pattern: 'oriz.in/tools/text/*', zone_name: 'oriz.in' },
  ]);
});

test('root assets and explicitly configured existing tags remain unchanged', (t) => {
  const { root, put } = fixture(t);
  const html = '<head><script src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon=\'{"token":"approved-existing"}\'></script></head>';
  put('consumer/dist/index.html', html);
  put('consumer/dist/_headers', '/*\n  X-Test: root\n');
  const sd = stageSite({ ...site, prefix: '', asIs: true, noRoutes: true }, { root });
  assert.equal(readFileSync(path.join(sd, 'assets/index.html'), 'utf8'), html);
  assert.equal(readFileSync(path.join(sd, 'assets/_headers'), 'utf8'), '/*\n  X-Test: root\n');
  assert.deepEqual(JSON.parse(readFileSync(path.join(sd, 'wrangler.jsonc'), 'utf8')).routes, [{ pattern: 'oriz.in', custom_domain: true }]);
});

test('unprefixed staging preserves root rule paths and the root 404', (t) => {
  const { root, put } = fixture(t);
  put('consumer/dist/index.html', 'home');
  put('consumer/dist/404.html', 'missing');
  put('consumer/dist/_headers', '/*\n  X-All: yes\n/docs/*\n  X-Docs: yes\n');
  put('consumer/dist/_redirects', '/old /new 301\n/* /fallback 302\n/* /index.html 200\n');
  const sd = stageSite({ ...site, prefix: '', noRoutes: true }, { root });
  assert.equal(readFileSync(path.join(sd, 'assets/_headers'), 'utf8'), '/*\n  X-All: yes\n/docs/*\n  X-Docs: yes\n');
  assert.equal(readFileSync(path.join(sd, 'assets/_redirects'), 'utf8'), '/old /new 301\n/* /fallback 302\n');
  assert.equal(readFileSync(path.join(sd, 'assets/404.html'), 'utf8'), 'missing');
});

test('header blocks and redirects respect slash boundaries', (t) => {
  const { root, put } = fixture(t);
  put('consumer/dist/index.html', 'home');
  put('consumer/dist/_headers', '/tools/text/*\n  X-Keep: yes\n/tools/textual/*\n  X-Leak: no\n/*\n  X-Global: scoped\n');
  put('consumer/dist/_redirects', '/tools/text/old /tools/text/new 301\n/tools/textual/old /elsewhere 301\n/* /index.html 200\n/* /fallback 302\n');
  const sd = stageSite(site, { root });
  assert.equal(readFileSync(path.join(sd, 'assets/_headers'), 'utf8'), '/tools/text/*\n  X-Keep: yes\n/tools/text/*\n  X-Global: scoped\n');
  assert.equal(readFileSync(path.join(sd, 'assets/_redirects'), 'utf8'), '/tools/text/old /tools/text/new 301\n/tools/text/* /fallback 302\n');
  assert.equal(scopeRules('/tools/text /new 301\n/tools/text-other /bad 301', site.prefix, '_redirects'), '/tools/text /new 301\n');
});

test('colliding root and prefixed files fail before replacing a previous stage', (t) => {
  const { root, put } = fixture(t);
  put('consumer/dist/index.html', 'root');
  put('consumer/dist/tools/text/index.html', 'nested');
  put('.stage/w/fixture/assets/previous.html', 'keep');
  assert.throws(() => stageSite(site, { root }), /Asset collision/);
  assert.equal(readFileSync(path.join(root, '.stage/w/fixture/assets/previous.html'), 'utf8'), 'keep');
});

test('file-directory destination collisions fail explicitly', (t) => {
  const { root, put } = fixture(t);
  put('consumer/dist/about', 'file');
  put('consumer/dist/tools/text/about/index.html', 'directory');
  assert.throws(() => stageSite(site, { root }), /Asset collision/);
});

test('redirect-only Worker needs no output and retains its separate host', (t) => {
  const { root } = fixture(t);
  const redirectOnly = ['/ https://oriz.in/apps/screen-watch/ 301', '/* https://oriz.in/apps/screen-watch/:splat 301'];
  const sd = stageSite({ name: 'old-host', host: 'screen-watch.oriz.in', redirectOnly }, { root });
  assert.equal(readFileSync(path.join(sd, 'assets/_redirects'), 'utf8'), `${redirectOnly.join('\n')}\n`);
  const config = JSON.parse(readFileSync(path.join(sd, 'wrangler.jsonc'), 'utf8'));
  assert.deepEqual(config.routes, [{ pattern: 'screen-watch.oriz.in', custom_domain: true }]);
  assert.equal(config.assets.not_found_handling, 'none');
});

test('missing output and unknown selected names fail instead of silently succeeding', async (t) => {
  const { root } = fixture(t);
  assert.throws(() => stageSite(site, { root }), /No build output/);
  assert.throws(() => selectSites([site], ['typo']), /Unknown sites: typo/);
  await assert.rejects(deployMain(['--dry', 'typo'], { root, sites: [site] }), /Unknown sites/);
  assert.equal(await deployMain(['--dry', site.name], { root, sites: [site] }), 1);
});

test('dry staging works offline without credential files or a wrangler installation', async (t) => {
  const { root, put } = fixture(t);
  put('consumer/dist/index.html', '<head></head>');
  assert.equal(await deployMain(['--dry', site.name], { root, sites: [site] }), 0);
  assert.equal(readFileSync(path.join(root, '.stage/w/fixture/assets/tools/text/index.html'), 'utf8'), '<head></head>');
  await assert.rejects(deployMain(['--typo'], { root, sites: [site] }), /Unknown options/);
});
