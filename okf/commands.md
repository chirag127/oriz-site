---
type: Reference
title: ORIZ umbrella commands
description: Commands and prerequisites for the Astro home site, catalog, and scoped child operations.
tags: [oriz, commands, astro, catalog]
generated: { by: "omp/sap-aic/gpt-6.1-terra", at: "2026-12-30T03:23:14Z" }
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

1. The root consumes the tarballs recorded in `site/package.json` from `site/vendor/`. `site/pnpm-workspace.yaml` maps their transitive Oriz dependencies to those same local artifacts; do not substitute serving-Kit links or registry aliases.
2. Run `pnpm --dir site install --frozen-lockfile`. An offline install additionally requires the non-Oriz dependencies in the local package store. No serving-Kit initialization or build is required by the root CI.
3. Guide feed inputs normally come from `subs/oriz-read/subs/oriz-read-guides/site`. CI instead checks out `chirag127/oriz-read-guides` into `.oriz-guides` and sets `ORIZ_GUIDES_DIR` to `.oriz-guides/site`.[^package][^ci]

## Home and catalog

| Job | Command | Behavior |
| --- | --- | --- |
| Validate committed catalog | `node scripts/build-catalog.mjs --check` | Validates the committed snapshot and prints its recorded counts and date; does not inspect child checkouts or refresh reachability. |
| Refresh from local children | `node scripts/build-catalog.mjs` | Reads the declared contributor manifests and writes `site/src/data/catalog.json`. |
| Refresh from GitHub | `node scripts/build-catalog.mjs --remote` | Reads child manifests using `.gitmodules`. |
| Refresh with live probes | `node scripts/build-catalog.mjs --remote --probe` | Checks live item URLs and sitemaps; makes network requests. |
| Build | `pnpm --dir site build` | Astro emits `site/dist/`; lifecycle scripts validate catalog and run script/shell checks. |
| Shell checks | `pnpm --dir site test:shell` | Runs `node --test tests/shell.test.mjs` in `site/`. |
| Preview | `pnpm --dir site preview` | Astro preview on port 4340. |
| Browser smoke | `URL=<preview-url> pnpm --dir site test` | Requires a running site and installed Playwright browser; checks mobile/desktop, axe, and offline behavior. |

Local refresh requires every direct contributor declared in root `.gitmodules` and every contributor declared by the `oriz-misc` container to be checked out with its `oriz.json`; the container itself must provide its `.gitmodules`. Direct and nested checkouts of the same repository must have matching catalog-relevant manifests. Reconcile differences before refreshing; unrelated directories are not contributors. These are manifest checkout prerequisites, not requirements to build child runtimes. A local refresh without `--probe` does not probe live URLs or retain earlier probe results.[^scripts]

The build's `prebuild` runs `clean-prerender.mjs`, catalog validation, and `node --test ../scripts/*.test.mjs`; `postbuild` runs the shell checks. There is no current root `pnpm typecheck`, `pnpm lint`, or `pnpm check:budget` command.[^package][^scripts]

## Child builds and deployment

- `node scripts/build-subs.mjs <worker-name>` builds only the selected eligible `scripts/sites.mjs` entry. Without names it rebuilds the full configured fleet; do not use that as a routine scoped check.
- `node scripts/deploy.mjs --dry <worker-name>` stages selected existing build output offline without reading deployment credentials. Do not omit `--dry` unless deployment is explicitly authorized.
- `oriz-independent-apps` stages thirteen independent implementations at exact `/apps/<slug>/` mounts. `oriz-legacy-app-hosts` stages fixed-origin redirects for their thirteen former subdomains. Neither staging operation changes DNS or establishes live host ownership.
- Root production deployment is manual-only in `.github/workflows/deploy.yml`. It requires explicit approval and a successful main CI run with bound SHA/artifact checks, then uploads `site/dist` using `wrangler.prod.jsonc`. Push CI alone does not deploy the root or its children.[^scripts][^deploy]

Commit and push a child first, then update each parent pointer. See [architecture](architecture.md) for ownership and [decisions](decisions.md) for migration history.

[^package]: Checked local `site/package.json` and `site/tests/smoke.mjs`.
[^scripts]: Checked local `scripts/build-catalog.mjs`, `scripts/build-subs.mjs`, `scripts/deploy.mjs`, and `scripts/sites.mjs`.
[^ci]: Checked local `.github/workflows/ci.yml`.
[^deploy]: Checked local `.github/workflows/deploy.yml`.
