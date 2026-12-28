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

Build the linked shell package in `subs/oriz-misc/subs/oriz-kit` first. Full prerequisites and opt-in checks are in [commands](./okf/commands.md). Do not invent root package scripts: the package is in `site/`.

## Ownership and layout

- Repository: `chirag127/oriz-site`. Home site: Astro in `site/`, output `site/dist/`.
- `.gitmodules` records 23 direct `subs/oriz-*` checkouts. They include category umbrellas, supporting repositories, and migration-era duplicates; they are not 23 categories.
- This umbrella owns family rules, catalog assembly, shared-package integration, deployment routing, and links to child bundles. Each child owns its code, commands, architecture, and review lessons in its own `okf/`.
- Read [./okf/index.md](./okf/index.md), [PRD.md](./PRD.md), and workspace rules in [C:/ws/AGENTS.md](../../../../AGENTS.md). Current manifests outrank retired `oriz-in` and `oriz-root` layout descriptions.
- `scripts/build-catalog.mjs` reads child `oriz.json` files into `site/src/data/catalog.json`. `scripts/sites.mjs` defines staged site routes. Shared shell/design packages come from `subs/oriz-misc/subs/oriz-kit/packages/`.

## Working rules

- Keep `main` as the default branch and preserve linear history. Short-lived topic branches may prepare a PR; an already-open PR is not required. This permission does not authorize publishing, worktrees, destructive commands, or switching a shared checkout with unrelated work.

- Make changes in the owning child repository. Commit and push the child before updating its immediate parent's pointer; work upward to this umbrella. Never commit someone else's changes.
- Keep Next.js migration history as history. Current family direction is Astro with React islands, default shadcn/ui, Tailwind v4, and Lucide. Existing Vite/native children retain their documented builds.
- Use one origin with path-based sections and trailing slashes. Preserve redirect behavior when moving URLs.
- Static assets are the default. Portable Hono, plain SQL, environment configuration, and Docker server parts are allowed with host fallback. The home Worker `oriz-in` remains assets only.
- Free plans only. Keep the planning target below 70 Workers; see [decisions](./okf/decisions.md) for the conflicting recorded quota guidance. Never assume live account capacity from a repo count.
- Before charts, ads, hosting or service changes, read [free-only services](./okf/free-only-services.md): Recharts migration target, provider-neutral automated advertising on eligible sites, Firebase Hosting Spark first, explicit Cloudflare Free fallback, and no automatic charges/upgrades even with a card on file. Existing private/no-ads exclusions remain.
- Cite official sources. Unknown facts stay unknown. Keep tool files on-device when claiming no upload; check analytics and error reporting too.
- Keep credentials out of tracked files. Push permission is opt-in, never requested on load. Current root analytics uses only the cookieless Cloudflare beacon.
- Keep `AGENTS.md` command-first and lean. Put durable details in the owning `okf/` bundle, not workspace notes. Do not create `CLAUDE.md` or `log.md`.
