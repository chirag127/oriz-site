---
type: Policy
title: Portable adapters and fallback
description: ORIZ services use common interfaces, environment-selected drivers and ordered fallback without splitting primary writes across stores.
tags: [oriz, architecture, portability, adapters]
generated: { by: "omp/sap-aic/gpt-6-astra", at: "2026-12-28T16:12:38.968Z" }
sources:
  - id: free-only
    resource: /free-only-services.md
    title: Current no-charge hosting and explicit-fallback boundary
  - id: standard
    resource: Workspace portable adapters and fallback policy from owner chat on December 20 2026
    title: Owner-approved common adapter pattern
  - id: books
    resource: https://github.com/chirag127/oriz-books-app/blob/main/README.md
    title: Books Hono and D1 consumer
---

# Portable adapters and fallback

This is the family standard for new ORIZ service code, not a claim that every driver is implemented. The December 20 source proposed `oriz-kit/packages/oz-adapters`; that package path was not present in the checked-out kit during this documentation migration. [Architecture](architecture.md) identifies the current kit checkout.[^standard]

## Interfaces and drivers

Application code calls one service interface. Provider SDKs stay behind small drivers. A typed environment schema selects drivers and order, so moving hosts changes configuration rather than application code.[^standard]

| Service | Standard interface or layer | Driver direction in the source |
| --- | --- | --- |
| HTTP | Hono | Workers, Node on Oracle, Azure Functions/Container Apps, Deno or Bun |
| SQL | Plain SQL with Drizzle or Kysely | D1 primary, SQLite, hosted PostgreSQL later |
| Key-value/documents | unstorage | KV, disk, Redis, memory; Cosmos DB support requires verification |
| Files | S3 API or unstorage | WebDAV on Oracle, GitHub Releases, R2 later |
| AI | OpenAI-compatible API | OmniRoute, Gemini, Workers AI |
| Login | `auth.verify`, `auth.getUser` | Firebase now, Better Auth later |
| Jobs | `jobs` | Worker cron, GitHub Actions, systemd timers |
| Email/push | `notify` | Email Routing, FCM, ntfy |

Driver names above are approved directions from the source, not tested compatibility guarantees.[^standard]

## Ordered fallback

- Configure an ordered list, such as `[d1, postgres]`, for an interface.
- The current [free-only policy](free-only-services.md) overrides the older automatic quota-fallback direction: stop/degrade visibly at quota exhaustion and obtain an explicit decision before changing providers. Never replay an uncertain write through another driver or activate billable resources.[^free-only]
- Write to one primary store only. Replicate backups on a schedule; do not silently dual-write divergent stores.
- Give every driver the same contract-test suite.[^standard]

## Cross-cutting contracts

Use one typed startup configuration, one JSON error shape, one logger, shared rate-limit/bot-check middleware, a `flags` interface and a `track` interface. Keep SQL migrations portable. The policy proposes nightly encrypted database dumps to GitHub Releases.[^standard]

## Rollout and boundaries

`oriz-books` is the first intended consumer for Hono, SQL, auth and jobs. Its current README already describes Hono/D1, a `notify` interface, one six-hour cron and Firebase owner authorization; it does not prove adoption of the proposed shared package.[^standard][^books]

The source keeps D1 as primary SQL storage and excludes new ORIZ data/API work on `oriz-main`. Cosmos DB is proposed only for rebuildable logs, history and caches on its free tier. Private `oriz.in` routes check Firebase ID tokens. The personal site's private areas use Cloudflare Access instead. Turnstile belongs on sign-in and sign-up forms.[^standard]

Roll out one repository at a time. Confirm libraries and provider limits before adding a driver; the source explicitly marked some support as uncertain.[^standard]

[^free-only]: Owner's December 28, 2026 free-only policy; provider choices remain directions rather than proof of deployed drivers.
[^standard]: Original portable-adapter policy, dated December 20, preserved as family-owned knowledge.
[^books]: Checked-out books README documents the current consumer, not a completed shared-package migration.
