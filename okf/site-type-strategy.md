---
type: Reference
title: ORIZ site-type strategy
description: Site-type guidance covers useful content, browser tools, shared design and sustainable hosting across the ORIZ categories.
tags: [oriz, strategy, content, monetization, architecture]
status: draft
generated: { by: "omp/gemini-4-carbon", at: "2026-12-22T20:00:00Z" }
sources:
  - id: strategy
    resource: Workspace ORIZ site-type strategy research dated December 12 2026
    title: Original unreviewed site-type research
  - id: blueprint
    resource: Workspace ORIZ master blueprint dated December 12 2026
    title: Family architecture and design principles
  - id: prd
    resource: https://github.com/chirag127/oriz-site/blob/main/PRD.md
    title: Current product requirements and owner amendments
  - id: limits
    resource: https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
    title: Cloudflare static-assets limits
  - id: spam
    resource: https://developers.google.com/search/docs/essentials/spam-policies
    title: Google spam policies
  - id: helpful
    resource: https://developers.google.com/search/docs/fundamentals/creating-helpful-content
    title: Google helpful content guidance
---

# ORIZ site-type strategy

This is a planning reference derived from the December 12 research draft, not a newly verified market study. The current [decisions](decisions.md) and checked-out [architecture](architecture.md) override its old repo names and restrictions. Traffic estimates, affiliate rates and service quotas must be checked before a new launch.[^strategy][^prd]

## Architecture rules

- Use one ORIZ look: Astro pages, React islands where interaction is needed, shadcn/ui defaults, Tailwind v4, Lucide and the shared kit shell. Vite/React apps already exist; choose from the actual leaf package rather than imposing an imaginary uniform build.[^blueprint][^prd]
- Serve categories and tools on paths under `oriz.in`. Three content levels at most: category, subcategory, item. Every actual repository keeps its own build and knowledge; umbrellas own catalog and shared integration.[^prd]
- Group deployment by the real `scripts/sites.mjs` map and leaf configurations. Do not create one Worker per leaf just because the original research draft suggested it.[^blueprint][^prd]
- Static assets are the default, not a ban on servers. Hono, SQL and portable environment-configured server parts are allowed under the December 20 decision. Use [adapters](adapters.md) and keep a single primary store for writes.[^prd]
- Free plans only; check asset count, file size and Worker headroom before choosing hosting. The old research quoted 20,000 files and 25 MiB per asset; consult the linked current limits rather than treating those dated figures as permanent.[^strategy][^limits]

## Content and privacy rules

Build useful tools and distinct pages rather than mass template articles. Show how the tool works, inputs, limitations, sources, dates and related next steps. Large engines should load only when needed; process files locally when that is the promised behavior.[^blueprint][^spam]

Money, health and civic content needs official sources, meaningful last-checked dates and clear boundaries. Name authors or reviewers only when real. Never invent rates, prices or a verification date; missing data remains unknown. Say "no upload" only after accounting for telemetry, URLs and third-party scripts.[^helpful][^prd]

Disclose affiliate links and keep referral incentives separate from rankings. Ads stay away from tool inputs. Respect licenses, copyright and legal media sources. Consent must match what each tracker actually does.[^strategy][^prd]

## Category choices

| Category | Useful site types and approach |
| --- | --- |
| Read | Deep topic clusters, evergreen steps, dated sources and tools embedded in guides; curated news links rather than copied reporting. |
| Watch | Legal provider guides, watch orders, release calendars and click-to-load official embeds. |
| Play | Fast browser games, puzzles and original instructions; check licenses of embedded engines. |
| Learn | NCERT directories, exams, practice, flashcards and progress; prefer depth per topic over thin pages. |
| Tools | Browser-first calculators, files, images, audio, video, text, dev, design, convert, security, AI and web tools. |
| Apps | Useful app landing pages and downloads; preserve canonical registries and package documentation. |
| Find | Decision support, software directories and dated comparison methods; moderated submissions. |
| Shop | Product guides and dated prices; remove expired deals; the current Jan Aushadhi catalog is not a pharmacy. |
| Social | Community and discussion entry points with moderation and clear grievance contacts where applicable. |
| Money | Tax-year-specific calculators, uniform comparison criteria, snapshots and dated market data. |
| Health | Named qualified review where available, official health sources, cautious calculators and low ad density. |
| Work | Official exam links, resume/export tools, interview guidance and salary formulas. |
| Civic | Sourced scheme and document information; never present the site as an official government service. |
| Causes | Giving and volunteer guides, source and license checks, and direct links to legitimate organizations. |
| Travel | Dated routes and destination guidance, planning tools and official transport links. |
| Home | Recipes, pets, gardening and repairs with India-specific conditions and narrow useful datasets. |
| Tech | Dated tutorials and hosting/software comparisons; link to tool owners rather than duplicating their code. |
| Personal | Public project catalog and profile pages; private workspace and family material are outside ORIZ scope. |

These approaches retain the useful category distinctions from the draft; they do not assert that every proposed site is already built.[^strategy][^prd]

## Avoid obsolete planning assumptions

The draft's "no accounts," "no backend," "no payments" and "one Worker per leaf" rules are superseded. The PRD allows optional accounts, approved payments and portable servers. User data may use local browser storage or approved user-owned sync; the specific repo decides its implementation.[^strategy][^prd]

Realtime multiplayer, licensed live finance feeds, scraping-heavy price history, user-content platforms and payment/KYC services need separate operational, legal and moderation decisions. A static guide or link-out is often the right alternative; the difficulty of a service does not justify fake live data.[^strategy][^prd]

[^strategy]: Original workspace strategy draft, not owner-reviewed.
[^blueprint]: Earlier master blueprint; retired names, speculative package versions and canceled backend rules are not carried forward as current facts.
[^prd]: Repository PRD provides current categories, site/subs layout and amended server policy.
[^limits]: Official limits reference; no fresh network verification is recorded here.
[^spam]: Official scaled-content and site-reputation policy reference.
[^helpful]: Official people-first content guidance reference.
