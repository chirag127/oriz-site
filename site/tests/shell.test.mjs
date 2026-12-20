// Build-output check for the kit shell (owner decisions 2026-12-20). Run after `pnpm build`:
//   node --test tests/shell.test.mjs
// Every page uses the kit header, sidebar and footer; no pills; AGPL, never MIT; one search; kit link cards.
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
  test(`${name}: kit header, sidebar and footer`, () => {
    const html = read(file);
    const header = headerOf(html);
    assert.ok(header, 'has the kit header');
    assert.doesNotMatch(header, /rounded-full/, 'no pill classes in the header');
    assert.doesNotMatch(header, /class="[^"]*\bsticky\b/, 'header is not sticky');
    assert.match(html, /<nav aria-label="Oriz sections" class="hidden w-56 shrink-0 border-r/, 'has the kit sidebar');
    assert.match(html, /data-oriz-frame-content/, 'uses the kit page frame');
    const footer = footerOf(html);
    assert.match(footer, /Open source under <a[^>]*>AGPL-3\.0-or-later<\/a>/, 'footer says AGPL-3.0-or-later');
    assert.match(footer, /href="\/legal\/cookies\/">Cookies</, 'legal link is Cookies');
    assert.doesNotMatch(html, /\bMIT\b/, 'no MIT wording on the page');
    assert.doesNotMatch(html, /Cookie policy/, 'no old "Cookie policy" label');
    assert.equal((html.match(/data-oriz-palette-open/g) ?? []).length >= 1, true, 'kit search button');
    assert.doesNotMatch(html, /cmdk-input/, 'no second search box in the page');
  });
}

test('home: categories and every link grid use the kit LinkCard', () => {
  const html = read(PAGES.home);
  const main = between(html, '<main', '</main>');
  assert.match(main, /group\/card flex h-full items-start gap-3 rounded-xl border bg-card p-4/, 'kit LinkCard markup');
  for (const href of ['/tools/', '/blog/', '/money/']) {
    assert.match(main, new RegExp(`<a href="${href}" class="group/card`), `category ${href} is a kit card`);
  }
  assert.doesNotMatch(main, /data-slot="card"/, 'no home-made shadcn Card links in the home grids');
  const sidebar = between(html, '<nav aria-label="Oriz sections"', '</nav>');
  for (const label of ['All categories', 'Tools', 'Money', 'Read']) {
    assert.match(sidebar, new RegExp(`>\\s*${label}\\s*<`), `sidebar lists ${label}`);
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
