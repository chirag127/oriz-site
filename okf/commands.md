---
type: Reference
title: ORIZ umbrella commands
description: Commands and prerequisites for the Astro home site, catalog, and scoped child operations.
tags: [oriz, commands, astro, catalog]
generated: { by: "omp/gemini-4-carbon", at: "2026-12-22T20:00:00Z" }
sources:
  - id: package
    resource: https://github.com/chirag127/oriz-site/blob/main/site/package.json
    title: Home site package scripts
  - id: scripts
    resource: https://github.com/chirag127/oriz-site/tree/main/scripts
    title: Umbrella catalog and site scripts
  - id: ci
    resource: https://github.com/chirag127/oriz-site/blob/main/.github/workflows/ci.yml
    title: Home site CI prerequisites
  - id: deploy
    resource: https://github.com/chirag127/oriz-site/blob/main/.github/workflows/deploy.yml
    title: Artifact-only production deployment
---

# ORIZ umbrella commands

Run repository-level commands from `oriz-site/`. The Node package is in `site/`, not the repository root. CI uses Node 24 and pnpm 12.28.0.[^package][^ci]

## First build prerequisites

1. Initialize `subs/oriz-misc`, then its `subs/oriz-kit` child. The home site links the kit's shell and design packages.
2. In `subs/oriz-misc/subs/oriz-kit`, run `pnpm install --frozen-lockfile --filter "@chirag127/oriz-shell..." --filter "@chirag127/oriz-design..."`, then `pnpm --filter "@chirag127/oriz-shell" build`.
3. Run `pnpm --dir site install --frozen-lockfile`.
4. Guide feed inputs normally come from `subs/oriz-read/subs/oriz-read-guides/site`. CI instead checks out `chirag127/oriz-read-guides` into `.oriz-guides` and sets `ORIZ_GUIDES_DIR` to `.oriz-guides/site`.[^ci]

## Home and catalog

| Job | Command | Behavior |
| --- | --- | --- |
| Validate committed catalog | `node scripts/build-catalog.mjs --check` | Prints `catalog ok:` with derived counts and date. |
| Refresh from local children | `node scripts/build-catalog.mjs` | Writes `site/src/data/catalog.json`. |
| Refresh from GitHub | `node scripts/build-catalog.mjs --remote` | Reads child manifests using `.gitmodules`. |
| Refresh with live probes | `node scripts/build-catalog.mjs --remote --probe` | Checks live item URLs and sitemaps; makes network requests. |
| Build | `pnpm --dir site build` | Astro emits `site/dist/`; lifecycle scripts validate catalog and run script/shell checks. |
| Shell checks | `pnpm --dir site test:shell` | Runs `node --test tests/shell.test.mjs` in `site/`. |
| Preview | `pnpm --dir site preview` | Astro preview on port 4340. |
| Browser smoke | `URL=<preview-url> pnpm --dir site test` | Requires a running site and installed Playwright browser; checks mobile/desktop, axe, and offline behavior. |

The build's `prebuild` runs `clean-prerender.mjs`, catalog validation, and `node --test ../scripts/*.test.mjs`; `postbuild` runs the shell checks. There is no current root `pnpm typecheck`, `pnpm lint`, or `pnpm check:budget` command.[^package][^scripts]

## Child builds and deployment

- `node scripts/build-subs.mjs <worker-name>` builds only the selected eligible `scripts/sites.mjs` entry. Without names it rebuilds the full configured fleet; do not use that as a routine scoped check.
- `node scripts/deploy.mjs --dry <worker-name>` stages selected existing build output without publishing. The script reads credentials from local environment configuration; do not print them. Do not omit `--dry` unless deployment is explicitly authorized.
- Normal root production deployment is `.github/workflows/deploy.yml`, after successful non-PR `ci` on `main`; it uploads the `site/dist` artifact with `wrangler.prod.jsonc`. It does not rebuild or deploy all children.[^scripts][^deploy]

Commit and push a child first, then update each parent pointer. See [architecture](architecture.md) for ownership and [decisions](decisions.md) for migration history.

[^package]: Checked local `site/package.json` and `site/tests/smoke.mjs`.
[^scripts]: Checked local `scripts/build-catalog.mjs`, `scripts/build-subs.mjs`, `scripts/deploy.mjs`, and `scripts/sites.mjs`.
[^ci]: Checked local `.github/workflows/ci.yml`.
[^deploy]: Checked local `.github/workflows/deploy.yml`.
