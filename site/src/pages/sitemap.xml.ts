// Sitemap index for oriz.in: the home pages plus every sitemap that answered 200 when the catalog was built.
import type { APIRoute } from 'astro';
import { AS_OF, CATALOG } from '../lib/catalog';
import { sitemapIndex } from '../lib/outputs';
import { SITE } from '../lib/site';

export const GET: APIRoute = () =>
  new Response(sitemapIndex(SITE.url, AS_OF, CATALOG.sitemaps), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
