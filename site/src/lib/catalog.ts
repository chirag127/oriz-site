// Build-time catalog. Every count and tool list on the home page, the category hubs and /data/
// comes from site/src/data/catalog.json (built from each child repo's oriz.json by scripts/build-catalog.mjs).
import data from '../data/catalog.json';
import { CATEGORY_HUBS } from './hubs';
import { HUB_STATS, TOTAL_PUBLISHED_POSTS } from './posts';

export interface CatalogItem {
  name: string;
  path: string;
  status: string;
  reachable: boolean | null;
}
export interface CatalogEntry {
  name: string;
  path: string;
  category: string;
  description: string;
  status: string;
  icon: string;
  reachable: boolean | null;
  liveCount: number;
  items: CatalogItem[];
}
export interface Catalog {
  asOf: string;
  categories: number;
  items: number;
  hubs: string[];
  sitemaps: string[];
  entries: CatalogEntry[];
}

export const CATALOG = data as unknown as Catalog;
/** Date the catalog was built (YYYY-MM-DD). Shown wherever a count is shown. */
export const AS_OF: string = CATALOG.asOf;

const entryOf = (id: string): CatalogEntry | undefined => CATALOG.entries.find((e) => e.category === id);

/** Live items of a category that answered 200 when the catalog was built. */
export const liveItems = (id: string): CatalogItem[] =>
  (entryOf(id)?.items ?? []).filter((i) => i.status === 'live' && i.reachable !== false);

/** Folder names such as "files pdf" become a readable title. */
export const titleOf = (name: string): string => name.toLowerCase() === 'ai' ? 'AI' : name.charAt(0).toUpperCase() + name.slice(1);

/** One-line card descriptions for live items, from each sub-site's package description. */
const ITEM_BLURBS: Record<string, string> = {
  '/tools/ai/': 'Rewrite, summarize, fix grammar, translate and write alt text.',
  '/tools/audio/': 'Text to speech, convert, trim, record and transcribe audio.',
  '/tools/calc/': 'Percentage, age, date, BMI, CGPA and fuel cost calculators.',
  '/tools/convert/': 'Data formats, units, number bases, time zones and Markdown.',
  '/tools/design/': 'Colour palettes, type scales, font pairs and brand kits.',
  '/tools/dev/': 'Regex, diff, SQL, timestamps, UUIDs and URL encoding.',
  '/tools/files/': 'PDF, invoice and resume tools.',
  '/tools/images/': 'Compress, resize, crop, convert and make passport photos.',
  '/tools/security/': 'Passwords, strength checks, hashes, AES and TOTP codes.',
  '/tools/text/': 'Count, clean and change text.',
  '/tools/video/': 'Compress, trim, convert, make GIFs and record your screen.',
  '/tools/web/': 'Meta tags, Open Graph, robots.txt, sitemaps, UTM and JSON-LD.',
  '/watch/order/': 'Legal watch orders, a watchlist and your progress.',
};

/** Card description for a live item. Unknown items get a plain line that says where they live. */
export const blurbOf = (item: CatalogItem, group: string): string =>
  ITEM_BLURBS[item.path] ?? `${titleOf(item.name)} in Oriz ${group}. Runs in your browser.`;

export interface Category {
  id: string;
  name: string;
  blurb: string;
  count: number;
  href: string;
  items: CatalogItem[];
}

const META = [
  { id: 'read', name: 'Read', blurb: 'Guides and long reads', href: '/blog/' },
  { id: 'watch', name: 'Watch', blurb: 'Videos and explainers' },
  { id: 'play', name: 'Play', blurb: 'Small browser games' },
  { id: 'learn', name: 'Learn', blurb: 'Courses and study aids' },
  { id: 'tools', name: 'Tools', blurb: 'PDF, image and text tools' },
  { id: 'apps', name: 'Apps', blurb: 'Full apps by Oriz' },
  { id: 'find', name: 'Find', blurb: 'Search and directories' },
  { id: 'shop', name: 'Shop', blurb: 'Compare before you buy' },
  { id: 'social', name: 'Social', blurb: 'Community and sharing' },
  { id: 'money', name: 'Money', blurb: 'Calculators and money guides' },
  { id: 'health', name: 'Health', blurb: 'Health guides with sources' },
  { id: 'work', name: 'Work', blurb: 'Jobs and careers' },
  { id: 'civic', name: 'Civic', blurb: 'Government services' },
  { id: 'causes', name: 'Causes', blurb: 'Ways to help' },
  { id: 'travel', name: 'Travel', blurb: 'Trips and planning' },
  { id: 'home', name: 'Home & living', blurb: 'House and family' },
  { id: 'tech', name: 'Tech', blurb: 'Developer tools' },
  { id: 'personal', name: 'Personal', blurb: 'Notes and your data' },
] as const;

/** Blog hubs whose posts count toward Money. */
const MONEY_HUBS = ['invest', 'tax', 'banking'] as const;
export const MONEY_GUIDES: number = MONEY_HUBS.reduce((n, h) => n + (HUB_STATS[h]?.count ?? 0), 0);

function countOf(id: string): number {
  if (id === 'read') return TOTAL_PUBLISHED_POSTS;
  const guide = CATEGORY_HUBS.some((h) => h.id === id && h.guide) ? 1 : 0;
  return liveItems(id).length + guide + (id === 'money' ? MONEY_GUIDES : 0);
}

const raw: Category[] = META.map((m) => ({
  ...m,
  href: 'href' in m ? m.href : `/${m.id}/`,
  count: countOf(m.id),
  items: liveItems(m.id),
}));

/** Categories with something live first, then the coming-soon ones. */
export const CATEGORIES: Category[] = [...raw.filter((c) => c.count > 0), ...raw.filter((c) => c.count === 0)];

export const categoryOf = (id: string): Category | undefined => raw.find((c) => c.id === id);

/** Every live tool, section and calculator group across the catalog. */
export const ALL_LIVE_ITEMS: (CatalogItem & { group: string })[] = CATALOG.entries.flatMap((e) =>
  e.items.filter((i) => i.status === 'live' && i.reachable !== false).map((i) => ({ ...i, group: e.name })),
);
