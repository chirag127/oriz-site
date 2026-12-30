import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync, symlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { stageSite, selectSites, scopeRules } from './stage-sites.mjs';
import { deployMain } from './deploy.mjs';
import { SITES, ROOT_ARTICLE_PATHS } from './sites.mjs';
import { checkCatalog } from './build-catalog.mjs';

function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'oriz-stage-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (name, content) => { const file = path.join(root, name); mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, content); };
  return { root, put };
}
const site = { name: 'fixture', dir: 'consumer', prefix: 'tools/text' };

const composite = { name: 'fixture', sources: [
  { dir: 'first', prefix: 'apps/first' },
  { dir: 'second', prefix: 'apps/second' },
] };

test('home articles package into category routes without taking over hubs or siblings', (t) => {
  const { root, put } = fixture(t);
  const home = SITES.find((entry) => entry.name === 'oriz-in');
  const articles = [
    'watch/judge-a-video-explainer', 'find/find-the-official-source',
    'shop/compare-before-you-buy', 'travel/domestic-trip-checklist',
    'home/monthly-home-safety-check', 'tech/secure-your-accounts',
    'work/one-page-cv-checklist', 'causes/check-a-charity-before-you-donate',
  ];
  assert.deepEqual(ROOT_ARTICLE_PATHS, articles);
  put(`${home.dir}/dist/index.html`, 'home');
  put(`${home.dir}/dist/_astro/shared.css`, 'root stylesheet');
  for (const article of articles) {
    put(`${home.dir}/dist/${article}/index.html`, article);
    put(`${home.dir}/dist/${article}/asset.txt`, `${article} asset`);
  }
  put(`${home.dir}/dist/personal/back-up-your-phone-and-documents/index.html`, 'peer');
  const staged = stageSite(home, { root });
  const routes = JSON.parse(readFileSync(path.join(staged, 'wrangler.jsonc'), 'utf8')).routes;
  assert.deepEqual(routes, [{ pattern: 'oriz.in', custom_domain: true }]);
  const production = JSON.parse(readFileSync(new URL('../site/wrangler.prod.jsonc', import.meta.url), 'utf8'));
  assert.deepEqual(production.routes, routes);
  assert.equal(production.name, home.name);
  assert.deepEqual(production.assets, { directory: './dist', html_handling: 'auto-trailing-slash', not_found_handling: '404-page' });
  assert.equal(readFileSync(path.join(staged, 'assets/_astro/shared.css'), 'utf8'), 'root stylesheet');
  for (const article of articles) {
    const category = article.split('/')[0];
    const child = SITES.find((entry) => entry.prefix === category);
    assert.deepEqual(child.homeArticles, [article]);
    put(`${child.dir}/dist/index.html`, category);
    put(`${child.dir}/dist/${article}-extra/index.html`, `${category} sibling`);
    const childStage = stageSite(child, { root });
    const config = JSON.parse(readFileSync(path.join(childStage, 'wrangler.jsonc'), 'utf8'));
    assert.deepEqual(config.routes, [
      { pattern: `oriz.in/${category}`, zone_name: 'oriz.in' },
      { pattern: `oriz.in/${category}/*`, zone_name: 'oriz.in' },
    ]);
    assert.equal(config.assets.html_handling, 'auto-trailing-slash');
    assert.equal(readFileSync(path.join(childStage, 'assets', category, 'index.html'), 'utf8'), category);
    assert.equal(readFileSync(path.join(childStage, 'assets', `${article}-extra`, 'index.html'), 'utf8'), `${category} sibling`);
    assert.equal(readFileSync(path.join(childStage, 'assets', article, 'asset.txt'), 'utf8'), `${article} asset`);
    for (const suffix of ['', '/', '?utm=test', '/?utm=test']) {
      const url = new URL(`https://oriz.in/${article}${suffix}`);
      const request = `${url.host}${url.pathname}${url.search}`;
      assert.ok(request.startsWith(config.routes[1].pattern.slice(0, -1)), request);
      assert.equal(readFileSync(path.join(childStage, 'assets', url.pathname.replace(/^\/+|\/+$/g, ''), 'index.html'), 'utf8'), article);
    }
  }
  for (const category of ['health', 'civic', 'personal']) {
    assert.equal(SITES.find((entry) => entry.prefix === category).homeArticles, undefined);
  }
});

test('home article staging rejects unsafe paths and preserves prior output on missing or colliding files', (t) => {
  const { root, put } = fixture(t);
  const child = { name: 'fixture', dir: 'consumer', prefix: 'watch', homeArticles: ['watch/article'] };
  put('consumer/dist/index.html', 'category');
  put('.stage/w/fixture/assets/previous.html', 'keep');
  for (const homeArticles of [[], ['watch'], ['watch/*'], ['/watch/article'], ['watch/article/'], ['watch/../article'], ['other/article'], ['watch/article', 'watch/article']]) {
    assert.throws(() => stageSite({ ...child, homeArticles }, { root }), /Invalid home article configuration/);
  }
  for (const change of [{ asIs: true }, { noRoutes: true }, { patterns: ['watch'] }, { host: 'watch.oriz.in' }, { redirectOnly: ['/ / 301'] }]) {
    assert.throws(() => stageSite({ ...child, ...change }, { root }), /Invalid home article configuration/);
  }
  assert.throws(() => stageSite(child, { root }), /Missing home build output/);
  put('site/dist/watch/article/other.txt', 'not an article');
  assert.throws(() => stageSite(child, { root }), /Missing home article/);
  put('site/dist/watch/article/index.html', 'home article');
  put('consumer/dist/watch/article/index.html', 'category article');
  assert.throws(() => stageSite(child, { root }), /Asset collision/);
  assert.equal(readFileSync(path.join(root, 'consumer/dist/watch/article/index.html'), 'utf8'), 'category article');
  assert.equal(readFileSync(path.join(root, '.stage/w/fixture/assets/previous.html'), 'utf8'), 'keep');
});

