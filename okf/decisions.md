---
type: Policy
title: ORIZ decisions
description: Chronological ORIZ decisions distinguish the current Astro umbrella and portable services from retired Next.js and static-only policies.
tags: [oriz, decisions, architecture, hosting]
generated: { by: "omp/sap-aic/gpt-6-astra", at: "2026-12-29T11:26:47.611Z" }
sources:
  - id: owner-20261229
    resource: Owner-authorized Oriz knowledge closure instructions on December 29 2026
    title: Website-specific Cloudflare selection, privacy, design and package migration boundaries
  - id: root-layout
    resource: https://github.com/chirag127/oriz-site/blob/main/site/src/layouts/SiteLayout.astro
    title: Locally inspected root layout with default analytics disabled
  - id: root-optional
    resource: https://github.com/chirag127/oriz-site/blob/main/site/src/lib/optional-services.ts
    title: Locally inspected optional provider configuration and public route allowlist
  - id: root-privacy
    resource: https://github.com/chirag127/oriz-site/blob/main/site/src/components/PrivacyControls.astro
    title: Locally inspected purpose-specific consent and analytics startup
  - id: platform-20261229
    resource: Owner-approved Oriz platform work in this session on December 29 2026
    title: Website-specific hosting, richer design, optional services and package extraction decisions
  - id: platform-source
    resource: Local oriz-site site/src/layouts/SiteLayout.astro, site/src/lib/optional-services.ts, site/package.json and .github/workflows/deploy.yml inspected during the December 29 platform work
    title: Current root integration and manual deployment boundary
  - id: native-app-decisions
    resource: Owner choices adopt_new_contract and dedicated_app_paths during the December 29 platform work
    title: Native AI contract and independent application destinations
  - id: native-app-contract
    resource: Local scripts/sites.mjs, scripts/stage-sites.mjs and eight native astro.config.mjs files inspected during the December 29 platform work
    title: Composite app mounts, exact legacy-host redirects and scoped runtime caches
  - id: services-20261228
    resource: /free-only-services.md
    title: Owner-requested Recharts, provider-neutral advertising and free-only hosting policy
  - id: owner
    resource: ORIZ owner decisions recorded in workspace notes on December 12 2026
    title: Earlier owner decisions and reversals
  - id: legacy
    resource: Original oriz-site OKF decisions recorded on December 11 and updated December 20 2026
    title: Root-site implementation decisions
  - id: prd
    resource: https://github.com/chirag127/oriz-site/blob/main/PRD.md
    title: ORIZ product requirements
  - id: mit-owner
    resource: Owner instruction on December 24 2026 to use MIT for all original repositories
    title: Original-code MIT licensing decision
  - id: package
    resource: https://github.com/chirag127/oriz-site/blob/main/site/package.json
    title: Current root Astro package
  - id: books
    resource: https://github.com/chirag127/oriz-books-app/blob/main/README.md
    title: Current books architecture and owner sign-in
  - id: astro
    resource: https://github.com/chirag127/oriz-site/blob/main/site/astro.config.mjs
    title: Root Astro configuration
---

# ORIZ decisions

The newest applicable owner decision wins. Dates below are decision dates, not assertions that old implementations still exist. Current layout and commands are in [architecture](architecture.md) and [commands](commands.md).[^owner][^prd]

## 2026-12-08 to 2026-12-10: origin, cost and design

- One public origin, `oriz.in`, with path-based sections; DNS on Cloudflare and the domain at Spaceship. Cloudflare Workers rather than Pages is the family deployment direction.[^owner]
- Indian readers first; English at launch. Ads belong on owned pages, away from tool inputs, with switchable networks and clear disclosure.[^owner]
- Default shadcn/ui light and dark themes, system fonts, header and sidebar; neither is sticky. Clear Paper, Folio and fixed 18px/20px text rules were canceled.[^owner]
- Oriz is the business name. The recorded plan uses Udyam sole proprietorship and free D-U-N-S; it is not proof of registration completion.[^owner]
- Free services only. No service may unexpectedly bill; no new payment card or store fee. The existing paid Google Play account is retained.[^owner]

