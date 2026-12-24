# ORIZ PRD (Product Requirements Document)

Version: 1.1, 2026-12-16. Owner: Chirag Singhal.
Status: Approved
Approved by: Chirag Singhal
License: MIT for original ORIZ code. Third-party code retains its upstream license.

How to edit: the owner edits this file directly. Claude reads it on every loop.

---

## 1. Product summary

ORIZ (<https://oriz.in>) is one free, static website with many sections. It aims to give a person in India everything they need from the web in one place:

- tools, calculators and small apps that we build;
- guides and blogs that explain topics in plain words;
- reviews of other websites, saying which ones to use and which to avoid, when we cannot build the thing ourselves;
- learning material and legal watch guides.

Most things run in the browser. Server parts are allowed when needed (owner, 2026-12-20), with portable code (Hono, plain SQL, env config, Docker) that can run on Cloudflare, the Oracle VPS or another host.

### 1.1 Non-goals

- No Next.js anywhere.
- No host lock-in. Servers, Workers with code, D1 and cron jobs are allowed (owner, 2026-12-20), but code must stay portable and move between hosts, with fallback when one host fails. Free plans only.
- No unlicensed media and no embeds from unlicensed sources.
- No tracking, fingerprinting or data sale without clear consent.
- No dark patterns (for example blocking the back button).
- No paid service unless the owner approves the cost.

### 1.2 Goals

Product:

1. One domain, one look, path-based sections (for example `/tools/files/merge-pdf/`).
2. Very large and complete: hundreds of tools and thousands of guide pages, covering every category users need, with no big gaps.
3. Beautiful, engaging design that keeps users on the site through related links, next steps and "continue" sections.
4. Fast, installable (PWA), works offline where possible, on every device and network.
5. Accessible and inclusive for people of all abilities and backgrounds.
6. Accurate, up-to-date content with cited sources and a clear note on how content is made and paid for.

Accounts and data:
7. Good user accounts on free BaaS (Firebase sign-in), with settings, notes, watchlist and progress synced to the user's own Google Drive across devices.
8. Collect as much useful data as users agree to, with clear consent. Ask clearly and let them say no.
9. Privacy and security first: no secrets in code, safe handling of every piece of data.

Money:
10. Free to run: Cloudflare free plan, GitHub free plan, free APIs only. Development tools free too.
11. Maximum revenue through ethical means: ads, affiliate links, donations and paid options.
12. Many free options for everyone, and many paid options for those who want more.

Engineering:
13. Easy to grow, maintain and scale: every part is its own repo with the same layout.
14. Reliable and resilient: no broken links, quick recovery from failures.
15. Works well with other tools and platforms (sitemaps, `llms.txt`, open data formats).

Community:
16. Original code is open source under MIT. Anyone may use, change and contribute under the license terms.
17. Community help, feedback and contributions shape the site.
18. Open decisions: changes and plans are published.

Values (not checked by the build loop): environmentally conscious, innovative, collaborative, adaptive.

### 1.3 Users

| User | Needs |
| --- | --- |
| Student in India | NCERT books, quizzes, mock tests, study tools |
| Office worker | PDF, image, text and file tools, salary and tax guides |
| Investor | Calculators, market data, card and broker comparisons |
| Family member | Health, home, government and legal guides in plain words |
| Developer | JSON, regex, hash, JWT and other dev tools |
| Viewer | Legal places to watch, watch orders, watchlist |
| Shopper | Trusted stores, price and value guides, shop apps |
| Owner | Simple upkeep, live data, no bills |

---

## 2. Information architecture

### 2.1 Categories (18)

`read, watch, play, learn, tools, apps, find, shop, social, money, health, work, civic, causes, travel, home, tech, personal`

Rules:

- Exactly 3 levels at most: category, subcategory, item.
- Each level that is a real site is its own repo.
- When a level is too hard to build as a tool, it becomes a guide or review page with ads and affiliate links (stop rule).
- Every app goes in the category it fits. Apps that fit no category go under `/apps/`.

### 2.2 Paths

| Path | Contents |
| --- | --- |
| `/` | Home: categories, live counts, latest items |
| `/settings/` `/help/` `/data/` `/notes/` | Root pages |
| `/guides/` and `/blog/<hub>/` | 16 guide hubs |
| `/tools/<sub>/<tool>/` | 12 subs, 104+ tools |
| `/money/calculators/` `/money/cards/` `/money/markets/` | Finance |
| `/learn/` | NCERT, quizzes, mock tests, flashcards |
| `/apps/` `/apps/chat/` `/apps/screen-watch/` | Apps hub and apps |
| `/watch/` `/watch/order/` | Legal watch reviews and watch orders |
| `/shop/<app>/` | Shop apps (for example Pashu Sathi, JanAushadhi store) |
| other categories | One hub page each, growing per research plans |

### 2.3 Tools subcategories

files, images, video, audio, text, dev, design, convert, calc, security, ai, web.

---

## 3. Repository and folder structure

### 3.1 Layout rule

- Top repo: `oriz-site` (local `C:/ws/repos/own/public/oriz-site`). The name `oriz-in` is retired on GitHub.
- Every repo has `site/` (its website) and `subs/` (child repos as git submodules). Leaves keep `subs/.gitkeep`.
- Repo name = `oriz-` plus the full path joined with dashes. Folder name = repo name.
- GitHub stays flat under `chirag127`. Only the local checkout is nested.
- Supporting repos (kit, status) live in one repo `oriz-misc`, so the folder-equals-repo rule holds.
- Exception kept: `oriz-home-living`.

### 3.2 Tree (target)

```
oriz-site/
  site/                              home and root pages (Astro)
  scripts/                           build-catalog, deploy, sites.mjs, crawl
  subs/
    oriz-misc/        subs/ oriz-kit, oriz-status
    oriz-read/        subs/ oriz-read-guides/ subs/ oriz-read-guides-<n>
    oriz-watch/       subs/ oriz-watch-order
    oriz-play/        subs/ oriz-play-games
    oriz-learn/       subs/ oriz-learn-<n>
    oriz-tools/       subs/ oriz-tools-<12 subs>
    oriz-apps/        subs/ oriz-apps-chat, oriz-apps-native, oriz-apps-screen-watch
    oriz-find/        subs/ oriz-find-<n>
    oriz-shop/        subs/ oriz-shop-pashu-sathi, oriz-shop-janaushadhi, oriz-shop-<n>
    oriz-social/      subs/ oriz-social-<n>
    oriz-money/       subs/ oriz-money-calculators, oriz-money-cards, oriz-money-markets,
                            oriz-money-ipo, oriz-money-mmi, oriz-money-nifty-signal,
                            oriz-money-broker-compare, oriz-money-finance-compare
    oriz-health/      subs/ oriz-health-<n>
    oriz-work/        subs/ oriz-work-<n>
    oriz-civic/       subs/ oriz-civic-<n>
    oriz-causes/      subs/ oriz-causes-<n>
    oriz-travel/      subs/ oriz-travel-<n>
    oriz-home-living/ subs/ oriz-home-living-<n>
    oriz-tech/        subs/ oriz-tech-<n>
    oriz-personal/    subs/ oriz-personal-<n>
```

### 3.3 Moves and cleanup owed

- FR-110 PARTIAL. `chirag127/oriz-misc` created (0074ebb) and added at `subs/oriz-misc` with kit and status inside; kit builds there; build-catalog reads container repos (tests pass). Still owed: consumer path rewrites (Step 3), CI and sites.mjs kit paths, then removing the old `subs/oriz-kit` and `subs/oriz-status` (owner approved, 2026-12-17).
- FR-111 PARTIAL. GitHub renames done (2026-12-17); local moves staged, not committed; reassigned from ws-e5 (exited) to ws-fe. Move ipo, mmi and nifty-signal from under `oriz-money-markets` to `oriz-money`, renamed `oriz-money-ipo`, `-mmi`, `-nifty-signal`, with 301 redirects.
- FR-112 TODO. Rename `oriz-money-tools` to `oriz-money-calculators`.
- FR-113 DONE (2026-12-17). `oriz-apps-screen-watch` (463e4d7) is live at `/apps/screen-watch/` (curl 200, data 200). `screen-watch.oriz.in/*` returns 301 to `https://oriz.in/apps/screen-watch/:splat` (curl checked) from a redirect-only Worker. Worker count unchanged. Old repo `oriz-screen-watch` is now unused (for FR-115).
- FR-114 DONE (2026-12-17). JanAushadhi: `oriz-shop-janaushadhi` (324549e, Astro, catalog only) is live at `/shop/janaushadhi/` (curl 200), copied into the shop Worker by oriz-shop 9e2965c. Livestock guide hub `oriz-read-guides-livestock` (12ee65c) is live at `/blog/livestock/` (curl 200) on Worker `oriz-blog-livestock`. Pashu Sathi: owner chose no separate app; its parts are live (2026-12-17, curl 200): `/tools/calc/livestock-vaccination/`, `/feed-calculator/`, `/dairy-profit/`, `/find/vet-helplines/`, livestock schemes in `/civic/`. The livestock guide hub still has to be nested under `oriz-read-guides`.
- FR-115 PARTIAL. Owner chose archive, not delete (2026-12-17). Archived: oriz-guides-ai, -business, -family, -food, -leisure, -style, -tax, oriz-tools-text-case, oriz-tools-generators-name (oriz-money-markets-tools was already archived). Also archived: oriz-muse, oriz-persona (their merged copies in oriz-apps-chat will be served at /apps/chat/muse/ and /apps/chat/persona/). Deleted with owner approval, git bundles kept in `%LOCALAPPDATA%/oriz-archive/2026-12-17`: oriz-tools-calculators-finance, oriz-tools-design-palette-ai (duplicate of /tools/design/brand-kit/). To nest under oriz-money (ws-e5, queued): oriz-networth, oriz-portfolio-lab.
- FR-116 current requirement (owner, 2026-12-24): original code uses MIT; third-party code retains its upstream license. The following December 17 rollout record is historical and is superseded by this requirement.
- FR-116 PARTIAL. AGPL-3.0-or-later on origin/main in 59 repos (ws-82, checked 2026-12-17) and the top repo. Apps, screen watch and shop trees done (ws-fe, 13 repos: oriz-apps 34d9dee, oriz-screen-watch c333aa0, oriz-shop a1451dc, checked 2026-12-17). Still owed: the money tree (ws-e5), and leftover "MIT" text in footers (SiteShell.tsx), READMEs, okf frontmatter and llms.txt. oriz-tools-media-tts relicensed by owner choice (9fa876d).

---

## 4. Functional requirements

Each requirement has an ID. Status: DONE, PARTIAL, TODO.

### 4.1 Shell and navigation

- FR-1 DONE. Header with round O mark and "Oriz <Section>", search (Ctrl+K), theme toggle.
- FR-2 DONE. Footer lists all 18 categories.
- FR-3 DONE. Sidebar and top links use kit components on every site. The `/guides/` page shows browser-default buttons and boxes (bug).
- FR-4 DONE. Breadcrumbs on deep pages.
- FR-5 TODO. Every page ends with related links and a next step, to keep users engaged. Plan approved (owner, 2026-12-17): one kit `NextSteps` block, filled at build time from the site's `oriz.json` and a shared category list; the main button points to the most useful related item. Assigned to ws-82.

### 4.2 Catalog and counts

- FR-10 DONE. Each repo has `site/oriz.json` (name, path, category, description, items, status, icon).
- FR-11 DONE. `scripts/build-catalog.mjs` writes `catalog.json`, plus `sitemap.xml` and `llms.txt`.
- FR-12 DONE. No page shows a typed count. Home is wired; guide hubs still show typed counts (for example "843 guides in 12 areas").
- FR-13 DONE. A test fails the build if a typed count appears.
- FR-14 PARTIAL. Catalog rebuilds daily and on child-repo push. Push trigger needs the `ORIZ_DISPATCH_TOKEN` secret.

### 4.3 Tools

- FR-20 DONE. 104 tools in 12 subs, all in-browser, files never uploaded.
- FR-21 DONE. Shared ToolPage: input, output, privacy note, how-to, FAQ with JSON-LD, related tools, ad slots outside the tool.
- FR-22 DONE. `/tools/` hub with search.
- FR-23 TODO. Grow toward the most-searched tool types (research list).

### 4.4 Money

- FR-30 DONE. Calculators, cards (1,641 pages), markets (12 tools), IPO, MMI, Nifty signal.
- FR-31 DONE. Live data by GitHub Actions; pages show `as_of`.
- FR-32 TODO. Broker and finance compare restyled to the kit.

### 4.5 Learn

- FR-40 DONE. NCERT books, mock tests, flashcards at `/learn/`.
- FR-41 TODO. Merge flashcards and notes-solutions children fully into `/learn/`.

### 4.6 Guides and reviews

- FR-50 DONE. 16 hubs, GuideLayout: two columns, "In short" summary, checklist from the guide's own lists, sources, related, 18-category footer.
- FR-51 DONE. Guides cite primary sources for money, tax, health and law, with a last-checked date.
- FR-52 DONE. Fix the `/guides/` hub style (FR-3).
- FR-53 TODO. More guides where search demand is high.
- FR-54 DONE. Website review pages: for needs we cannot build, list the best websites, with pros, cons and which to use.

### 4.7 Watch

- FR-60 DONE. Reviews of legal watch sites.
- FR-61 DONE. Watch orders for 20 franchises (chronological, release, fan), checkboxes and watchlist in the browser.
- FR-62 TODO. Discovery (trending, new, genre, language) from TMDB data at build time. Needs a free TMDB key; until then uses saved data.
- FR-63 TODO. Embeds only from official free sources (YouTube channels, Internet Archive, official free anime channels).
- FR-64 TODO. Optional Jellyfin links for media the owner owns.
- FR-65 TODO. Optional Cloudflare Access login for private parts.

### 4.8 Apps

- FR-70 DONE. `/apps/` hub with how-to guides and JSON-LD.
- FR-71 DONE. Chat at `/apps/chat/` (Vite + React), PWA works.
- FR-72 DONE. Screen watch is live at `/apps/screen-watch/`; the old subdomain sends 301s (FR-113).
- FR-73 DONE. Android APK and Windows EXE wrappers, releases on GitHub. Release signing keystore made.
- FR-74 TODO. Fuller Android app (offline tools, share targets, widgets) per `android-native-plan.md`.

### 4.9 Root pages, accounts and sync

- FR-80 DONE. `/settings/` theme, text size, export; `/help/`; `/data/`; `/notes/`.
- FR-81 PARTIAL. Google Drive appDataFolder sync built; needs a Google client ID from the owner.
- FR-82 TODO. Firebase sign-in on the free Spark plan: Google, email and GitHub, by popup. One account across all ORIZ sites. Sign-in is optional; every tool works without it. Data syncs to the user's own Google Drive. Owner creates the Firebase project.

### 4.10 Data and analytics (with consent)

- FR-85 PARTIAL. Anonymous analytics with no banner: Umami or Cloudflare Web Analytics (free).
- FR-86 PARTIAL. Consent banner, then full events, funnels and retention through PostHog free plan or GA4. Nothing loads before consent.
- FR-87 PARTIAL. Ad personalization through AdSense with Google's consent tool.
- FR-88 TODO. Opt-in email list with EmailOctopus.
- FR-89 TODO. Feedback and rating box on every page.

### 4.11 Payments

- FR-95 TODO. Donations by UPI QR and GitHub Sponsors (no setup or monthly cost).
- FR-96 TODO. Paid features through Razorpay one-time payments (Payment Pages or Links). No server; checkout runs on Razorpay's hosted pages. Paid users get perks through their Firebase account, such as no ads. Razorpay charges a fee per payment only; ORIZ pays no monthly cost.
- FR-98 LATER. Monthly paid plans (Razorpay Subscriptions). Not now; owner will ask for it later.
- FR-97 TODO. Check every fee on the official page before building. The owner's Razorpay account is already KYC-verified. Razorpay keys go in `.env` and CI secrets only.

### 4.12 Other categories

- FR-90 TODO. Build the 16 category plans in `oriz-plan/prd/research/` after owner review, one category at a time.

### 4.13 Redirects

- FR-100 DONE. Old paths redirect with 301 (`_redirects`, zone rules, legacy list).
- FR-101 DONE. Slash-less `/pdf/<x>` handled by one zone rule.

---

## 5. Non-functional requirements

| ID | Area | Requirement | Check |
| --- | --- | --- | --- |
| NFR-1 | Cost | Free only; paid only with owner approval | Review before any new service |
| NFR-2 | Hosting | Static assets by default; server code allowed if portable (Hono, plain SQL, env config, Docker) with host fallback (owner, 2026-12-20) | Review |
| NFR-3 | Workers | Owner raised the 70 limit (2026-12-20); the account has 70 Workers; CI stops at 90; hard limit 100 | `sites.mjs` count and the Cloudflare account list |
| NFR-4 | Speed | LCP under 2.5 s on mobile; JS under 100 KB gzip per page | budget check |
| NFR-5 | Accessibility | 0 serious or critical axe issues at 390 and 1280 px | axe per site |
| NFR-6 | SEO | Unique title and description, canonical, sitemap, JSON-LD | build check |
| NFR-7 | Privacy | Tool files never leave the device; no tracking before consent; follows India DPDP Act | review |
| NFR-8 | Security | No secrets in git; betterleaks and identity scan before public pushes | pre-push |
| NFR-9 | Reliability | 0 broken internal links on full crawl | crawl |
| NFR-10 | Offline | PWA on tools, chat and learn | manual check |
| NFR-11 | Data | Live data shows `as_of`; no mock data | review |
| NFR-12 | Content | Research before writing; cite sources; no invented facts | review |
| NFR-13 | Legal | Legal sources only for media; copyright respected | review |
| NFR-14 | Look | Same kit design on every site | screenshots |
| NFR-15 | Language | Plain US English; India focus | review |
| NFR-16 | Stack | No Next.js in any repo | grep for `next` in package.json |
| NFR-17 | License | MIT `LICENSE` for original code in every repo; third-party code keeps its upstream license (owner, 2026-12-24) | file check |
| NFR-18 | Engagement | Related links and a next step on every page | crawl check |

---

## 6. Design

### 6.1 Visual design

- shadcn/ui components on Tailwind v4, Lucide icons, from `oriz-kit`.
- Full-width layout, light and dark themes, readable text sizes.
- Buttons: shadcn variants (default, ghost, outline). No browser-default buttons.
- Cards: rounded border, padding, hover state.
- Badges: rounded pills for counts and status.
- Sidebar: plain link list, active item highlighted, no boxes around links.

### 6.2 Page templates (kit)

| Template | Used by |
| --- | --- |
| BaseLayout, Header, Footer | all sites |
| ToolPage | every tool |
| GuideLayout, GuideCallout | every guide post |
| ReviewPage | website review pages |
| Count, CategoryGrid, LatestList, AsOf | hubs and home |
| ConsentBanner, SignIn | all sites |

### 6.3 Ads

- Ad slots outside tool areas and guide checklists. AdSense-ready, off until approval.

---

## 7. Architecture

### 7.1 Stack per site

| Kind | Stack |
| --- | --- |
| Content sites, hubs, guides, most tools | Astro 7 + React islands |
| App-like (chat, video tools, ai tools, dashboards) | Vite + React SPA |
| Docs | Starlight |
| Games | Vite + Phaser |
| Desktop / Android wrappers | Tauri / Capacitor |

All: pnpm, Biome, Vitest, Playwright + axe, Wrangler. No Next.js.

### 7.2 Build and deploy

1. Each repo builds its own `site/`.
2. `oriz-site/scripts/sites.mjs` lists every Worker, its folder and route.
3. `scripts/deploy.mjs` deploys them; GitHub Actions deploy `oriz-site` on push.
4. Daily cron rebuilds the catalog and live data.

### 7.3 Data flow

- GitHub Actions cron fetches free APIs (markets, TMDB, Jikan), writes JSON to the repo, rebuilds and deploys.
- Browser data stays in IndexedDB or localStorage, with export.
- Signed-in users sync to their own Google Drive. Firebase holds only sign-in.
- Analytics load only as consent allows.
- Payments happen on the provider's hosted page.

### 7.4 Domains

- `oriz.in` for everything, by path.
- A subdomain only when there is a clear reason and the owner approves: its own brand or store (for example shop apps), payments or logins that must be kept apart, an outside service that needs its own host, or an app that would break the shared look or redirect limits.
- "It is an app" or "it fits no category" is not a reason. Those go under `/apps/`.
- `envpact-mcp` keeps `mcp.envpact.oriz.in` (not ORIZ).

---

## 8. Process rules

- Plan first: Claude posts a plan in chat and waits for owner approval before any subagent or workflow.
- Models by job (owner, 2026-12-17, matches `C:/ws/AGENTS.md`): Opus does plans, research, writing, building, fixes, tests, deploys and reviews (Opus replaces Sonnet). Haiku only for mechanical work: scans, crawls, link and curl checks, leak scans, renames, license files. An Opus agent checks any Haiku result that changes code or reaches users.
- Checks: build and leak scan before push; tests and axe once per site; one crawl at the end.
- Deletes: only after owner approval of the exact list.
- Commit identity: `76880977+chirag127@users.noreply.github.com`. No force-push.

---

## 8A. New features from the owner form (2026-12-16)

Language: English only for now.

Next-month priority: traffic and revenue.

### AI (in the browser or with the user's own key, no server)

- FR-120 TODO. "Ask this guide" box on every guide.
- FR-121 TODO. AI search across the whole site, built on `catalog.json` and a static search index.
- FR-122 TODO. AI helpers inside tools, such as summarize a PDF or write a resume.
- FR-123 TODO. Voice input and read-aloud, using the browser speech APIs.

### Content

- FR-130 DONE. Website review pages (same as FR-54).
- FR-131 PARTIAL. Government scheme finder from official scheme data.
- FR-132 TODO. Exam and job alerts from official notices.
- FR-133 TODO. Price and deal tracker using official affiliate feeds or APIs only, with no scraping that breaks site terms.
- FR-134 TODO. Daily news digest from free RSS feeds: headline, short summary and a link to the source, with no full-article copies.
- FR-135 TODO. Recipes and food guides.

### Community

- FR-140 TODO. Comments on guides through Giscus (GitHub Discussions, free).
- FR-141 TODO. "Suggest a tool or guide" form.
- FR-142 TODO. User ratings on tools and reviews.
- FR-143 TODO. Forum on GitHub Discussions or Discord.

### Alerts (always opt-in)

- FR-150 TODO. Browser push alerts through FCM (free).
- FR-151 TODO. Email newsletter through EmailOctopus.
- FR-152 TODO. Telegram channel, with posts sent by GitHub Actions.
- FR-153 TODO. WhatsApp channel. The owner creates the channel, and posts may need to be made by hand.

### Apps

- FR-160 TODO. Publish the Android app on Google Play.
- FR-161 TODO. Publish the Windows app on the Microsoft Store.

### Growth (traffic first)

- FR-170 PARTIAL. SEO: submit the sitemaps to Google Search Console and Bing Webmaster Tools, and ping IndexNow on every deploy.
- FR-171 TODO. Claude drafts posts for Reddit, Quora and X. The owner posts them from their own accounts.
- FR-172 TODO. Short YouTube and Instagram videos of the tools: Claude makes the screen recordings and scripts, and the owner uploads them.
- FR-173 TODO. List ORIZ on Product Hunt and free tool directories.

### Developers

- FR-180 TODO. Free open data JSON files at `/data/` (markets, cards, schemes), with sources and `as_of` dates.
- FR-181 TODO. Embeddable tool widgets for other sites.
- FR-182 TODO. Browser extension with quick tools (Chrome and Edge).

### Play

- FR-190 TODO. Many small browser games and daily puzzles.

### Claude's extra ideas

- FR-195 TODO. A "What's new" page and RSS feed, built from the catalog.
- FR-196 PARTIAL. Share buttons and Open Graph images for every page, to grow traffic.
- FR-198 DONE (moved 2026-12-20). The Me site (oriz-personal-me b027e42, Worker `oriz-site-me`) is live at the root of `https://chirag127.com` (custom domain; external checks 200). `oriz.in/me/*` and `me.oriz.in/*` 301 to `chirag127.com/:splat`, and `www.chirag127.com` 301s to the apex. chirag127.com is a Firebase authorized domain. Earlier: Owner-approved zone changes (2026-12-17, confirmed 2026-12-20): `me.oriz.in/*` and `chirag127.com/*` 301 to `oriz.in/me/`, and Resend sending records on oriz.in.
- FR-199 PARTIAL. Books app (`oriz-books`, D1, cron, private API behind Cloudflare Access) is live at `/books/` (route `oriz.in/books*`, 2026-12-20). Owner chose to move it to `/me/books/`; after the rebase, swap the route and 301 `/books/*` to `/me/books/:splat`.
- FR-200 TODO. Data and security stack (owner, 2026-12-20): D1 is the primary SQL store; Cosmos DB free tier only for rebuildable data (logs, history, caches); no ORIZ work on oriz-main for now. Private routes check a Firebase ID token for the owner's account (no Cloudflare Access). Turnstile on sign-in and sign-up forms, token checked in the Worker. Me-section AI uses `@chirag127/oz-ai`, not Workers AI.
- FR-197 TODO. A public status page linked in the footer. Known gap (2026-12-17): `oriz.in/status/` returns 404 and the catalog marks it unreachable since 664b3c2; `status.oriz.in` and `oriz-status.pages.dev` do not answer. `oriz-status` has no entry in `sites.mjs`.

---

## 9. Open items (backlog in order)

Approved order (2026-12-16), traffic and revenue first:

- A. FR-3 / FR-52: fix `/guides/` style and the same fault on any hub.
- B. FR-170: Search Console, Bing, IndexNow.
- C. FR-196: share buttons and Open Graph images.
- D. FR-130 / FR-131: website review pages and scheme finder.
- E. FR-85 / FR-86: analytics with consent.
- F. FR-87: AdSense setup.
- G. FR-171 to FR-173: listings, post drafts, video scripts.
- Then the list below.

1. FR-3 / FR-52: fix `/guides/` style; check all hubs for the same fault.
2. FR-12: remove typed counts on guide hubs.
3. FR-116: MIT license for original code in every repo.
4. FR-110 to FR-114: folder moves (misc, money children, screen watch, shop apps).
5. FR-5 / FR-54: engagement links and website review pages.
6. FR-85 to FR-89: analytics with consent, email list, feedback.
7. FR-82: Firebase sign-in (owner creates the Firebase project).
8. FR-81: owner creates a Google client ID.
9. FR-95 to FR-97: donations, then paid features.
10. Owner backs up `%USERPROFILE%\.oriz-keys\oriz-release.jks`.
11. FR-14: add `ORIZ_DISPATCH_TOKEN` secret (fine-grained, free).
12. FR-115: delete replaced old repos after owner approves the list.
13. FR-90: owner reviews 16 category plans; build one at a time.
14. FR-74: owner reviews Android plan.
15. FR-62: TMDB key (optional).

---

## 10. Loop

Each loop: read this PRD, pick the first open item in section 9, post a short plan in chat, wait for approval, build, check (section 5), deploy, update status here.