test('home article staging preserves supplemental source descendants', (t) => {
  const { root, put } = fixture(t);
  const child = { name: 'src', dir: 'consumer', prefix: 'watch', homeArticles: ['watch/article'] };
  put('consumer/dist/index.html', 'category');
  put('site/dist/watch/article/index.html', 'article');
  put('site/src/maintained.ts', 'maintained source');
  assert.throws(() => stageSite(child, { root, stageRoot: path.join(root, 'site') }), /overlaps source directory/);
  assert.equal(readFileSync(path.join(root, 'site/src/maintained.ts'), 'utf8'), 'maintained source');
  assert.equal(readFileSync(path.join(root, 'site/dist/watch/article/index.html'), 'utf8'), 'article');
  assert.deepEqual(readdirSync(path.join(root, 'site/src')), ['maintained.ts']);
  assert.equal(existsSync(path.join(root, 'site/src/wrangler.jsonc')), false);
});

test('home article staging rejects linked source trees without replacing prior output', (t) => {
  for (const linked of ['dist', 'article', 'nested']) {
    const { root, put } = fixture(t);
    const { root: outside, put: putOutside } = fixture(t);
    const child = { name: 'fixture', dir: 'consumer', prefix: 'watch', homeArticles: ['watch/article'] };
    put('consumer/dist/index.html', 'category');
    put('.stage/w/fixture/assets/previous.html', 'keep');
    putOutside('watch/article/index.html', 'outside');
    putOutside('index.html', 'outside');
    const link = linked === 'dist' ? 'site/dist' : linked === 'article' ? 'site/dist/watch/article' : 'site/dist/watch/article/nested';
    if (linked === 'nested') put('site/dist/watch/article/index.html', 'article');
    mkdirSync(path.dirname(path.join(root, link)), { recursive: true });
    symlinkSync(outside, path.join(root, link), process.platform === 'win32' ? 'junction' : 'dir');
    assert.throws(() => stageSite(child, { root }), /Symlink/);
    assert.equal(readFileSync(path.join(root, '.stage/w/fixture/assets/previous.html'), 'utf8'), 'keep');
    assert.equal(readFileSync(path.join(outside, 'index.html'), 'utf8'), 'outside');
  }
});

