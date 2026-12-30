// Deploy table: static-assets Workers plus explicit legacy-host redirects. Folder = repo name under subs/.
const tool = (x, extra = {}) => ({ name: `oriz-site-tools-${x}`, dir: `subs/oriz-tools/subs/oriz-tools-${x}/site`, prefix: `tools/${x}`, ...extra });
// Existing home-built articles packaged into their owning category Workers.
export const ROOT_ARTICLE_PATHS = [
  'watch/judge-a-video-explainer',
  'find/find-the-official-source',
  'shop/compare-before-you-buy',
  'travel/domestic-trip-checklist',
  'home/monthly-home-safety-check',
  'tech/secure-your-accounts',
  'work/one-page-cv-checklist',
  'causes/check-a-charity-before-you-donate',
];
const cat = (repo, prefix, extra = {}) => {
  const homeArticles = ROOT_ARTICLE_PATHS.filter((article) => article.startsWith(`${prefix}/`));
  return { name: `oriz-site-${prefix}`, dir: `subs/${repo}/site`, prefix, ...(homeArticles.length ? { homeArticles } : {}), ...extra };
};
export const SITES = [
  { name: 'oriz-in', dir: 'site', prefix: '', asIs: true, noRoutes: true },
  cat('oriz-apps', 'apps', { asIs: true }),
  cat('oriz-causes', 'causes', { baseArg: '/causes' }),
  cat('oriz-civic', 'civic'),
  cat('oriz-find', 'find'),
  cat('oriz-health', 'health'),
  cat('oriz-home-living', 'home'),
  cat('oriz-learn', 'learn'),
  { ...cat('oriz-money', 'money'), name: 'oriz-money' },
  cat('oriz-personal', 'personal'),
  // Me site (Worker oriz-site-me at chirag127.com) is NOT deployed from here: it has its own Hono Worker,
  // D1 and Cloudflare Access. Deploy it from its repo with `pnpm run worker:deploy` (2026-12-20).
  // oriz.in/me/* 301s there (site/public/_redirects).
  { ...cat('oriz-play', 'play'), name: 'oriz-play', noBuild: true },
  cat('oriz-read', 'read'),
  cat('oriz-shop', 'shop'),
  cat('oriz-social', 'social'),
  cat('oriz-tech', 'tech'),
  cat('oriz-tools', 'tools'),
  cat('oriz-travel', 'travel'),
  cat('oriz-watch', 'watch'),
  cat('oriz-work', 'work'),
  { name: 'oriz-site-docs', dir: 'subs/oriz-misc/subs/oriz-kit/site', prefix: 'docs' },
  { name: 'oriz-site-guides', dir: 'subs/oriz-read/subs/oriz-read-guides/site', prefix: '', asIs: true, patterns: ['blog', 'guides', 'notes', 'cards', 'dev-tools/cron', 'dev-tools/subnet', 'dev-tools/jwt', 'images/exif', 'images/qr', 'design/contrast', 'design/gradient'] },
  ...['ai', 'audio', 'calc', 'convert', 'design', 'dev', 'files', 'images', 'security', 'text', 'video', 'web'].map((x) => tool(x, x === 'files' ? { asIs: true } : {})),
  { name: 'oriz-site-tools-files-pdf', dir: 'subs/oriz-tools/subs/oriz-tools-files-pdf/site', prefix: 'tools/files/pdf', asIs: true },
  // Independent implementations share one Worker, with only their dedicated app routes.
  { name: 'oriz-independent-apps', sources: [
    ['subs/oriz-tools/subs/oriz-tools-converters-convert', 'convert'],
    ['subs/oriz-tools/subs/oriz-tools-design-color', 'color'],
    ['subs/oriz-tools/subs/oriz-tools-design-diagram', 'diagram'],
    ['subs/oriz-tools/subs/oriz-tools-generators-qr', 'qr'],
    ['subs/oriz-tools/subs/oriz-tools-media-img', 'images'],
    ['subs/oriz-tools/subs/oriz-tools-productivity-invoice', 'invoice'],
    ['subs/oriz-tools/subs/oriz-tools-productivity-resume', 'resume'],
    ['subs/oriz-tools/subs/oriz-tools-security-hash', 'hash'],
    ['subs/oriz-tools/subs/oriz-tools-text-md', 'markdown'],
    ['subs/oriz-tools/subs/oriz-tools-web-dev-dev', 'dev'],
    ['subs/oriz-tools/subs/oriz-tools-web-dev-json', 'json'],
    ['subs/oriz-play/subs/oriz-play-games', 'games'],
    ['subs/oriz-learn/subs/oriz-learn-study-aids-flashcards', 'flashcards'],
  ].map(([repo, slug]) => ({ dir: `${repo}/site`, prefix: `apps/${slug}` })) },
  { name: 'oriz-legacy-app-hosts', noBuild: true, worker: 'scripts/legacy-app-hosts.mjs', hostRedirects: {
    'convert.oriz.in': 'apps/convert',
    'color.oriz.in': 'apps/color',
    'diagram.oriz.in': 'apps/diagram',
    'qr.oriz.in': 'apps/qr',
    'img.oriz.in': 'apps/images',
    'invoice.oriz.in': 'apps/invoice',
    'resume.oriz.in': 'apps/resume',
    'hash.oriz.in': 'apps/hash',
    'md.oriz.in': 'apps/markdown',
    'dev.oriz.in': 'apps/dev',
    'json.oriz.in': 'apps/json',
    'play.oriz.in': 'apps/games',
    'quiz.oriz.in': 'apps/flashcards',
  } },
  // FR-113: screen watch moved to /apps/screen-watch/ (oriz-site-apps). This Worker only sends 301s, path kept.
  { name: 'oriz-site-screen-watch', dir: 'subs/oriz-screen-watch/site', prefix: '', host: 'screen-watch.oriz.in', redirectOnly: ['/ https://oriz.in/apps/screen-watch/ 301', '/* https://oriz.in/apps/screen-watch/:splat 301'] },
];