## 2026-12-11: historical Next.js root implementation

These decisions describe the retired `oriz-root` / local `oriz-in` tree, not the current build. The original note recorded Next.js 16 static export, vendored `@chirag127/*` tarballs, Biome, Vitest, and RSC-segment flattening. Astro replaced this stack in the following decision cycle.[^legacy][^owner]

- Worker `oriz-in` served `out/` as assets only, without a Worker script or `basePath`, with `run_worker_first` off and 404-page handling. It owned `/_next/`; separate app Workers needed their own prefixes.[^legacy]
- `SmartLink` used `next/link` only within that Worker. Cross-build navigation used plain anchors to avoid RSC requests to another app.[^legacy]
- The sitemap index was generated from `lib/site.ts`, linking root, ten app and sixteen hub sitemaps. Settings were `noindex` without a robots block.[^legacy]
- `/settings/` contained account, appearance, privacy, data export/reset and an AI link. `/settings/ai/` used `AiSettingsPanel`; old `#ai` and OAuth callback queries forwarded there. AI-feature IDs and privacy floors matched the app registries.[^legacy]
- The consent bar appeared only when configured trackers needed it and initialized before paint. Appearance used the shared `oriz:sidebar-collapsed` key.[^legacy]
- This implementation synced a plain settings document, including API keys, to a user's Firestore document with last-write-wins timestamps. It removed the old sync-keys opt-out flag; file export still required an explicit include-keys choice. Later family decisions moved settings sync to Google Drive.[^legacy][^owner]
- Firebase sign-in was build-configured through `NEXT_PUBLIC_FIREBASE_*`; email-link UI also needed Turnstile and an email endpoint. The note recorded no deployed email-auth Worker. Historical kit upgrades fixed visible-label and hydration issues; clearing `.next` avoided one stale-CSS case.[^legacy]
- `oriz-guides/site` owned `/blog/` and `/blog/rss.xml`; `scripts/blog.ts` copied its output into root `out/blog/`. Guide counts came from `data/blog-feed.json` rather than typed numbers. Five open datasets moved into `data/datasets/`, with static pages and downloads.[^legacy]
- The top repo changed from `oriz-site-in` to `oriz-root`, with `apps/`, `guides/`, `kit/` as three submodules. Builds excluded child trees except the guides feed/build. This is migration history, not today's 23-child layout.[^legacy]

## 2026-12-11 to 2026-12-12: Astro and shared browser services

- Astro with React islands, shadcn/ui, Tailwind v4 and Lucide became the common stack. Port the root and all sixteen original blog hubs, not just a pilot. Prefer maintained open-source tools while retaining their upstream licenses.[^owner]
- All repos remain under `chirag127`, with `oriz-` names; npm packages use `@chirag127`, replacing `@oriz/*`. The proposed `oriz-co` organization was dropped.[^owner]
- Firebase Spark popup sign-in allows Google, email/password and GitHub, not SMS. Settings, favorites, history and AI keys were directed to the user's Google Drive. Plain-text key sync was an owner choice, not a security guarantee.[^owner]
- Web push was assigned to GitHub Actions and FCM. Permission is opt-in; see [push alerts](push-alerts.md) for the historical implementation and current source gap.[^owner][^legacy]
- The AI package was intended for browser, Node, userscripts, extensions, Workers, Deno, Bun and VS Code. Keyless gateways precede visitor keys; the shared settings define key order. The recorded `/chat/` route is historical; current app routing includes `/apps/chat/`.[^owner][^prd]
- Desktop direction became Tauri 2 with TypeScript/React, replacing Flutter, Expo and WinUI proposals. Android distribution includes GitHub Releases, Obtainium and free stores; publishing automation was a goal, not evidence that every store integration is complete.[^owner]
- The former absolute ban on backends, Hono, D1 and `/api` applied in this period only. It was explicitly reversed on December 20.[^owner][^legacy]
- The December 12 PRD v3 draft proposed monorepo, sync and hosting changes but was not approved in the source. Those proposals are not active decisions.[^owner]