test('home sitemap includes only the owned existing articles', async () => {
  const { homeSitemap } = await import('../site/src/pages/sitemap-home.xml.ts');
  const xml = homeSitemap(['./index.astro', './help/index.astro', './[cat]/[slug]/index.astro', './404/index.astro']);
  const locations = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  for (const article of ROOT_ARTICLE_PATHS) assert.equal(locations.filter((url) => url === `https://oriz.in/${article}/`).length, 1);
  assert.ok(locations.includes('https://oriz.in/help/'));
  assert.ok(locations.includes('https://oriz.in/'));
  assert.equal(locations.some((url) => /\/(?:health|civic|personal)\//.test(url)), false);
  assert.equal(locations.some((url) => url.includes('[') || url.endsWith('/404/')), false);
});

test('catalog retains manifest-backed Find and Shop items without inventing probes', () => {
  const catalog = JSON.parse(readFileSync(new URL('../site/src/data/catalog.json', import.meta.url), 'utf8'));
  checkCatalog(catalog);
  for (const [category, name, itemPath] of [
    ['/find/', 'Vet helplines', '/find/vet-helplines/'],
    ['/shop/', 'Jan Aushadhi', '/shop/janaushadhi/'],
  ]) {
    const entry = catalog.entries.find((value) => value.path === category);
    assert.deepEqual(entry.items.find((value) => value.path === itemPath), { name, path: itemPath, status: 'live', reachable: null });
    assert.equal(entry.liveCount, entry.items.filter((item) => item.status === 'live' && item.reachable !== false).length);
  }
  assert.equal(catalog.items, catalog.entries.reduce((sum, entry) => sum + entry.liveCount, 0));
});

test('one Worker stages all independent applications and only their exact dedicated routes', (t) => {
  const { root, put } = fixture(t);
  const slugs = ['convert', 'color', 'diagram', 'qr', 'images', 'invoice', 'resume', 'hash', 'markdown', 'dev', 'json', 'games', 'flashcards'];
  const apps = SITES.find((entry) => entry.name === 'oriz-independent-apps');
  assert.ok(apps);
  assert.deepEqual(apps.sources.map((source) => source.prefix), slugs.map((slug) => `apps/${slug}`));
  assert.ok(SITES.length < 70);
  assert.equal(SITES.some((entry) => entry.name.startsWith('oriz-app-')), false);
  for (const source of apps.sources) {
    put(`${source.dir}/dist/index.html`, `<main>${source.prefix}</main>`);
    put(`${source.dir}/dist/${source.prefix}/about/index.html`, `${source.prefix} page`);
    put(`${source.dir}/dist/_astro/app.js`, `export const app = '${source.prefix}';`);
    put(`${source.dir}/dist/404.html`, `${source.prefix} missing`);
    if (source.prefix === 'apps/images') put(`${source.dir}/dist/qr/icon.svg`, '<svg/>');
  }
  const staged = stageSite(apps, { root });
  const assets = path.join(staged, 'assets');
  for (const { prefix } of apps.sources) {
    assert.equal(readFileSync(path.join(assets, prefix, 'index.html'), 'utf8'), `<main>${prefix}</main>`);
    assert.equal(readFileSync(path.join(assets, prefix, 'about/index.html'), 'utf8'), `${prefix} page`);
    assert.equal(readFileSync(path.join(assets, prefix, '_astro/app.js'), 'utf8'), `export const app = '${prefix}';`);
    assert.equal(readFileSync(path.join(assets, prefix, '404.html'), 'utf8'), `${prefix} missing`);
  }
  assert.match(readFileSync(path.join(assets, '404.html'), 'utf8'), /Page not found/);
  assert.equal(readFileSync(path.join(assets, 'apps/images/qr/icon.svg'), 'utf8'), '<svg/>');
  assert.deepEqual(JSON.parse(readFileSync(path.join(staged, 'wrangler.jsonc'), 'utf8')).routes, slugs.flatMap((slug) => [
    { pattern: `oriz.in/apps/${slug}`, zone_name: 'oriz.in' },
    { pattern: `oriz.in/apps/${slug}/*`, zone_name: 'oriz.in' },
  ]));
  assert.equal(existsSync(path.join(assets, 'tools')), false);
  assert.equal(readFileSync(path.join(assets, '_redirects'), 'utf8'), [
    '/apps/images/qr /tools/images/qr/ 301',
    '/apps/images/qr/ /tools/images/qr/ 301',
    '/apps/images/alt-text /tools/ai/alt-text/ 301',
    '/apps/images/alt-text/ /tools/ai/alt-text/ 301',
    '/apps/images/ai-generate /tools/ai/image-generate/ 301',
    '/apps/images/ai-generate/ /tools/ai/image-generate/ 301',
    '/apps/images/compress /tools/images/compress/ 301',
    '/apps/images/compress/ /tools/images/compress/ 301',
    '',
  ].join('\n'));
});

test('Apps packaging preserves its mounted child, root redirects and distinct 404 files', (t) => {
  const { root, put } = fixture(t);
  const apps = SITES.find((entry) => entry.name === 'oriz-site-apps');
  put(`${apps.dir}/dist-worker/apps/index.html`, '<main>Apps directory</main>');
  put(`${apps.dir}/dist-worker/apps/404.html`, 'app missing');
  put(`${apps.dir}/dist-worker/apps/screen-watch/index.html`, '<main>Screen watch</main>');
  put(`${apps.dir}/dist-worker/apps/screen-watch/data/stocks.json`, '{"stocks":[]}');
  put(`${apps.dir}/dist-worker/404.html`, 'root missing');
  put(`${apps.dir}/dist-worker/_redirects`, '/apps/old /tools/ 301\n');
  const staged = stageSite(apps, { root });
  const assets = path.join(staged, 'assets');
  assert.equal(readFileSync(path.join(assets, 'apps/index.html'), 'utf8'), '<main>Apps directory</main>');
  assert.equal(readFileSync(path.join(assets, 'apps/screen-watch/index.html'), 'utf8'), '<main>Screen watch</main>');
  assert.equal(readFileSync(path.join(assets, 'apps/screen-watch/data/stocks.json'), 'utf8'), '{"stocks":[]}');
  assert.equal(readFileSync(path.join(assets, 'apps/404.html'), 'utf8'), 'app missing');
  assert.equal(readFileSync(path.join(assets, '404.html'), 'utf8'), 'root missing');
  assert.equal(readFileSync(path.join(assets, '_redirects'), 'utf8'), '/apps/old /tools/ 301\n');
  assert.equal(existsSync(path.join(assets, 'apps/apps')), false);
  assert.deepEqual(JSON.parse(readFileSync(path.join(staged, 'wrangler.jsonc'), 'utf8')).routes, [
    { pattern: 'oriz.in/apps', zone_name: 'oriz.in' },
    { pattern: 'oriz.in/apps/*', zone_name: 'oriz.in' },
  ]);
});

for (const [name, prefix] of [
  ['oriz-site-tools-files', 'tools/files'],
  ['oriz-site-tools-files-pdf', 'tools/files/pdf'],
]) {
  test(`${name} preserves pre-mounted output and both 404s without remounting`, (t) => {
    const { root, put } = fixture(t);
    const entry = SITES.find((site) => site.name === name);
    assert.equal(entry.prefix, prefix);
    const base = `${entry.dir}/dist-worker`;
    const headers = `/*\n  X-Content-Type-Options: nosniff\n/${prefix}/_astro/*\n  Cache-Control: public, max-age=31536000, immutable\n`;
    const redirects = `/pdf /${prefix}/ 301\n/pdf/* /${prefix}/:splat 301\n`;
    put(`${entry.dir}/dist/index.html`, 'wrong output');
    put(`${base}/index.html`, 'root redirect');
    put(`${base}/404.html`, 'root missing');
    put(`${base}/${prefix}/index.html`, 'mounted home');
    put(`${base}/${prefix}/404.html`, 'mounted missing');
    put(`${base}/${prefix}/_astro/site.css`, 'stylesheet');
    put(`${base}/${prefix}/_astro/site.js`, 'script');
    put(`${base}/${prefix}/pdfjs/wasm/pdf.wasm`, 'pdf asset');
    put(`${base}/_headers`, headers);
    put(`${base}/_redirects`, redirects);
    const staged = stageSite(entry, { root });
    const assets = path.join(staged, 'assets');
    const read = (file) => readFileSync(path.join(assets, file), 'utf8');
    assert.equal(read('index.html'), 'root redirect');
    assert.equal(read('404.html'), 'root missing');
    assert.equal(read(`${prefix}/index.html`), 'mounted home');
    assert.equal(read(`${prefix}/404.html`), 'mounted missing');
    assert.equal(read(`${prefix}/_astro/site.css`), 'stylesheet');
    assert.equal(read(`${prefix}/_astro/site.js`), 'script');
    assert.equal(read(`${prefix}/pdfjs/wasm/pdf.wasm`), 'pdf asset');
    assert.equal(read('_headers'), headers);
    assert.equal(read('_redirects'), redirects);
    assert.equal(existsSync(path.join(assets, prefix, prefix)), false);
    assert.deepEqual(JSON.parse(readFileSync(path.join(staged, 'wrangler.jsonc'), 'utf8')).routes, [
      { pattern: `oriz.in/${prefix}`, zone_name: 'oriz.in' },
      { pattern: `oriz.in/${prefix}/*`, zone_name: 'oriz.in' },
    ]);
  });
}

const legacyHostSite = SITES.find((entry) => entry.name === 'oriz-legacy-app-hosts');
const legacyHostModule = readFileSync(new URL('./legacy-app-hosts.mjs', import.meta.url), 'utf8');

test('one staged legacy-host Worker copies its handler and serves exactly the approved custom domains', async (t) => {
  const { root, put } = fixture(t);
  put(legacyHostSite.worker, legacyHostModule);
  put(`.stage/w/${legacyHostSite.name}/assets/obsolete.html`, 'old');
  put('.stage/w/unrelated/assets/index.html', 'unrelated');
  const sd = stageSite(legacyHostSite, { root });
  const config = JSON.parse(readFileSync(path.join(sd, 'wrangler.jsonc'), 'utf8'));
  assert.equal(config.main, './worker.mjs');
  assert.equal(config.assets, undefined);
  assert.deepEqual(config.routes, [
    'convert', 'color', 'diagram', 'qr', 'img', 'invoice', 'resume', 'hash', 'md', 'dev', 'json', 'play', 'quiz',
  ].map((host) => ({ pattern: `${host}.oriz.in`, custom_domain: true })));
  assert.equal(readFileSync(path.join(sd, 'legacy-app-hosts.mjs'), 'utf8'), legacyHostModule);
  const { default: worker } = await import(pathToFileURL(path.join(sd, config.main)).href);
  assert.equal(worker.fetch(new Request('https://img.oriz.in/?x=1')).headers.get('location'), 'https://oriz.in/apps/images/?x=1');
  assert.equal(worker.fetch(new Request('https://unknown.oriz.in/')).status, 404);
  assert.equal(existsSync(path.join(sd, 'assets')), false);
  assert.equal(readFileSync(path.join(root, '.stage/w/unrelated/assets/index.html'), 'utf8'), 'unrelated');
  assert.deepEqual(readdirSync(path.join(root, '.stage/w')).sort(), [legacyHostSite.name, 'unrelated'].sort());
});

test('legacy-host staging rejects wildcard hosts, unsafe destinations and mixed static configuration', (t) => {
  const { root, put } = fixture(t);
  put(legacyHostSite.worker, legacyHostModule);
  put(`.stage/w/${legacyHostSite.name}/previous.txt`, 'keep');
  for (const hostRedirects of [{}, [], { '*.oriz.in': 'apps/convert' }, { 'convert.oriz.in': 'https://evil.invalid' }, { 'convert.oriz.in': 'apps/../escape' }]) {
    assert.throws(() => stageSite({ ...legacyHostSite, hostRedirects }, { root }), /exact host map|Invalid legacy host or app prefix/);
  }
  for (const change of [{ noBuild: false }, { sources: composite.sources }, { dir: 'consumer' }, { host: 'other.oriz.in' }]) {
    assert.throws(() => stageSite({ ...legacyHostSite, ...change }, { root }), /standalone noBuild entry/);
  }
  assert.equal(readFileSync(path.join(root, `.stage/w/${legacyHostSite.name}/previous.txt`), 'utf8'), 'keep');
  assert.deepEqual(readdirSync(path.join(root, '.stage/w')), [legacyHostSite.name]);
});

test('missing or escaped legacy-host modules preserve the previous stage', (t) => {
  const { root, put } = fixture(t);
  const { root: outside, put: putOutside } = fixture(t);
  put(`.stage/w/${legacyHostSite.name}/previous.txt`, 'keep');
  putOutside('worker.mjs', legacyHostModule);
  assert.throws(() => stageSite(legacyHostSite, { root }), /ENOENT/);
  assert.throws(() => stageSite({ ...legacyHostSite, worker: path.relative(root, path.join(outside, 'worker.mjs')) }, { root }), /escapes owned root/);
  assert.equal(readFileSync(path.join(outside, 'worker.mjs'), 'utf8'), legacyHostModule);
  assert.equal(readFileSync(path.join(root, `.stage/w/${legacyHostSite.name}/previous.txt`), 'utf8'), 'keep');
  assert.deepEqual(readdirSync(path.join(root, '.stage/w')), [legacyHostSite.name]);
});

for (const linked of ['parent', 'entry']) {
  test(`legacy-host staging rejects a linked ${linked} before touching its previous stage`, (t) => {
    const { root, put } = fixture(t);
    const { root: outside, put: putOutside } = fixture(t);
    putOutside('legacy-app-hosts.mjs', legacyHostModule);
    put(`.stage/w/${legacyHostSite.name}/previous.txt`, 'keep');
    if (linked === 'entry') mkdirSync(path.join(root, 'scripts'));
    symlinkSync(outside, path.join(root, linked === 'parent' ? 'scripts' : legacyHostSite.worker), directoryLinkType);
    assert.throws(() => stageSite(legacyHostSite, { root }), /Symlink/);
    assert.equal(readFileSync(path.join(outside, 'legacy-app-hosts.mjs'), 'utf8'), legacyHostModule);
    assert.equal(readFileSync(path.join(root, `.stage/w/${legacyHostSite.name}/previous.txt`), 'utf8'), 'keep');
    assert.deepEqual(readdirSync(path.join(root, '.stage/w')), [legacyHostSite.name]);
  });
}

test('legacy-host staging cannot replace a maintained Worker source subdirectory', (t) => {
  const { root, put } = fixture(t);
  put(legacyHostSite.worker, legacyHostModule);
  put('scripts/maintained/source.mjs', 'keep');
  assert.throws(() => stageSite({ ...legacyHostSite, name: 'maintained' }, { root, stageRoot: path.join(root, 'scripts') }), /overlaps source directory/);
  assert.equal(readFileSync(path.join(root, 'scripts/maintained/source.mjs'), 'utf8'), 'keep');
  assert.equal(readFileSync(path.join(root, legacyHostSite.worker), 'utf8'), legacyHostModule);
  assert.deepEqual(readdirSync(path.join(root, 'scripts')).sort(), ['legacy-app-hosts.mjs', 'maintained']);
});

test('composite rules and HTML rewrites remain source-scoped', (t) => {
  const { root, put } = fixture(t);
  for (const [index, { dir, prefix }] of composite.sources.entries()) {
    const other = composite.sources[1 - index].prefix;
    put(`${dir}/dist/index.html`, dir);
    put(`${dir}/dist/_headers`, `/*\n  X-App: ${dir}\n/${other}/*\n  X-Leak: no\n/${prefix}-other/*\n  X-Leak: no\n`);
    put(`${dir}/dist/_redirects`, `/${prefix}/old /${prefix}/new 301\n/${other}/old /wrong 302\n/* /index.html 200\n`);
  }
  const selected = { ...composite, sources: composite.sources.map((source) => ({
    ...source,
    rewrite: (html, out) => `${html}:${path.basename(path.dirname(out))}`,
    extraRedirects: () => [`/${source.prefix}/extra /${source.prefix}/new 301`, '/elsewhere /wrong 301'],
  })) };
  const sd = stageSite(selected, { root });
  const read = (file) => readFileSync(path.join(sd, 'assets', file), 'utf8');
  assert.equal(read('apps/first/index.html'), 'first:first');
  assert.equal(read('apps/second/index.html'), 'second:second');
  assert.equal(read('_headers'), '/apps/first/*\n  X-App: first\n/apps/second/*\n  X-App: second\n');
  assert.equal(read('_redirects'), '/apps/first/old /apps/first/new 301\n/apps/first/extra /apps/first/new 301\n/apps/second/old /apps/second/new 301\n/apps/second/extra /apps/second/new 301\n');
});

for (const collision of ['mapped file', 'file-directory', 'generated rules']) {
  test(`composite ${collision} collisions preserve the previous stage`, (t) => {
    const { root, put } = fixture(t);
    const selected = { ...composite, sources: [
      { dir: 'first', prefix: collision === 'generated rules' ? '_headers' : 'apps/first' },
      { dir: 'second', prefix: 'apps/first/nested' },
    ] };
    put('first/dist/index.html', 'first');
    put('second/dist/index.html', 'second');
    if (collision === 'mapped file') put('first/dist/nested/index.html', 'collision');
    if (collision === 'file-directory') put('first/dist/nested', 'collision');
    if (collision === 'generated rules') put('second/dist/_headers', '/*\n  X-Test: yes\n');
    put('.stage/w/fixture/assets/previous.html', 'keep');
    put('.stage/w/fixture/wrangler.jsonc', 'previous config');
    assert.throws(() => stageSite(selected, { root }), /Asset collision/);
    assert.deepEqual(readdirSync(path.join(root, '.stage/w/fixture/assets')), ['previous.html']);
    assert.equal(readFileSync(path.join(root, '.stage/w/fixture/assets/previous.html'), 'utf8'), 'keep');
    assert.equal(readFileSync(path.join(root, '.stage/w/fixture/wrangler.jsonc'), 'utf8'), 'previous config');
  });
}

test('a missing composite output cannot omit an application or replace the prior stage', (t) => {
  const { root, put } = fixture(t);
  put('first/dist/index.html', 'first');
  put('.stage/w/fixture/assets/previous.html', 'keep');
  assert.throws(() => stageSite(composite, { root }), /No build output.*second/);
  assert.deepEqual(readdirSync(path.join(root, '.stage/w/fixture/assets')), ['previous.html']);
  assert.equal(readFileSync(path.join(root, '.stage/w/fixture/assets/previous.html'), 'utf8'), 'keep');
});

for (const rulesOnly of [false, true]) {
  test(`an empty composite source cannot disappear from the Worker, rulesOnly=${rulesOnly}`, (t) => {
    const { root, put } = fixture(t);
    put('first/dist/index.html', 'first');
    mkdirSync(path.join(root, 'second/dist'), { recursive: true });
    if (rulesOnly) put('second/dist/_headers', '/*\n  X-Test: yes\n');
    put('.stage/w/fixture/assets/previous.html', 'keep');
    assert.throws(() => stageSite(composite, { root }), /No build assets.*second/);
    assert.equal(readFileSync(path.join(root, '.stage/w/fixture/assets/previous.html'), 'utf8'), 'keep');
    assert.deepEqual(readdirSync(path.join(root, '.stage/w')), ['fixture']);
  });
}

test('composite sources select their own output format and prefer dist-worker', (t) => {
  const { root, put } = fixture(t);
  put('first/dist-worker/index.html', 'worker build');
  put('first/dist/index.html', 'ordinary build');
  put('second/out/index.html', 'export build');
  const sd = stageSite(composite, { root });
  assert.equal(readFileSync(path.join(sd, 'assets/apps/first/index.html'), 'utf8'), 'worker build');
  assert.equal(readFileSync(path.join(sd, 'assets/apps/second/index.html'), 'utf8'), 'export build');
});

test('a composite transformation failure preserves the prior stage', (t) => {
  const { root, put } = fixture(t);
  put('first/dist/index.html', 'first');
  put('second/dist/index.html', 'second');
  put('.stage/w/fixture/assets/previous.html', 'keep');
  const selected = { ...composite, sources: [composite.sources[0], { ...composite.sources[1], rewrite: () => { throw new Error('rewrite failed'); } }] };
  assert.throws(() => stageSite(selected, { root }), /rewrite failed/);
  assert.deepEqual(readdirSync(path.join(root, '.stage/w/fixture/assets')), ['previous.html']);
  assert.equal(readFileSync(path.join(root, '.stage/w/fixture/assets/previous.html'), 'utf8'), 'keep');
});

test('composite copies failing after planning keep the previous assets and config', (t) => {
  const { root, put } = fixture(t);
  put('first/dist/index.html', 'first');
  put('second/dist/index.html', 'second');
  put('.stage/w/fixture/assets/previous.html', 'keep');
  put('.stage/w/fixture/wrangler.jsonc', 'previous config');
  const selected = { ...composite, sources: [composite.sources[0], {
    ...composite.sources[1],
    rewrite: (html) => { rmSync(path.join(root, 'first/dist/index.html')); return html; },
  }] };
  assert.throws(() => stageSite(selected, { root }), /ENOENT/);
  assert.equal(readFileSync(path.join(root, '.stage/w/fixture/assets/previous.html'), 'utf8'), 'keep');
  assert.equal(readFileSync(path.join(root, '.stage/w/fixture/wrangler.jsonc'), 'utf8'), 'previous config');
  assert.deepEqual(readdirSync(path.join(root, '.stage/w')), ['fixture']);
});

test('a complete composite replaces only its previous Worker stage', (t) => {
  const { root, put } = fixture(t);
  put('first/dist/index.html', 'first');
  put('second/dist/index.html', 'second');
  put('.stage/w/fixture/assets/obsolete.html', 'old');
  put('.stage/w/unrelated/assets/index.html', 'unrelated');
  const sd = stageSite(composite, { root });
  assert.equal(existsSync(path.join(sd, 'assets/obsolete.html')), false);
  assert.equal(readFileSync(path.join(sd, 'assets/apps/first/index.html'), 'utf8'), 'first');
  assert.equal(readFileSync(path.join(sd, 'assets/apps/second/index.html'), 'utf8'), 'second');
  assert.equal(readFileSync(path.join(root, '.stage/w/unrelated/assets/index.html'), 'utf8'), 'unrelated');
  assert.deepEqual(readdirSync(path.join(root, '.stage/w')).sort(), ['fixture', 'unrelated']);
});

test('duplicate composite mount routes reject before replacing the old stage', (t) => {
  const { root, put } = fixture(t);
  put('first/dist/index.html', 'first');
  put('second/dist/other.html', 'second');
  put('.stage/w/fixture/assets/previous.html', 'keep');
  const selected = { ...composite, sources: [composite.sources[0], { ...composite.sources[1], prefix: 'apps/first' }] };
  assert.throws(() => stageSite(selected, { root }), /Duplicate source prefix/);
  assert.equal(readFileSync(path.join(root, '.stage/w/fixture/assets/previous.html'), 'utf8'), 'keep');
});

test('composite routes cannot override or omit their source mounts', (t) => {
  const { root, put } = fixture(t);
  put('.stage/w/fixture/assets/previous.html', 'keep');
  for (const change of [{ patterns: ['apps'] }, { prefix: 'apps' }, { host: 'apps.example.invalid' }, { noRoutes: true }, { homeArticles: ['apps/first'] }]) {
    assert.throws(() => stageSite({ ...composite, ...change }, { root }), /Composite Worker routes/);
  }
  for (const sources of [[], null]) {
    assert.throws(() => stageSite({ ...composite, sources }, { root }), /Composite Worker requires sources/);
  }
  assert.equal(readFileSync(path.join(root, '.stage/w/fixture/assets/previous.html'), 'utf8'), 'keep');
});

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

const directoryLinkType = process.platform === 'win32' ? 'junction' : 'dir';

for (const linked of ['second', 'parent', 'dist-worker', 'dist', 'out', 'nested']) {
  test(`a composite rejects linked secondary source ${linked} before changing any stage`, (t) => {
    const { root, put } = fixture(t);
    const { root: outside, put: putOutside } = fixture(t);
    put('first/dist/index.html', 'first');
    putOutside('dist/index.html', 'outside-only');
    putOutside('index.html', 'outside-only');
    putOutside('second/dist/index.html', 'outside-only');
    put('.stage/w/fixture/assets/previous.html', 'keep');
    const source = { ...composite.sources[1], dir: linked === 'parent' ? 'parent/second' : 'second' };
    const link = linked === 'second' || linked === 'parent' ? linked : linked === 'nested' ? 'second/dist/nested' : `second/${linked}`;
    mkdirSync(path.dirname(path.join(root, link)), { recursive: true });
    symlinkSync(outside, path.join(root, link), directoryLinkType);
    assert.throws(() => stageSite({ ...composite, sources: [composite.sources[0], source] }, { root }), /Symlink/);
    assert.equal(readFileSync(path.join(outside, 'index.html'), 'utf8'), 'outside-only');
    assert.deepEqual(readdirSync(path.join(root, '.stage/w/fixture/assets')), ['previous.html']);
    assert.equal(readFileSync(path.join(root, '.stage/w/fixture/assets/previous.html'), 'utf8'), 'keep');
  });
}

test('a composite rejects an escaped secondary source without changing the prior stage', (t) => {
  const { root, put } = fixture(t);
  const { root: outside, put: putOutside } = fixture(t);
  put('first/dist/index.html', 'first');
  putOutside('dist/index.html', 'outside-only');
  put('.stage/w/fixture/assets/previous.html', 'keep');
  const selected = { ...composite, sources: [composite.sources[0], { ...composite.sources[1], dir: path.relative(root, outside) }] };
  assert.throws(() => stageSite(selected, { root }), /escapes owned root/);
  assert.equal(readFileSync(path.join(outside, 'dist/index.html'), 'utf8'), 'outside-only');
  assert.deepEqual(readdirSync(path.join(root, '.stage/w/fixture/assets')), ['previous.html']);
  assert.equal(readFileSync(path.join(root, '.stage/w/fixture/assets/previous.html'), 'utf8'), 'keep');
});

for (const [dir, stage, name] of [
  ['second', '.', 'second'],
  ['second/nested', '.', 'second'],
  ['second', 'second', 'dist'],
  ['second', 'second/dist/staged', 'fixture'],
]) {
  test(`composite rejects secondary source overlap ${dir} -> ${stage}/${name}`, (t) => {
    const { root, put } = fixture(t);
    put('first/dist/index.html', 'first');
    put(`${dir}/dist/index.html`, 'second');
    put(`${stage}/${name}/previous.txt`, 'keep');
    const selected = { ...composite, name, sources: [composite.sources[0], { ...composite.sources[1], dir }] };
    assert.throws(() => stageSite(selected, { root, stageRoot: path.join(root, stage) }), /overlaps (source directory|build output)/);
    assert.equal(readFileSync(path.join(root, stage, name, 'previous.txt'), 'utf8'), 'keep');
    assert.equal(readFileSync(path.join(root, dir, 'dist/index.html'), 'utf8'), 'second');
    assert.equal(existsSync(path.join(root, stage, name, 'assets')), false);
  });
}

for (const mode of ['single', 'redirect-only', 'composite']) {
  for (const [name, file] of [['src', 'module.mjs'], ['dist', 'index.html']]) {
    test(`preserves source descendants when staging into ${name}, ${mode}`, (t) => {
      const { root, put } = fixture(t);
      const dir = mode === 'composite' ? 'second' : 'consumer';
      put(`${dir}/dist-worker/index.html`, 'preferred build');
      put(`${dir}/${name}/${file}`, 'maintained content');
      put(`${dir}/source.txt`, 'source root');
      if (mode === 'composite') put('first/dist/index.html', 'first');
      const selected = mode === 'composite'
        ? { ...composite, name }
        : { ...site, name, ...(mode === 'redirect-only' ? { redirectOnly: ['/ https://example.invalid/ 301'] } : {}) };
      const stageRoot = path.join(root, dir);
      const before = readdirSync(stageRoot);
      assert.throws(() => stageSite(selected, { root, stageRoot }), /overlaps source directory/);
      assert.equal(readFileSync(path.join(stageRoot, name, file), 'utf8'), 'maintained content');
      assert.equal(readFileSync(path.join(stageRoot, 'dist-worker/index.html'), 'utf8'), 'preferred build');
      assert.equal(readFileSync(path.join(stageRoot, 'source.txt'), 'utf8'), 'source root');
      assert.deepEqual(readdirSync(stageRoot), before);
      assert.deepEqual(readdirSync(path.join(stageRoot, name)), [file]);
      assert.equal(existsSync(path.join(stageRoot, name, 'assets')), false);
      assert.equal(existsSync(path.join(stageRoot, name, 'wrangler.jsonc')), false);
    });
  }
}

for (const output of ['dist-worker', 'dist', 'out']) {
  test(`rejects linked ${output} source roots without copying outside assets`, (t) => {
    const { root, put } = fixture(t);
    const { root: outside, put: putOutside } = fixture(t);
    putOutside('secret.html', 'outside-only');
    put('.stage/w/fixture/assets/previous.html', 'keep');
    mkdirSync(path.join(root, 'consumer'));
    symlinkSync(outside, path.join(root, 'consumer', output), directoryLinkType);
    assert.throws(() => stageSite(site, { root }), /Symlink/);
    assert.equal(readFileSync(path.join(outside, 'secret.html'), 'utf8'), 'outside-only');
    assert.deepEqual(readdirSync(path.join(root, '.stage/w/fixture/assets')), ['previous.html']);
  });
}

for (const linked of ['consumer', 'parent']) {
  test(`rejects linked site directory component ${linked}`, (t) => {
    const { root, put } = fixture(t);
    const { root: outside, put: putOutside } = fixture(t);
    const dir = linked === 'consumer' ? 'consumer' : 'parent/consumer';
    putOutside(linked === 'consumer' ? 'dist/index.html' : 'consumer/dist/index.html', 'outside-only');
    put('.stage/w/fixture/assets/previous.html', 'keep');
    symlinkSync(outside, path.join(root, linked), directoryLinkType);
    assert.throws(() => stageSite({ ...site, dir }, { root }), /Symlink/);
    assert.equal(readFileSync(path.join(outside, linked === 'consumer' ? 'dist/index.html' : 'consumer/dist/index.html'), 'utf8'), 'outside-only');
    assert.deepEqual(readdirSync(path.join(root, '.stage/w/fixture/assets')), ['previous.html']);
  });
}

for (const linked of ['.stage', '.stage/w', '.stage/w/fixture', '.stage/w/fixture/assets']) {
  for (const redirect of [false, true]) {
    test(`rejects linked staging component ${linked}, redirect-only=${redirect}`, (t) => {
      const { root, put } = fixture(t);
      const { root: outside, put: putOutside } = fixture(t);
      put('consumer/dist/index.html', 'inside');
      putOutside('sentinel.txt', 'keep');
      mkdirSync(path.dirname(path.join(root, linked)), { recursive: true });
      symlinkSync(outside, path.join(root, linked), directoryLinkType);
      const selected = redirect ? { name: site.name, redirectOnly: ['/ https://example.invalid/ 301'] } : site;
      assert.throws(() => stageSite(selected, { root }), /Symlink/);
      assert.equal(readFileSync(path.join(outside, 'sentinel.txt'), 'utf8'), 'keep');
      assert.deepEqual(readdirSync(outside), ['sentinel.txt']);
    });
  }
}

test('rejects escaped source and staging roots without modifying outside files', (t) => {
  const { root, put } = fixture(t);
  const { root: outside, put: putOutside } = fixture(t);
  put('consumer/dist/index.html', 'inside');
  putOutside('dist/index.html', 'outside-only');
  putOutside('fixture/assets/sentinel.txt', 'keep');
  assert.throws(() => stageSite({ ...site, dir: path.relative(root, outside) }, { root }), /escapes owned root/);
  for (const selected of [site, { name: site.name, redirectOnly: ['/ https://example.invalid/ 301'] }]) {
    assert.throws(() => stageSite(selected, { root, stageRoot: outside }), /escapes owned root/);
  }
  assert.equal(readFileSync(path.join(outside, 'fixture/assets/sentinel.txt'), 'utf8'), 'keep');
  assert.deepEqual(readdirSync(path.join(outside, 'fixture/assets')), ['sentinel.txt']);
  assert.equal(existsSync(path.join(root, '.stage')), false);
});

for (const redirect of [false, true]) {
  test(`rejects staging through the owned root's parent, redirect-only=${redirect}`, (t) => {
    const { root: sandbox, put } = fixture(t);
    const root = path.join(sandbox, 'owned');
    put('owned/sentinel.txt', 'root');
    put('owned/consumer/dist/index.html', 'source');
    put('outside.txt', 'outside');
    const selected = { ...site, name: 'owned', ...(redirect ? { redirectOnly: ['/ https://example.invalid/ 301'] } : {}) };
    assert.throws(() => stageSite(selected, { root, stageRoot: sandbox }), /escapes owned root/);
    assert.equal(readFileSync(path.join(root, 'sentinel.txt'), 'utf8'), 'root');
    assert.equal(readFileSync(path.join(root, 'consumer/dist/index.html'), 'utf8'), 'source');
    assert.equal(readFileSync(path.join(sandbox, 'outside.txt'), 'utf8'), 'outside');
    assert.equal(existsSync(path.join(root, 'assets')), false);
  });

  for (const [label, dir, stage, name] of [
    ['source equality', 'consumer', '.', 'consumer'],
    ['source ancestor', 'consumer/nested', '.', 'consumer'],
    ['build equality', 'consumer', 'consumer', 'dist'],
    ['inside build output', 'consumer', 'consumer/dist/staged', 'fixture'],
  ]) {
    test(`rejects ${label} staging overlap, redirect-only=${redirect}`, (t) => {
      const { root: sandbox, put } = fixture(t);
      const root = path.join(sandbox, 'owned');
      put('owned/sentinel.txt', 'root');
      put(`owned/${dir}/source.txt`, 'source');
      put(`owned/${dir}/dist/index.html`, 'build');
      put('outside.txt', 'outside');
      const destination = path.join(root, stage, name);
      mkdirSync(destination, { recursive: true });
      writeFileSync(path.join(destination, 'previous.txt'), 'previous');
      const selected = { ...site, name, dir, ...(redirect ? { redirectOnly: ['/ https://example.invalid/ 301'] } : {}) };
      assert.throws(() => stageSite(selected, { root, stageRoot: path.join(root, stage) }), /overlaps (source directory|build output)/);
      assert.equal(readFileSync(path.join(root, 'sentinel.txt'), 'utf8'), 'root');
      assert.equal(readFileSync(path.join(root, dir, 'source.txt'), 'utf8'), 'source');
      assert.equal(readFileSync(path.join(root, dir, 'dist/index.html'), 'utf8'), 'build');
      assert.equal(readFileSync(path.join(sandbox, 'outside.txt'), 'utf8'), 'outside');
      assert.equal(readFileSync(path.join(destination, 'previous.txt'), 'utf8'), 'previous');
      assert.equal(existsSync(path.join(destination, 'assets')), false);
    });
  }
}

test('dry staging works offline without credential files or a wrangler installation', async (t) => {
  const { root, put } = fixture(t);
  put('consumer/dist/index.html', '<head></head>');
  assert.equal(await deployMain(['--dry', site.name], { root, sites: [site] }), 0);
  assert.equal(readFileSync(path.join(root, '.stage/w/fixture/assets/tools/text/index.html'), 'utf8'), '<head></head>');
  await assert.rejects(deployMain(['--typo'], { root, sites: [site] }), /Unknown options/);
});
