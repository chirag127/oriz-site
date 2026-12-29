# oriz-site

## Commands

Run from this repository unless a directory is shown. Use Node 24 and pnpm 12.28.0, as in CI.

| Job | Command |
| --- | --- |
| Install site | `pnpm --dir site install --frozen-lockfile` |
| Check committed catalog | `node scripts/build-catalog.mjs --check` |
| Refresh local catalog | `node scripts/build-catalog.mjs` |
| Build home site | `pnpm --dir site build` |
| Shell checks | `pnpm --dir site test:shell` |
| Preview home | `pnpm --dir site preview` (port 4340) |

The home site vendors extracted Oriz package tarballs in `site/vendor/`; it does not require a serving-Kit build. Full prerequisites and opt-in checks are in [commands](./okf/commands.md). Do not invent root package scripts: the package is in `site/`.

## Ownership and layout

- Repository: `chirag127/oriz-site`. Home site: Astro in `site/`, output `site/dist/`.
- `.gitmodules` records 23 direct `subs/oriz-*` checkouts. They include category umbrellas, supporting repositories, and migration-era duplicates; they are not 23 categories.
- This umbrella owns family rules, catalog assembly, shared-package integration, deployment routing, and links to child bundles. Each child owns its code, commands, architecture, and review lessons in its own `okf/`.
- Read [./okf/index.md](./okf/index.md), [PRD.md](./PRD.md), and workspace rules in [C:/ws/AGENTS.md](../../../../AGENTS.md). Current manifests outrank retired `oriz-in` and `oriz-root` layout descriptions.
- `scripts/build-catalog.mjs` reads child `oriz.json` files into `site/src/data/catalog.json`. `scripts/sites.mjs` defines staged site routes. The root uses vendored extracted packages; legacy consumers still use `subs/oriz-misc/subs/oriz-kit/packages/` until their own verified cutover.

## Working rules

- Keep `main` as the default branch and preserve linear history. Short-lived topic branches may prepare a PR; an already-open PR is not required. This permission does not authorize publishing, worktrees, destructive commands, or switching a shared checkout with unrelated work.

- Make changes in the owning child repository. Commit and push the child before updating its immediate parent's pointer; work upward to this umbrella. Never commit someone else's changes.
- Keep useful Astro, Next.js static export, and Vite builds; historical root migrations do not mandate rewriting useful frameworks. Shared presentation uses shadcn/ui, Tailwind v4, and Lucide; native children retain their documented builds.
- Use one origin with path-based sections and trailing slashes. Preserve redirect behavior when moving URLs.
- Static assets are the default. Portable Hono, plain SQL, environment configuration, and Docker server parts are allowed with host fallback. The home Worker `oriz-in` remains assets only.
- Free plans only. Keep the planning target below 70 Workers; see [decisions](./okf/decisions.md) for the conflicting recorded quota guidance. Never assume live account capacity from a repo count.
- Before charts, ads, hosting or service changes, read [free-only services](./okf/free-only-services.md): Recharts target, eligible provider-neutral automatic advertising, and Cloudflare Free selected for this website only, not a global reversal of Firebase-first policy. Firebase accounts remain optional Spark/no billing. No automatic charges/upgrades; preserve private/no-ads exclusions. Deploy/publish workflows are release gates, never implicit authorization.
- Cite official sources. Unknown facts stay unknown. Keep tool files on-device when claiming no upload; check analytics and error reporting too.
- Visual design must be distinctive, not a flat all-white or dull gray interface. Use shared warm-light/navy-dark tokens, purposeful color-tinted groups, clear hierarchy, compact typography, and polished hover/focus states. Keep browser-default root sizing, readable text, zoom, reduced motion, and at least 44px interactive targets.
- Dense comparisons must be scannable: group facts and scenarios, progressively disclose lengthy details, and label missing evidence clearly without filling the first view with repeated unknowns. Never invent values or imply that unknown means zero. Use color with text or icons, not as the only signal. Verify actual mobile and desktop surfaces in both themes.
- Product-led pages need purposeful imagery and composition, not only colored boxes and text. Prefer source-attributed official or appropriately licensed product images; use clearly labeled original illustrations when artwork is unavailable, never fabricated issuer artwork. Give images explicit dimensions and useful alt text; keep essential facts as text, limit decorative imagery, and verify image loading in both themes and on mobile.
- Keep credentials out of tracked files. Push permission is opt-in, never requested on load. Root tracking is disabled unless an eligible optional provider is configured and its separate purpose is allowed; account sign-in never grants tracking consent.
- Keep `AGENTS.md` command-first and lean. Put durable details in the owning `okf/` bundle, not workspace notes. Do not create `CLAUDE.md` or `log.md`.
