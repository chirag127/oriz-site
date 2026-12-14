// llms.txt for oriz.in, generated from the catalog.
import type { APIRoute } from 'astro';
import { AS_OF, CATEGORIES, liveItems, titleOf } from '../lib/catalog';
import { llmsTxt } from '../lib/outputs';
import { HUBS, SITE, hubHref } from '../lib/site';

export const GET: APIRoute = () =>
  new Response(
    llmsTxt({
      name: SITE.name,
      description: SITE.description,
      origin: SITE.url,
      asOf: AS_OF,
      categories: CATEGORIES.map(c => ({ name: c.name, href: c.href, blurb: c.blurb, count: c.count })),
      tools: liveItems('tools').map(t => ({ title: titleOf(t.name), href: t.path })),
      hubs: HUBS.map(h => ({ name: h.name, href: hubHref(h.slug), summary: h.summary })),
    }),
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
