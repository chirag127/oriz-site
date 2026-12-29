---
type: Architecture
title: ORIZ umbrella architecture
description: Current repository ownership, Astro catalog build, path routing, and migration history for the ORIZ family.
tags: [oriz, architecture, umbrella, routing, submodules]
generated: { by: "omp/sap-aic/gpt-6-astra", at: "2026-12-29T08:49:34Z" }
sources:
  - id: modules
    resource: https://github.com/chirag127/oriz-site/blob/main/.gitmodules
    title: Direct child submodules
  - id: prd
    resource: https://github.com/chirag127/oriz-site/blob/main/PRD.md
    title: ORIZ product requirements and naming rules
  - id: build
    resource: https://github.com/chirag127/oriz-site/tree/main/scripts
    title: Catalog and deployment scripts
  - id: package
    resource: https://github.com/chirag127/oriz-site/blob/main/site/package.json
    title: Astro home site dependencies
  - id: migration
    resource: Workspace ORIZ umbrella migration note dated 2026-12-11
    title: Historical three-umbrella migration record
---

# ORIZ umbrella architecture

`chirag127/oriz-site` is both the home site at `https://oriz.in/` and the top ORIZ umbrella. Its current layout is `site/` plus 23 direct `subs/oriz-*` repositories, not the retired root Next.js tree with three submodules.[^modules][^package]

## Ownership

- A leaf repository owns its implementation, commands, architecture, decisions, and review lessons in its own `okf/` and lean `AGENTS.md`.
- An umbrella owns family-wide architecture, shared-package integration, catalog/build orchestration, child-first Git rules, and links to child bundles. Nested umbrellas apply the same boundary.
- Workspace-wide standards and cross-family navigation stay in `C:/ws/okf/`; ORIZ-specific knowledge belongs here or in the narrower child bundle.
- The naming rule is `oriz-` plus the URL path components joined by dashes; `oriz-home-living` is an explicit exception. GitHub repositories stay flat under `chirag127`; checkouts are nested. Use actual `.gitmodules` paths during migration rather than deriving paths from old names.[^prd]

## Current direct children

The 23 direct entries are `oriz-apps`, `oriz-kit`, `oriz-read`, `oriz-watch`, `oriz-play`, `oriz-learn`, `oriz-tools`, `oriz-find`, `oriz-shop`, `oriz-social`, `oriz-money`, `oriz-health`, `oriz-work`, `oriz-civic`, `oriz-causes`, `oriz-travel`, `oriz-tech`, `oriz-personal`, `oriz-home-living`, `oriz-status`, `oriz-screen-watch`, `oriz-misc`, and `oriz-books`. The last folder maps to remote `chirag127/oriz-books-app`.[^modules]

This is not a category count. The PRD has 18 categories. Supporting checkouts and migration duplicates remain: kit and status are present directly and under `oriz-misc`. `oriz-misc` is a container, not a site. The root now consumes vendored extracted packages; the nested serving Kit remains for unmigrated consumers. The old screen-watch checkout remains for migration/redirect history, while the active dashboard is under `oriz-apps`.[^modules][^prd][^package]

## Build and shared packages

- The home package uses Astro 7.5.1 with React 19.3.1 islands, Tailwind v4, shadcn/ui, and Lucide. Its local tarball dependencies separate theme, core models, browser behavior, UI primitives, Astro renderers and explicit Oriz branding. Search is a transitive renderer dependency. Optional auth, consent and analytics remain independent packages.[^package]
- `scripts/build-catalog.mjs` reads child `oriz.json` files, handles the `oriz-misc` container, merges duplicate paths, excludes placeholder items, and calculates counts. It writes `site/src/data/catalog.json`; page builds consume that catalog. `--remote` reads GitHub manifests and `--probe` checks URLs and sitemaps.
- `scripts/sites.mjs` is the deployment mapping. `scripts/build-subs.mjs` selects named sites and builds them with the appropriate prefix. `scripts/deploy.mjs` stages static outputs and redirects under `.stage/w/`.
- The root build outputs `site/dist/`. Root CI installs the vendored package closure and checks out the separate guides feed; it does not build serving Kit or recursively build every child. See [commands](commands.md).[^package][^build]

## URLs and deployment boundaries

The root Worker `oriz-in` serves the home site and root pages, with Astro base `/` and trailing slashes. Category hubs use paths such as `/tools/`, `/money/`, `/learn/`, and `/apps/`. Tool groups use `/tools/<group>/<tool>/`; guide hubs retain `/blog/<hub>/`. The guides build also owns `/guides/`, `/blog/`, and other legacy routes explicitly recorded in `scripts/sites.mjs`.[^prd][^build]

The docs build comes from the nested kit at `/docs/`. Thirteen independent apps retain their native implementations at dedicated `/apps/<slug>/` paths in one composite assets Worker; they do not alias the modern Tools collection. A separate legacy-host Worker preserves former subdomain paths and queries through exact-host redirects. These are local configuration contracts, not deployed routing evidence. The old `screen-watch.oriz.in` entry remains redirect-only to `/apps/screen-watch/`. Books is a portable server-enabled exception managed by its own repository. The personal Me site deploys from its own Hono repository at `chirag127.com`, not from this static-assets deploy table. Do not infer one Worker per leaf or a live account count from local checkouts.[^build]

`sites.mjs` still includes migration-era names such as `oriz-money-tools`, while the checked-out child is `oriz-money-calculators`. Treat these as configuration discrepancies to inspect before selecting a build, not as evidence that the rename has not happened.[^modules][^build]

## Child-first Git flow

Change, review, commit, and push inside the leaf first. Then update its immediate umbrella's gitlink, continuing upward through the category and `oriz-site`. Never bump a parent to an unpublished child commit. Builds and secrets remain owned by the relevant repository; umbrella catalog integration is explicit. The root CI accepts `oriz-child-updated` dispatches and a daily catalog refresh.[^migration][^build]

## Migration history, not current instructions

On 2026-12-11 the top checkout was `oriz-in`, remote `chirag127/oriz-root`, with `apps/`, `guides/`, and `kit/`. Apps and 16 guide hubs were moved from flat workspace checkouts into those umbrellas. `oriz` and `oriz-blog` were reported retired GitHub names; a previous, different `oriz-site` repository was archived/deleted after backup. Those records explain old names in notes; they do not describe today's `chirag127/oriz-site`.[^migration]

The current PRD replaced that shape with `site/` and nested `subs/`. Its 2026-12-17 migration notes record creation of `oriz-misc`, money renames, and screen-watch's path migration. Some duplicate direct checkouts remain in `.gitmodules`, so migration is not presented as fully completed. Next.js export, `out/blog/` copying, and three-submodule instructions are historical only; see [decisions](decisions.md).[^prd][^modules]

[^modules]: Checked the local root `.gitmodules` with 23 direct entries.
[^prd]: Checked local `PRD.md`, particularly sections 2, 3, and 5.
[^build]: Checked local catalog, site-table, child-build, and staging scripts, plus root CI and Astro configuration.
[^package]: Checked local `site/package.json`.
[^migration]: Migrated from `C:/ws/okf/workspace/oriz-umbrellas.md`; statements describe its 2026-12-11 snapshot only.
