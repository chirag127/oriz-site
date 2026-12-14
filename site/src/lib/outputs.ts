// Pure builders for the sitemap index and llms.txt. They take catalog data as arguments, so they can be tested.

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function sitemapIndex(origin: string, asOf: string, sitemaps: readonly string[]): string {
  const paths = ['/sitemap-home.xml', ...sitemaps.filter(p => p !== '/sitemap-home.xml')];
  const rows = [...new Set(paths)].map(
    p => `  <sitemap><loc>${xml(origin + p)}</loc><lastmod>${asOf}</lastmod></sitemap>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</sitemapindex>\n`;
}

export interface LlmsInput {
  name: string;
  description: string;
  origin: string;
  asOf: string;
  categories: readonly { name: string; href: string; blurb: string; count: number }[];
  tools: readonly { title: string; href: string }[];
  hubs: readonly { name: string; href: string; summary: string }[];
}

export function llmsTxt(i: LlmsInput): string {
  const lines = [
    `# ${i.name}`,
    '',
    `> ${i.description}`,
    '',
    `Catalog as of ${i.asOf}. Machine readable: ${i.origin}/catalog.json`,
    '',
    '## Categories',
    '',
  ];
  for (const c of i.categories) lines.push(`- [${c.name}](${i.origin}${c.href}): ${c.blurb}. ${c.count} live.`);
  lines.push('', '## Tools', '');
  for (const t of i.tools) lines.push(`- [${t.title}](${i.origin}${t.href})`);
  lines.push('', '## Guide hubs', '');
  for (const h of i.hubs) lines.push(`- [${h.name}](${i.origin}${h.href}): ${h.summary}`);
  lines.push('', '## Sitemap', '', `- ${i.origin}/sitemap.xml`, '');
  return lines.join('\n');
}