// Round 1 crawl fixes: money sub-sites, watch order, chat, and redirect generators.
import { existsSync as ex, readdirSync as rd, readFileSync as rf } from 'node:fs';
import { join as j, resolve as rs } from 'node:path';
const R = rs(import.meta.dirname, '..');
const M = 'subs/oriz-money/subs/oriz-money-';
SITES.push(
  { name: 'oriz-site-money-tools', dir: `${M}calculators/site`, prefix: 'money/tools', baseArg: '/money/tools' },
  { name: 'oriz-site-money-broker-compare', dir: `${M}broker-compare/site`, prefix: 'money/broker-compare', baseArg: '/money/broker-compare' },
  { name: 'oriz-site-money-finance-compare', dir: `${M}finance-compare/site`, prefix: 'money/finance-compare', baseArg: '/money/finance-compare' },
  { name: 'oriz-site-money-markets', dir: `${M}markets/site`, prefix: 'money/markets' },
  { name: 'oriz-site-money-cards', dir: `${M}cards/site`, prefix: 'money/cards' },
  { name: 'oriz-site-watch-order', dir: 'subs/oriz-watch/subs/oriz-watch-order/site', prefix: 'watch/order' },
  { name: 'oriz-site-apps-chat', dir: 'subs/oriz-apps/subs/oriz-apps-chat/site', prefix: 'apps/chat', noBuild: true },
);
const byName = Object.fromEntries(SITES.map((s) => [s.name, s]));
byName['oriz-independent-apps'].sources.find((source) => source.prefix === 'apps/images').extraRedirects = () => [
  ['qr', '/tools/images/qr/'],
  ['alt-text', '/tools/ai/alt-text/'],
  ['ai-generate', '/tools/ai/image-generate/'],
  ['compress', '/tools/images/compress/'],
].flatMap(([slug, destination]) => [`/apps/images/${slug} ${destination} 301`, `/apps/images/${slug}/ ${destination} 301`]);
byName['oriz-site-guides'].extraRedirects = () => {
  const base = j(R, 'subs/oriz-read/subs/oriz-read-guides/site/out/blog/study');
  const seen = new Set(); const out = [];
  if (!ex(base)) return out;
  for (const cat of rd(base)) {
    if (!ex(j(base, cat, 'index.html')) && !ex(j(base, cat))) continue;
    let items = []; try { items = rd(j(base, cat)); } catch {}
    for (const slug of items) if (ex(j(base, cat, slug, 'index.html')) && !seen.has(slug)) { seen.add(slug); out.push(`/blog/${slug}/ /blog/study/${cat}/${slug}/ 301`); }
  }
  for (const l of rf(j(R, 'scripts/legacy-redirects.txt'), 'utf8').split(/\r?\n/)) { const m = l.match(/^(\/(?:dev-tools|images|design|cards)\/[a-z0-9-]*)\/? (\S+) 301$/); if (m && /^\/(cards\/|dev-tools\/(cron|subnet|jwt)|images\/(exif|qr)|design\/(contrast|gradient))/.test(m[1] + '/')) { const b = m[1].replace(/\/+$/, ''); out.push(b + ' ' + m[2] + ' 301', b + '/ ' + m[2] + ' 301'); }; }
  return out;
};
byName['oriz-money'].extraRedirects = () => {
  const lines = rf(j(R, 'site/public/_redirects'), 'utf8').split(/\r?\n/).filter((l) => /^\/money\/[a-z0-9-]+\/ \/money\/calculators\//.test(l));
  return [...lines.map((l) => l.replace('/money/calculators/', '/money/tools/calculators/')), '/money/calculators/* /money/tools/calculators/:splat 301'];
};

// Round 2 crawl fixes: prefix root-absolute links that the sub-sites hard-code.
byName['oriz-site-money-tools'].rewrite = (h) => h.replace(/(href|action)="\/(calculators|about|contact|corrections|editorial-policy|methodology|guides|account|dashboard|rss\.xml|atom\.xml)(["\/])/g, '$1="/money/tools/$2$3');
byName['oriz-site-watch-order'].rewrite = (h, out) => {
  const slugs = rd(out).filter((x) => !['watch', '_astro'].includes(x) && ex(j(out, x, 'index.html')));
  const re = new RegExp(`(href)="/(${slugs.join('|')})/`, 'g');
  return h.replace(re, '$1="/watch/order/$2/');
};
byName['oriz-site-apps-chat'].rewrite = (h) => h.replace(/href="\/icons\/icon-192\.png"/g, 'href="/apps/chat/icons/icon.svg"');
byName['oriz-site-money-markets'].extraRedirects = () => ['/money/markets/nifty-signal/ /money/markets/ 301', '/money/markets/mmi/ /money/markets/ 301'];

