// Build-output check for the kit shell (owner decisions 2026-12-20). Run after `pnpm build`:
//   node --test tests/shell.test.mjs
// Every page uses the kit header and footer; inner pages retain the sidebar. MIT; one search; kit link cards.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

const dist = resolve(import.meta.dirname, '../dist');
const read = (path) => readFileSync(resolve(dist, path), 'utf8');
const PAGES = {
  home: 'index.html',
  data: 'data/index.html',
  settings: 'settings/index.html',
  help: 'help/index.html',
  about: 'about/index.html',
  contact: 'contact/index.html',
  legal: 'legal/index.html',
  cookies: 'legal/cookies/index.html',
  terms: 'legal/terms/index.html',
  notFound: '404.html',
};
const between = (html, open, close) => {
  const i = html.indexOf(open);
  if (i < 0) return '';
  const j = html.indexOf(close, i);
  return html.slice(i, j < 0 ? undefined : j + close.length);
};
const headerOf = (html) => between(html, '<header data-oriz-header', '</header>');
const footerOf = (html) => between(html, '<footer', '</footer>');

for (const [name, file] of Object.entries(PAGES)) {
  test(`${name}: kit frame and navigation`, () => {
    const html = read(file);
    const header = headerOf(html);
    assert.ok(header, 'has the kit header');
    assert.doesNotMatch(header, /rounded-full/, 'no pill classes in the header');
    assert.doesNotMatch(header, /class="[^"]*\bsticky\b/, 'header is not sticky');
    const desktop = between(header, '<nav aria-label="Sections"', '</nav>');
    assert.equal((desktop.match(/data-oriz-nav-group/g) ?? []).length, 3, 'three configured disclosure groups');
    for (const href of ['/tools/', '/blog/', '/blog/livestock/', '/help/']) {
      assert.ok(desktop.includes(`href="${href}"`), `header reaches ${href}`);
    }
    assert.doesNotMatch(header, /role="(?:menu|menubar|menuitem)"/, 'native navigation, not an application menu');
    const mobile = between(header, '<nav aria-label="Sections (menu)"', '</nav>');
    const mobileHrefs = [...mobile.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(new Set(mobileHrefs).size, mobileHrefs.length, 'phone menu has no repeated destinations');
    if (name === 'home') {
      assert.doesNotMatch(html, /<nav aria-label="Oriz sections"/, 'homepage does not duplicate category navigation in a sidebar');
      for (const href of ['/settings/', '/notes/', '/data/']) {
        assert.ok(mobileHrefs.includes(href), `phone menu retains ${href}`);
      }
    } else {
      assert.match(html, /<nav aria-label="Oriz sections" class="hidden w-56 shrink-0 border-r/, 'inner pages retain the kit sidebar');
    }
    assert.match(html, /data-oriz-frame-content/, 'uses the kit page frame');
    const footer = footerOf(html);
    assert.match(footer, /Open source under <a[^>]*>MIT<\/a>/, 'footer says MIT');
    assert.match(footer, /href="\/legal\/cookies\/">Cookies</, 'legal link is Cookies');
    assert.doesNotMatch(html, /Cookie policy/, 'no old "Cookie policy" label');
    assert.equal((html.match(/data-oriz-palette-open/g) ?? []).length >= 1, true, 'kit search button');
    assert.doesNotMatch(html, /cmdk-input/, 'no second search box in the page');
  });
}

test('home: categories and every link grid use the kit LinkCard', () => {
  const html = read(PAGES.home);
  const main = between(html, '<main', '</main>');
  assert.match(main, /class="group\/card\b/, 'kit LinkCard markup');
  for (const href of ['/tools/', '/blog/', '/money/']) {
    assert.match(main, new RegExp(`<a href="${href}" class="group/card`), `category ${href} is a kit card`);
  }
  assert.doesNotMatch(main, /data-slot="card"/, 'no home-made shadcn Card links in the home grids');
  assert.match(main, /oriz-landing-hero-directory/, 'homepage opts into the shared directory presentation');
});

test('home: available tasks and tools come before interests', () => {
  const main = between(read(PAGES.home), '<main', '</main>');
  const hero = between(main, '<section class="oriz-landing-hero', '</section>');
  assert.match(hero, /<a href="\/tools\/" class="oriz-landing-action oriz-landing-action-primary"/, 'primary action opens tools');
  assert.match(hero, /<a href="#cats" class="oriz-landing-action oriz-landing-action-secondary"/, 'interests remain reachable');

  const catalog = JSON.parse(readFileSync(resolve(import.meta.dirname, '../src/data/catalog.json'), 'utf8'));
  const liveTools = (catalog.entries.find((entry) => entry.category === 'tools')?.items ?? [])
    .filter((item) => item.status === 'live' && item.reachable !== false);
  const taskPaths = ['/tools/files/', '/tools/images/', '/tools/calc/', '/tools/text/'];
  const tasks = between(hero, '<nav class="oriz-task-panel"', '</nav>');
  for (const path of taskPaths) {
    assert.equal(tasks.includes(`href="${path}"`), liveTools.some((item) => item.path === path), `${path} follows catalog availability`);
  }
  if (taskPaths.some((path) => liveTools.some((item) => item.path === path))) {
    assert.match(tasks, /<a href="\/tools\/" class="oriz-task-panel-footer"/, 'task panel reaches all tools');
  } else {
    assert.equal(tasks, '', 'no empty task panel when selected tools are unavailable');
  }
  const moreTools = liveTools.some((item) => !taskPaths.includes(item.path));
  if (moreTools) {
    assert.ok(main.indexOf('id="popular"') > main.indexOf('id="home-title"'), 'tool sections follow the hero');
    assert.ok(main.indexOf('id="cats"') > main.indexOf('id="popular"'), 'interests follow tool sections');
  } else {
    assert.equal(main.indexOf('id="popular"'), -1, 'no empty tool section');
    assert.ok(main.indexOf('id="cats"') > main.indexOf('id="home-title"'), 'interests follow the hero when there are no more tools');
  }
});

test('legal index: kit link cards with descriptions', () => {
  const main = between(read(PAGES.legal), '<main', '</main>');
  assert.match(main, /<a href="\/legal\/privacy\/" class="group\/card/);
  assert.match(main, /data-oriz-card-description/);
});

test('404: noindex, kit frame', () => {
  const html = read(PAGES.notFound);
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(html, /<h1[^>]*>Page not found<\/h1>/);
});
