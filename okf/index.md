---
okf_version: "0.3"
title: ORIZ site umbrella knowledge
description: Architecture, commands, decisions, and child knowledge bundles for the Astro home site and ORIZ repository family.
license: MIT
---

# ORIZ site umbrella knowledge

This bundle belongs to `chirag127/oriz-site`. It owns family-wide architecture, shared packages, catalog builds, routing, and child-first Git rules. Each child owns its implementation and repository-specific knowledge. Workspace rules remain in [C:/ws/AGENTS.md](../../../../../AGENTS.md).

## Concepts

* [Architecture](architecture.md) - Current repository ownership, Astro catalog build, path routing, and migration history for the ORIZ family.
* [Commands](commands.md) - Commands and prerequisites for the Astro home site, catalog, and scoped child operations.
* [Decisions](decisions.md) - Chronological ORIZ decisions distinguish the current Astro umbrella and portable services from retired Next.js and static-only policies.
* [Site-type strategy](site-type-strategy.md) - Site-type guidance covers useful content, browser tools, shared design and sustainable hosting across the ORIZ categories.
* [Portable adapters](adapters.md) - ORIZ services use common interfaces, environment-selected drivers and ordered fallback without splitting primary writes across stores.
* [Shared services and free-only hosting](free-only-services.md) - Owner decisions for Recharts, purpose-gated services, website-specific Cloudflare Free hosting, and strict no-charge boundaries within the wider Firebase-first policy.
* [Review lessons](review-lessons.md) - Recurring defects from earlier ORIZ reviews guide focused checks for sync, consent, datasets, tools, AI, and test quality.
* [Push alerts](push-alerts.md) - Opt-in push policy preserves the historical FCM design and identifies the missing sender in the current Astro tree.

## Child bundles

The direct checkouts follow `.gitmodules`, including older duplicate kit and status locations that have not yet been removed. A sub-umbrella's bundle links its own children.

- [Apps](../subs/oriz-apps/okf/index.md)
- [Books](../subs/oriz-books/okf/index.md)
- [Causes](../subs/oriz-causes/okf/index.md)
- [Civic](../subs/oriz-civic/okf/index.md)
- [Find](../subs/oriz-find/okf/index.md)
- [Health](../subs/oriz-health/okf/index.md)
- [Home and living](../subs/oriz-home-living/okf/index.md)
- [Kit, legacy direct checkout](../subs/oriz-kit/okf/index.md)
- [Learn](../subs/oriz-learn/okf/index.md)
- [Miscellaneous support repositories](../subs/oriz-misc/okf/index.md)
- [Money](../subs/oriz-money/okf/index.md)
- [Personal](../subs/oriz-personal/okf/index.md)
- [Play](../subs/oriz-play/okf/index.md)
- [Read](../subs/oriz-read/okf/index.md)
- [Screen watch, legacy checkout](../subs/oriz-screen-watch/okf/index.md)
- [Shop](../subs/oriz-shop/okf/index.md)
- [Social](../subs/oriz-social/okf/index.md)
- [Status, legacy direct checkout](../subs/oriz-status/okf/index.md)
- [Tech](../subs/oriz-tech/okf/index.md)
- [Tools](../subs/oriz-tools/okf/index.md)
- [Travel](../subs/oriz-travel/okf/index.md)
- [Watch](../subs/oriz-watch/okf/index.md)
- [Work](../subs/oriz-work/okf/index.md)

Start with [agent instructions](../AGENTS.md) and the [approved PRD](../PRD.md). Commands and manifests take precedence over historical source paths in older notes.
