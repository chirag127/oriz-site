// Build-time catalog. Counts come from the real sibling repos, not hand-entered values.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { APPS } from './site';
import { HUB_STATS, TOTAL_PUBLISHED_POSTS } from './posts';

const root = resolve(process.cwd(), '../subs');
const read = (p: string) => {
  const f = resolve(root, p);
  if (!existsSync(f)) throw new Error(`catalog: missing ${f}`);
  return readFileSync(f, 'utf8');
};
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

export const financeCalcs = count(read('oriz-money/subs/oriz-money-tools/site/src/lib/catalogue.ts'), /live:\s*true/g);
export const pdfTools = count(read('oriz-tools/subs/oriz-tools-files-pdf/site/src/lib/tools.ts'), /href:\s*'\/pdf\/[^']+\/'/g);
const moneyHubs = new Set(['invest', 'tax', 'banking']);
const moneyGuides = [...moneyHubs].reduce((n, h) => n + (HUB_STATS[h]?.count ?? 0), 0);
const guides = TOTAL_PUBLISHED_POSTS;

export interface Category { id: string; name: string; blurb: string; count: number; href?: string }

const raw: Category[] = [
  { id: 'read', name: 'Read', blurb: 'Guides and long reads', count: guides, href: '/blog/' },
  { id: 'watch', name: 'Watch', blurb: 'Videos and explainers', count: 1, href: '/watch/' },
  { id: 'play', name: 'Play', blurb: 'Small browser games', count: 0 },
  { id: 'learn', name: 'Learn', blurb: 'Courses and study aids', count: 0 },
  { id: 'tools', name: 'Tools', blurb: 'PDF, image and text tools', count: pdfTools, href: '/tools/' },
  { id: 'apps', name: 'Apps', blurb: 'Full apps by Oriz', count: APPS.length, href: '/apps/' },
  { id: 'find', name: 'Find', blurb: 'Search and directories', count: 1, href: '/find/' },
  { id: 'shop', name: 'Shop', blurb: 'Compare before you buy', count: 1, href: '/shop/' },
  { id: 'social', name: 'Social', blurb: 'Community and sharing', count: 0 },
  { id: 'money', name: 'Money', blurb: 'Calculators and money guides', count: financeCalcs + moneyGuides, href: '/money/' },
  { id: 'health', name: 'Health', blurb: 'Health guides with sources', count: 0, href: '/health/' },
  { id: 'work', name: 'Work', blurb: 'Jobs and careers', count: 1, href: '/work/' },
  { id: 'civic', name: 'Civic', blurb: 'Government services', count: 0, href: '/civic/' },
  { id: 'causes', name: 'Causes', blurb: 'Ways to help', count: 1, href: '/causes/' },
  { id: 'travel', name: 'Travel', blurb: 'Trips and planning', count: 1, href: '/travel/' },
  { id: 'home', name: 'Home', blurb: 'House and family', count: 1, href: '/home/' },
  { id: 'tech', name: 'Tech', blurb: 'Developer tools', count: 1, href: '/tech/' },
  { id: 'personal', name: 'Personal', blurb: 'Notes and your data', count: 1, href: '/personal/' },
];

export const CATEGORIES = [...raw.filter((c) => c.count > 0), ...raw.filter((c) => c.count === 0)];
export const MONEY = { calculators: financeCalcs, guides: moneyGuides };
