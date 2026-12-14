// Sitemap index for oriz.in: the home pages plus the sitemap of every deployed Worker.
// Only sitemaps that answer 200 on oriz.in are listed (checked 2026-12-14).
import type { APIRoute } from 'astro';

const ORIGIN = 'https://oriz.in';
const HUBS_WITH_SITEMAP = ['invest', 'tax', 'banking', 'careers', 'business', 'tech', 'learn', 'health', 'family', 'home', 'food', 'travel', 'style', 'leisure'];
const PATHS = [
  '/sitemap-home.xml',
  '/learn/sitemap.xml',
  '/play/sitemap.xml',
  '/money/cards/sitemap.xml',
  '/money/tools/sitemap-index.xml',
  '/money/broker-compare/sitemap-index.xml',
  '/money/finance-compare/sitemap-index.xml',
  '/apps/chat/sitemap-index.xml',
  '/tools/files/pdf/sitemap-index.xml',
  '/tools/files/sitemap-index.xml',
  '/tools/design/sitemap-index.xml',
  '/tools/dev/sitemap-index.xml',
  ...HUBS_WITH_SITEMAP.map((h) => (h === 'home' ? `/blog/${h}/sitemap-index.xml` : `/blog/${h}/sitemap.xml`)),
];

export const GET: APIRoute = () => {
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${PATHS.map((p) => `  <sitemap><loc>${ORIGIN}${p}</loc></sitemap>`).join('\n')}\n</sitemapindex>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