## 2026-12-14: route migration history

Sixteen old routes for dev-tools, text, documents, design and images were removed from the zone without deleting those Workers. Root redirects moved users to `/tools/<sub>/<tool>/`; money redirects were kept in `scripts/legacy-redirects.txt`. Blog hubs kept their own routes. Recorded retirement candidates and old Worker names are historical inventory, not a current Cloudflare account audit.[^legacy]

## 2026-12-16 to 2026-12-17: nested site/subs layout and license

- `chirag127/oriz-site` is the top repo. Each repo owns `site/` and child Git submodules under `subs/`; leaves reserve `subs/`. Folder names equal repo names, with the `oriz-home-living` exception.[^prd]
- `oriz-misc` groups shared kit and status checkouts. The checked-out tree still includes older direct kit/status pointers during migration. Screen watch moved to `/apps/screen-watch/`, with the old subdomain redirecting there.[^prd]
- Historical license decision: ORIZ repos used AGPL-3.0-or-later in this period. The December 24 MIT decision below supersedes that policy for original code. Third-party code retains its upstream license.[^prd][^mit-owner]

## 2026-12-20: portable servers allowed

- Servers, Worker code, D1 and cron are allowed. Use Hono, plain SQL, environment configuration and Docker for server parts, so code can move between Cloudflare, Oracle or another host with fallback. The root `oriz-in` Worker remains assets only.[^legacy][^prd]
- Free plans only. The December 20 root decision records a conservative target below 70 Workers. PRD NFR-3 separately says the owner raised that target and records 90/100 gates. This bundle retains the requested below-70 planning guardrail; neither number is a measurement of the live account.[^legacy][^prd]
- `oriz-books-app` is the initial Hono/D1 case at `/books/`, with a six-hour sync cron. Its current README uses Firebase ID tokens and owner allowlisting for private APIs, not the Cloudflare Access description in the older root decision.[^books]
- Standardize interfaces and ordered provider fallback through [adapters](adapters.md), rather than calling provider SDKs throughout application code.
- Historical December 20 configuration enabled only the cookieless Cloudflare beacon. The [December 29 privacy decision](#2026-12-29-website-hosting-privacy-design-and-package-boundaries) supersedes that root default; it is not a description of the current optional-service integration.[^astro][^platform-source]

## 2026-12-24: MIT for original code

Original ORIZ code uses the MIT License. Existing third-party notices, historical records, and separately licensed prose or data remain unchanged.[^mit-owner][^package]

## 2026-12-28: Recharts, automated advertising and no-charge hosting

[Shared services and free-only hosting](free-only-services.md) is the current policy: migrate application charts to Recharts and prefer provider-managed automatic advertising on eligible explicitly configured sites. The owner's subsequent clarification permits networks other than AdSense; no provider approval or activation is implied. Prefer classic Firebase Hosting on Spark, and consider Cloudflare Free through an explicit decision when Firebase limits do not fit. No automatic quota failover, billable resources, upgrades or charges are authorized, even with a card on file. This supersedes conflicting older Workers-first, automatic-fallback and AdSense-only directions; existing no-ads/privacy exceptions remain. Recording this policy does not complete migration or deployment.[^services-20261228]

## 2026-12-29: website hosting, privacy, design and package boundaries

- Retain Cloudflare Free for this Oriz website. This is a specific hosting choice, not a global reversal of the family's Firebase-first policy. Optional Firebase accounts remain Spark-only without billing linkage; no live provider activation, deployment or spending is implied.[^platform-20261229]
- Retain useful Astro, Next static-export and Vite implementations. Share navigation, layouts and semantic tokens without forcing every consumer onto one framework. Use warm light (`#f7f5f0`, primary `#174f78`) and enriched navy dark (`#111820`, card `#192b40`, primary `#7dd3fc`) with violet, blue, emerald, amber and rose tones. Keep browser-default root sizing, generally `1rem` prose and `.875rem` secondary UI, readable line height, zoom and 44px targets. Prefer source-attributed imagery and grouped comparisons; preserve chart meanings, print output and unknown evidence.[^platform-20261229]
- The root explicitly disables the default beacon. Optional GA4 analytics and Clarity recording require independent purpose-specific consent, explicit provider configuration and eligible public routes; Clarity also requires explicit eligibility configuration. Account sign-in and Drive authorization grant neither permission. Unknown, sensitive, private and children's routes fail closed. Advertising stays inactive without provider eligibility, explicit configuration and affirmative revision-matching advertising consent. Personal-me keeps its separate-domain and no-ads exception.[^root-layout][^root-optional][^root-privacy][^platform-20261229]
- The extracted Kit has 21 active `@chirag127/oriz-*` packages under the public packages umbrella. Local tarball proof is separate from publication, complete caller migration and repository registration. The currently serving Kit under `oriz-misc` remains in place until verified cutover; do not delete an active legacy source merely because extraction builds.[^platform-20261229]
- Deployments, version PR writes, package publication and cross-repository notifications require separate explicit manual approvals. The root deploy workflow binds an approved successful main CI run, SHA and artifact before deployment. Local verification and visual approval do not authorize those external operations.[^platform-source]
- Adopt the native `@chirag127/oriz-ai` 4.1.0 contract and AI-settings 0.3.0 schema-3 grouping, including its provider defaults and `keysFirst` behavior. Remove unsupported temperature options rather than introducing compatibility aliases; retain documented storage, export, event and CLI protocol names.[^native-app-decisions]
- Preserve the thirteen independent implementations at `/apps/{convert,color,diagram,qr,images,invoice,resume,hash,markdown,dev,json,games,flashcards}/`, separate from the modern `/tools/` implementations. One composite Worker stages their exact mounts. A separate locally configured Worker maps the thirteen former hosts to those destinations while preserving pathname and query; configuration does not establish live domain ownership or deployed redirects.[^native-app-decisions][^native-app-contract]
- Native runtime caches use app-specific names and offline navigation respects each app prefix and API/well-known exclusions. Cache names and service-worker scopes prevent accidental interference, not same-origin security isolation. Existing shared caches are not deleted during the migration. Origin-root Android association requires separate signing and publication evidence; app-local association files do not establish it.[^native-app-contract]

[^platform-20261229]: Owner decisions preserved in this platform session; no human verification ID was supplied.
[^platform-source]: Local implementation sources inspected during the platform work; this note records their contract, not live cloud acceptance.
[^native-app-decisions]: Explicit owner selections retained in the platform session; these choices do not authorize deployment or publication.
[^native-app-contract]: Local staging table and app configuration, supported by scoped staging and offline browser acceptance; no live provider, DNS or signing verification.

[^owner-20261229]: Owner-authorized knowledge closure inputs on December 29, 2026; framework, palette, package and hosting statements are decisions, not claims of all-site implementation.
[^root-layout]: Checked-out `site/src/layouts/SiteLayout.astro`, inspected locally; its `PageFrame` explicitly receives `analytics={false}`. The URL identifies the source path, not verification of a published revision.
[^root-optional]: Checked-out `site/src/lib/optional-services.ts`, inspected locally; validates provider configuration and classifies only an explicit public-path allowlist as public.
[^root-privacy]: Checked-out `site/src/components/PrivacyControls.astro`, inspected locally; starts separate consent purposes and distinguishes account/Drive authorization.

[^services-20261228]: Owner request recorded in the linked umbrella policy, with primary-source billing caveats.

[^mit-owner]: Owner instruction on December 24, 2026: use MIT for original repositories and remove current original-code AGPL declarations.

[^owner]: Workspace ORIZ owner decisions, based on December 8–12 session records.
[^legacy]: Existing repository decisions before this migration.
[^prd]: Checked-out ORIZ PRD, including dated owner amendments.
[^package]: Checked-out site/package.json declares Astro 7.5.1 and MIT.
[^books]: Checked-out books README describes current API authorization and sync.
[^astro]: Checked-out Astro configuration documents the December 20 analytics choice.