// Round 2b: legacy single-page redirects are applied inside the guides HTML and the money Worker,
// because legacy Workers still own /text, /dev-tools, /design, /images and /learning.
const legacy = () => {
  const map = new Map();
  for (const l of [...rf(j(R, 'scripts/legacy-redirects.txt'), 'utf8').split(/\r?\n/), ...rf(j(R, 'site/public/_redirects'), 'utf8').split(/\r?\n/)]) {
    const m = l.match(/^(\/[a-z0-9/-]+\/) (\/[a-z0-9/-]+\/) 301$/);
    if (!m || !/^\/(text|dev-tools|documents|images|design|learning|data|money|cards)\//.test(m[1])) continue;
    map.set(m[1], m[2].replace('/money/calculators/', '/money/tools/calculators/'));
  }
  return map;
};
byName['oriz-money'].extraRedirects = () => [
  ...[...legacy()].filter(([a]) => a.startsWith('/money/')).map(([a, b]) => `${a} ${b} 301`),
  '/money/calculators/* /money/tools/calculators/:splat 301',
];
byName['oriz-site-money-markets'].extraRedirects = () => ['/money/markets/nifty-signal/ /money/markets/ 301', '/money/markets/mmi/ /money/markets/ 301', '/money/markets/ipo/ /money/markets/ 301'];
byName['oriz-site-guides'].rewrite = (h) => {
  const map = legacy();
  return h.replace(/href="(\/[a-z0-9/-]+?)\/?"/g, (m, q) => { const p = q + "/"; return map.has(p) ? `href="${map.get(p)}"` : m; });
};

const wo = byName['oriz-site-watch-order'].rewrite;
byName['oriz-site-watch-order'].rewrite = (h, out) => wo(h, out).replace(/(https:\/\/oriz\.in)\/(?!watch\/)([a-z0-9-]+)\//g, (m, o, sl) => (ex(j(out, sl, 'index.html')) ? o + '/watch/order/' + sl + '/' : m));

// Blog hubs: each hub keeps its own existing oriz-blog-* Worker and serves oriz.in/blog/<hub>/.
const G = 'subs/oriz-read/subs/oriz-read-guides/subs/oriz-read-guides-';
const hub = (repo, slug, sub = '') => ({ name: `oriz-blog-${slug}`, dir: `${G}${repo}/site${sub ? '/' + sub : ''}`, prefix: `blog/${slug}` });
SITES.push(
  hub('banking', 'banking'), hub('gov', 'gov'), hub('learn', 'learn'),
  hub('careers', 'careers', 'careers'), hub('careers', 'business', 'business'),
  hub('health', 'health', 'health'), hub('health', 'family', 'family'),
  hub('home', 'home', 'home'), hub('home', 'food', 'food'), hub('home', 'style', 'style'),
  hub('invest', 'invest', 'invest'), hub('invest', 'tax', 'tax'),
  hub('tech', 'tech', 'tech'), hub('tech', 'ai', 'ai'),
  hub('travel', 'travel', 'travel'), hub('travel', 'leisure', 'leisure'),
  hub('livestock', 'livestock'),
);
