# oriz-root

The home site of <https://oriz.in> and the top umbrella for every Oriz repo.

- The repo root is the home site: the directory of the 10 tool apps and 16 guide hubs, shared AI and
  account settings, open datasets, help and legal pages.
- Three umbrella repos sit inside it as Git submodules: `apps/`, `guides/` and `kit/`.
- GitHub retired the name `oriz`, so the repo is `chirag127/oriz-root`. The Worker is still `oriz-in`.

## Layout

| Path | Repo | What it holds |
| --- | --- | --- |
| `/` (repo root) | `chirag127/oriz-root` | The home site (Next.js 16 static export, one assets-only Worker `oriz-in`). |
| `apps/` | [`chirag127/oriz-apps`](https://github.com/chirag127/oriz-apps) | The 10 tool apps, one submodule each at `apps/apps/oriz-<name>/`. |
| `guides/` | [`chirag127/oriz-guides`](https://github.com/chirag127/oriz-guides) | The 16 blog hubs at `guides/hubs/oriz-blog-<slug>/`, plus the `/blog/` index, `/blog/rss.xml`, the redirect list builder, cross-hub checks, the migration report, taxonomy and blog rules, and the new-hub template. |
| `kit/` | [`chirag127/oriz-kit`](https://github.com/chirag127/oriz-kit) | The shared `@chirag127/*` npm packages. Packed tarballs are in `kit/.tarballs/`. |

## Map of oriz.in paths to repos

| oriz.in path | Repo | Served by |
| --- | --- | --- |
| `/`, `/tools/`, `/data/`, `/settings/`, `/help/`, `/about/`, `/privacy/`, `/terms/`, `/legal/`, `/support/`, `/contact/` | `oriz-root` | Worker `oriz-in` (Custom Domain on the root) |
| `/blog/`, `/blog/rss.xml` | `oriz-guides` (`site/`) | Worker `oriz-in`: its build copies the guides site into `out/blog/` |
| `/blog/<slug>/` for invest, tax, banking, careers, business, tech, ai, gov, learn, health, family, home, food, travel, style, leisure | `oriz-blog-<slug>` | One Worker per hub, on a path route |
| `/pdf/` (with `/invoice/` and `/resume/`) | `oriz-documents` | The app's own Worker |
| `/images/`, `/text/`, `/dev-tools/`, `/money/`, `/markets/`, `/cards/`, `/learning/`, `/design/`, `/play/` | `oriz-<name>` (for example `/dev-tools/` is `oriz-dev-tools`) | The app's own Worker |

`lib/site.ts` is the single list of these apps and hubs.

## Clone

```sh
git clone --recurse-submodules https://github.com/chirag127/oriz-root.git
```

To fetch only part of it:

```sh
git clone https://github.com/chirag127/oriz-root.git
cd oriz-root
git submodule update --init guides      # needed to build the home site locally
git submodule update --init --recursive apps   # all tool apps
```

## Run the home site locally

```sh
pnpm install
pnpm install --frozen-lockfile --dir guides   # the /blog/ site; or set ORIZ_GUIDES_DIR
cp .env.example .env.local                    # optional; empty values switch features off
pnpm dev                                      # http://localhost:3000
pnpm build                                    # out/ + out/blog/ + search index + file-count check
pnpm check:budget                             # 220 KB gzip JS per page
pnpm test
```

The home site build never reads `apps/` or `kit/`. TypeScript, Biome, Vitest and Tailwind exclude all
three submodules. Kit packages come from the `vendor/*.tgz` copies.

## How deploys work

- Each repo deploys itself from its own CI. An umbrella only records which commit of each repo is current.
- Home site: `ci.yml` runs on every push to `main`. It checks out this repo without submodules and
  checks out `chirag127/oriz-guides` into `.oriz-guides` without hub submodules. Then it runs typecheck,
  lint, test, build and the JS budget. `deploy.yml` uploads that build with `wrangler deploy`. It needs
  the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repo secrets.
- Apps and hubs: each one has its own `deploy.yml` and Worker.
- After a change in `guides` (for example a new `data/blog-feed.json`), push it, then push any commit
  here so the home site rebuilds `/blog/`.
- Nothing here may use up a free-tier limit: no new Worker, route or cron job.

## Update a submodule pointer

Commit and push inside the child repo first. Then here:

```sh
git add apps guides kit
git commit -m "chore: bump umbrella pointers"
```

## Shared Oriz package propagation

Edit the canonical Kit in `subs/oriz-misc/subs/oriz-kit`, not copies of its theme in each website.
The central `scripts/sync-kit.mjs` discovers existing and newly added consumers under `site/`
and populated `subs/` directories. It prepares changed shared packages, refreshes stale local
package snapshots offline, and updates explicitly adopted adjacent static stylesheets.

From this repository:

```sh
pnpm --dir site kit:check
pnpm --dir site kit:sync
pnpm --dir site build
node scripts/build-subs.mjs <worker-name>
```

`kit:check` is read-only. `kit:sync` prepares discovered consumers without building or deploying
websites. The root build and selected umbrella child builds run targeted preparation automatically;
no per-website refresh list is required. Direct leaf build commands outside this umbrella workflow
must be preceded by central preparation. Missing offline prerequisites or unsupported package
sources are reported, not bypassed. The synchronizer selects already-installed exact package-manager
versions and never downloads tooling during ordinary preparation. Native npm consumers use frozen,
script-disabled installation with the previous installation retained under `.runtime/oriz-kit-sync/`;
a failed replacement is retained separately and the prior installation is restored when safe.
Live sites still require their normal authorized build and publication process; changing local
packages does not deploy them.

## Optional Google Drive sync (current Astro home site)

The current home app is in `site/`; the older layout and Next.js commands above are historical.
Public pages and tools remain anonymous. Drive sync is optional, manual, and browser-only;
it is not a site login or a server authorization boundary.

To configure an existing Google OAuth web client, set the public build-time value
`PUBLIC_GOOGLE_CLIENT_ID` for the Astro site (for example in a local, untracked `site/.env`).
This OAuth client ID is public, not a client secret. Never put a client secret or access token
in the browser build or an export. An empty client ID leaves Google sync unavailable.

In that client's **Authorized JavaScript origins**, register each exact origin used by the
site, including its scheme and any port: for example `https://oriz.in` for production and
`http://localhost:4340` only if that is the actual local preview origin. Origins have no path
or trailing slash; `http://127.0.0.1:4340` is a different origin and must be registered separately
if used. Use HTTPS outside loopback development. No fixed hosting provider is required.

Only the `https://www.googleapis.com/auth/drive.appdata` scope is requested. Configure its
consent screen and app access with the existing Google project; do not enable paid services.
Nothing contacts Google on page load. The first sync click loads Google's script; a second
explicit click opens consent with browser user activation. The access token is held only in
memory. Expiry or a 401 needs another explicit action; failed writes are never replayed.
Imports cannot grant sync permission. Disconnect cancels pending local work and requests
revocation when a token is available; it does not delete the Drive copy. An upload already
accepted by Google cannot be undone by cancelling the local request.

Sync creates an immutable snapshot when no complete existing snapshot already contains the
resolved notes and settings, instead of replacing an existing file. Unchanged manual syncs
reuse an equivalent snapshot. It reads every matching legacy file and retained snapshot before merging;
concurrent devices can retain independent snapshots, which a later manual sync combines.
No automatic retry, overwrite, or history pruning occurs. Drive history can contain older
note content even after deletion. A deletion is retained as a timestamped tombstone and is
terminal for that note ID; recreating a note makes a new ID. Equal-time conflicting edits
stop sync with both stored copies intact rather than silently picking one.

Local theme and text size take precedence when explicitly set. Otherwise, the newest
non-null remote value for each setting is restored (snapshot file ID breaks timestamp ties).
Notes use newest edits, with deletions taking precedence. Import validates the complete
notes list and settings before writing. Other open editors detect changed or cleared data
and require **Load latest saved notes**, allowing an old draft to be exported first.
Coordinated local writes require the browser's Web Locks API; unsafe fallback writes are
not used.

Limits are 1 MiB per JSON document/import, 4 MiB total received per sync, 1,000 note records
including tombstones, 128 characters per ID, 512 per title, and 65,536 per note body.
A complete listing of fewer than 32 retained files is required before another snapshot can
be created. At the cap or on incomplete listings, sync stops without deleting history;
export your notes before managing the app's retained Drive data. There is no supported
history compaction procedure; this is a finite, bounded sync store, not unlimited backup.
Deleting retained data manually can lose history or tombstones. The full operation has a
150-second deadline, including consent and response bodies. If upload completion is
uncertain, local notes remain unchanged and no write is replayed.

Drive's current [files.update reference](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/update)
and [v2/v3 comparison](https://developers.google.com/workspace/drive/api/guides/v2-to-v3-reference)
do not supply a v3 conditional-update contract for this browser implementation. Immutable
files avoid relying on an invented revision precondition. Uploads follow the documented
[multipart/related format](https://developers.google.com/workspace/drive/api/guides/manage-uploads).
This design is covered by offline tests, not live provider interoperability proof.

Offline regression checks (no provider calls):
`node --test site/tests/drive-sync.test.mjs`.

## License

MIT. See `LICENSE`.
