// Single source of truth for site facts and the blog hub list. Tool and category lists come from catalog.json.
// Every internal link ends with "/" (trailingSlash: true). App and hub folders are separate Workers on
// path routes under oriz.in, so links to them are plain <a> links (full page loads), not next/link.

export const SITE = {
  name: 'Oriz',
  url: 'https://oriz.in',
  tagline: 'Free tools, guides and open data for India. The tools run in your browser.',
  /** Built from HUBS so the number cannot drift. */
  get description(): string {
    return `Oriz is a free, open-source set of browser tools, plus ${HUBS.length} India-first guide hubs.`;
  },
  licence: 'MIT',
  locale: 'en_IN',
  repo: 'https://github.com/chirag127/oriz-root',
  owner: 'Chirag Singhal',
} as const;

export interface HubEntry {
  readonly slug: string;
  readonly name: string;
  readonly summary: string;
  /** "Your money or your life" topic: primary sources, last-checked dates and a disclaimer on every post. */
  readonly ymyl: boolean;
}

/** The blog hubs. Each hub is its own Worker at /blog/<slug>/. */
export const HUBS: readonly HubEntry[] = [
  {
    slug: 'invest',
    name: 'Investing',
    summary: 'Mutual funds, stocks, gold, bonds and financial planning.',
    ymyl: true,
  },
  {
    slug: 'tax',
    name: 'Tax',
    summary: 'Income tax under the 2025 Act, capital gains, TDS, ITR and NRI tax.',
    ymyl: true,
  },
  {
    slug: 'banking',
    name: 'Banking',
    summary: 'Accounts, deposits, credit cards, credit scores, UPI and insurance.',
    ymyl: true,
  },
  {
    slug: 'careers',
    name: 'Careers',
    summary: 'Salary and CTC, job search, offers, workplace rights and growth.',
    ymyl: false,
  },
  {
    slug: 'business',
    name: 'Business',
    summary: 'GST for sellers, setup and compliance, selling online and creators.',
    ymyl: false,
  },
  {
    slug: 'tech',
    name: 'Tech',
    summary: 'Phones, computers, privacy and security, scams and smart buying.',
    ymyl: false,
  },
  {
    slug: 'ai',
    name: 'AI',
    summary: 'AI assistants, coding agents, local AI, prompts, media and pricing.',
    ymyl: false,
  },
  {
    slug: 'gov',
    name: 'Government and law',
    summary: 'IDs and documents, schemes, consumer rights, RTI and NRI life.',
    ymyl: true,
  },
  {
    slug: 'learn',
    name: 'Learning',
    summary: 'Exams, study skills, science and space, books and reading.',
    ymyl: false,
  },
  {
    slug: 'health',
    name: 'Health',
    summary: 'Healthcare access and costs, mental health, nutrition and fitness.',
    ymyl: true,
  },
  {
    slug: 'family',
    name: 'Family',
    summary: 'Family money, pregnancy and babies, kids, marriage and senior care.',
    ymyl: false,
  },
  {
    slug: 'home',
    name: 'Home and land',
    summary: 'Buying and renting, land records, home improvement, farming and climate.',
    ymyl: false,
  },
  {
    slug: 'livestock',
    name: 'Livestock',
    summary: 'Livestock care, disease prevention, feed, dairy business and government schemes in India.',
    ymyl: true,
  },
  {
    slug: 'food',
    name: 'Food',
    summary: 'Technique, Indian regional cooking, labels and safety, kitchen gear.',
    ymyl: false,
  },
  {
    slug: 'travel',
    name: 'Travel and vehicles',
    summary: 'Cars, driving, India travel, international trips and travel rewards.',
    ymyl: false,
  },
  {
    slug: 'style',
    name: 'Style',
    summary: 'Clothing and fit, skincare, hair, grooming, jewellery and shopping.',
    ymyl: false,
  },
  {
    slug: 'leisure',
    name: 'Leisure',
    summary: 'Movies and TV, music, games, photography and collecting.',
    ymyl: false,
  },
];

export function hubHref(slug: string): string {
  return `/blog/${slug}/`;
}

/** Post URL inside a hub Worker: the hub is served with basePath /blog/<hub>. */
export function postHref(hub: string, slug: string): string {
  return `/blog/${hub}/${slug}/`;
}

export interface ContactAddress {
  readonly role: string;
  readonly user: string;
  readonly note: string;
}

export const CONTACT_ADDRESSES: readonly ContactAddress[] = [
  { role: 'General', user: 'hello', note: 'Questions and feedback.' },
  { role: 'Support', user: 'support', note: 'Bug reports and tool help.' },
  { role: 'Privacy', user: 'privacy', note: 'DPDP data requests and grievances.' },
  { role: 'Security', user: 'security', note: 'Vulnerability reports.' },
  { role: 'Legal', user: 'legal', note: 'Legal notices and takedown requests.' },
];

export function absoluteUrl(path: string): string {
  return new URL(path.startsWith('/') ? path : `/${path}`, SITE.url).href;
}
