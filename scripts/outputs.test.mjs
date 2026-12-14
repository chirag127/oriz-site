import { test } from 'node:test';
import assert from 'node:assert/strict';
import { llmsTxt, sitemapIndex } from '../site/src/lib/outputs.ts';

test('sitemap index lists home first, dedupes and escapes', () => {
  const x = sitemapIndex('https://x.test', '2026-01-01', [
    '/a/sitemap.xml',
    '/sitemap-home.xml',
    '/a/sitemap.xml',
    '/b&c/sitemap.xml',
  ]);
  assert.equal((x.match(/<sitemap>/g) ?? []).length, 3);
  assert.ok(x.indexOf('/sitemap-home.xml') < x.indexOf('/a/sitemap.xml'));
  assert.ok(x.includes('b&amp;c'));
  assert.ok(x.includes('<lastmod>2026-01-01</lastmod>'));
});

test('llms.txt lists categories, tools and hubs with the catalog date', () => {
  const t = llmsTxt({
    name: 'N',
    description: 'D',
    origin: 'https://x.test',
    asOf: '2026-01-01',
    categories: [{ name: 'Tools', href: '/tools/', blurb: 'B', count: 3 }],
    tools: [{ title: 'Ai', href: '/tools/ai/' }],
    hubs: [{ name: 'Tax', href: '/blog/tax/', summary: 'S' }],
  });
  assert.ok(t.startsWith('# N\n\n> D'));
  assert.ok(t.includes('- [Tools](https://x.test/tools/): B. 3 live.'));
  assert.ok(t.includes('- [Ai](https://x.test/tools/ai/)'));
  assert.ok(t.includes('- [Tax](https://x.test/blog/tax/): S'));
  assert.ok(t.includes('Catalog as of 2026-01-01'));
});
