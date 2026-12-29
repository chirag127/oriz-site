// Home-built pages, including articles packaged into their category Workers.
import type { APIRoute } from 'astro';
import { ROOT_ARTICLE_PATHS } from '../../../scripts/sites.mjs';
import { CATEGORY_HUBS } from '../lib/hubs.ts';

const ORIGIN = 'https://oriz.in';

export function homeSitemap(files: string[]): string {
  const owned = new Set(ROOT_ARTICLE_PATHS);
  const articles = CATEGORY_HUBS.flatMap((hub) => {
    const path = hub.guide && `${hub.id}/${hub.guide.slug}`;
    return path && owned.has(path) ? [`/${path}/`] : [];
  });
  const paths = [...new Set(files
    .map((f) => f.replace(/^\.\//, '').replace(/index\.astro$/, ''))
    .filter((p) => !p.includes('[') && p !== '404/')
    .map((p) => `/${p}`)
    .concat(['/guides/', '/blog/'], articles))].sort();
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `  <url><loc>${ORIGIN}${p}</loc></url>`).join('\n')}\n</urlset>\n`;
}

export const GET: APIRoute = () => {
  const files = Object.keys(import.meta.glob('./**/index.astro'));
  return new Response(homeSitemap(files), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
