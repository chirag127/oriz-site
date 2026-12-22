---
okf_version: "0.3"
title: ORIZ site umbrella knowledge
description: Architecture, commands, decisions, and child knowledge bundles for the Astro home site and ORIZ repository family.
license: AGPL-3.0-or-later
---

# ORIZ site umbrella knowledge

This bundle belongs to `chirag127/oriz-site`. It owns family-wide architecture, shared packages, catalog builds, routing, and child-first Git rules. Each child owns its implementation and repository-specific knowledge. Workspace rules remain in [C:/ws/AGENTS.md](../../../../../AGENTS.md).

## Concepts

- [Architecture](architecture.md) - Current `site/` and 23 direct `subs/oriz-*` checkouts, URL routing, catalog generation, and migration history.
- [Commands](commands.md) - Current Astro, catalog, shell-check, preview, and deployment commands.
- [Decisions](decisions.md) - Chronological owner decisions, current portability policy, and clearly separated historical Next.js choices.
- [Site-type strategy](site-type-strategy.md) - Site types, content ownership, design rules, monetization, and superseded research assumptions.
- [Portable adapters](adapters.md) - Service interfaces, driver selection, ordered fallback, and the `oz-adapters` plan.
- [Review lessons](review-lessons.md) - Concrete defects from earlier ORIZ reviews and checks that prevent recurrence.
- [Push alerts](push-alerts.md) - Opt-in policy, historical FCM design, and gaps in the current Astro checkout.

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
