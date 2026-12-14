// URLs served by the home Worker itself: the static pages of this site.
import type { APIRoute } from 'astro';

const ORIGIN = 'https://oriz.in';
const files = Object.keys(import.meta.glob('./**/index.astro'));

export const GET: APIRoute = () => {
  const paths = files
    .map((f) => f.replace(/^\.\//, '').replace(/index\.astro$/, ''))
    .filter((p) => !p.includes('[') && p !== '404/')
    .map((p) => `/${p}`)
    .concat(['/guides/', '/blog/']).sort();
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `  <url><loc>${ORIGIN}${p}</loc></url>`).join('\n')}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
