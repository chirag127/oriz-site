---
type: Policy
title: Shared services and free-only hosting
description: Owner decisions for Recharts, purpose-gated services, website-specific Cloudflare Free hosting, and strict no-charge boundaries within the wider Firebase-first policy.
tags: [oriz, charts, ads, hosting, billing, services]
generated: { by: "omp/sap-aic/gpt-6-astra", at: "2026-12-29T01:16:50.264Z" }
sources:
  - id: owner-20261229
    resource: Owner-authorized Oriz knowledge closure instructions on December 29 2026
    title: Site-specific hosting, consent, design and migration boundaries
  - id: root-layout
    resource: https://github.com/chirag127/oriz-site/blob/main/site/src/layouts/SiteLayout.astro
    title: Locally inspected explicit default analytics disablement
  - id: root-optional
    resource: https://github.com/chirag127/oriz-site/blob/main/site/src/lib/optional-services.ts
    title: Locally inspected optional provider configuration and public allowlist
  - id: root-privacy
    resource: https://github.com/chirag127/oriz-site/blob/main/site/src/components/PrivacyControls.astro
    title: Locally inspected purpose-specific consent startup
  - id: website-20261229
    resource: Owner-approved Oriz website platform decisions on December 29 2026 and local root optional-service integration
    title: Website-specific Cloudflare Free choice and independent purpose consent
  - id: advertising-clarification
    resource: Owner clarification in this ORIZ session on December 28 2026 that other advertising is allowed because AdSense has not been approved
    title: Advertising is not restricted to AdSense
  - id: owner-20261228
    resource: Owner request in this ORIZ session on December 28 2026 to record Recharts migration, Auto ads only, Firebase Hosting first and no automatic charges
    title: Shared chart, advertising, hosting and spending decisions
  - id: firebase-plans
    resource: https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
    title: Firebase pricing plans and billing-account linkage
  - id: firebase-hosting
    resource: https://firebase.google.com/docs/hosting/usage-quotas-pricing
    title: Firebase Hosting quotas and pricing
  - id: cloudflare-pricing
    resource: https://developers.cloudflare.com/workers/platform/pricing/
    title: Cloudflare Workers pricing and separate product charges
  - id: shadcn-chart
    resource: https://ui.shadcn.com/docs/components/base/chart
    title: shadcn chart components use Recharts
  - id: personal-exclusion
    resource: Personal-me owning session confirmation on December 28 2026 of its existing no-ads and sensitive-route exclusions
    title: Existing personal-site privacy exception
---

# Shared services and free-only hosting

This is the current ORIZ policy, not a receipt for completed chart migration, cloud configuration or deployment. It supersedes conflicting older hosting and fallback preferences in [decisions](decisions.md) and constrains [portable adapters](adapters.md). The owner requested that these choices be recorded locally.[^owner-20261228]

## Charts and shared frontend

- Recharts is the target for all ORIZ application data charts, including migration from other chart libraries. The owner accepts migration; do not preserve an alternative indefinitely merely for uniformity concerns. Complete each migration within its owning leaf and remove the obsolete dependency only after its final caller is migrated.[^owner-20261228]
- Use shared shadcn-style chart presentation, semantic theme tokens, legends, tooltips, number/date formatting conventions and accessible matching tables. shadcn's chart components use Recharts; this does not require a universal abstraction over competing engines.[^shadcn-chart]
- Keep datasets, formulas, units, projections and domain interactions leaf-owned. Migration must preserve meaningful capabilities, keyboard access, reduced-motion behavior, empty/error states and chart/table parity. Do not invent data to populate charts. Shared components remain optional imports rather than forcing chart JavaScript into every page.[^owner-20261228]

## Current root privacy boundary

The root explicitly disables the shared frame's default beacon with `analytics={false}`. Optional GA4 and Clarity use separate analytics and recording purposes; Clarity also requires explicit eligibility configuration. Only allowlisted public informational paths qualify: unknown, interactive, sensitive and children-oriented surfaces fail closed. Account sign-in and Drive authorization never grant analytics or recording consent. These are local source observations, not proof of any provider activation.[^root-layout][^root-optional][^root-privacy]

## Automated advertising with provider choice

- Advertising is not restricted to AdSense. The owner reports that AdSense has not been approved and permits other advertising networks. AdSense Auto ads remains an option if approved; another network must meet its own eligibility and approval requirements. No alternative network or approval is certified by this policy.[^advertising-clarification]
- Preserve the preference for provider-managed automatic placement. Do not build a manual ad-slot system or make hand-maintained slot IDs the standard. A provider that requires manual placement needs a separate decision rather than silently reversing that preference. Migrate existing manual placements only through a scoped change; this policy does not assert that they have already been removed.[^owner-20261228][^advertising-clarification]
- Share loader deduplication, configuration, privacy/consent gates, disable controls and route exclusions through provider-specific integrations. Automatic placement does not remove provider consent requirements. Enable a provider only on explicitly configured eligible sites; missing configuration means no advertising requests. Rejection or unavailability must not automatically activate another network.[^owner-20261228][^advertising-clarification]
- Review an alternative's publisher fees, payout conditions, ad formats, script behavior and privacy requirements before selection. No publisher subscription, paid setup, automatic charge or purchase of traffic is authorized. Do not use forced redirects, deceptive download buttons, popunders or unsolicited notification prompts to replace AdSense. Changing networks must not evade provider rules or conceal the cause of a rejection.[^advertising-clarification][^owner-20261228]
- Exclude private/account pages and sensitive financial-input or uploaded-statement surfaces. Keep ads away from tool interactions using supported provider controls; if those controls cannot reliably protect a surface, disable ads on that route. Do not claim that a manually reserved slot controls Auto ads placement.[^owner-20261228]
- Advertising stays inactive without provider eligibility and explicit advertising consent matching the current revision. Account sign-in is not advertising consent; provider-managed placement does not bypass this gate.[^owner-20261229]
- Existing no-ads exceptions remain stronger than the shared default. Personal-me retains its separate domain, no ads or consent banner, with only its approved public-page cookieless Cloudflare beacon and no analytics on account/networth routes.[^personal-exclusion][^owner-20261229]

## Firebase first; Cloudflare by deliberate choice

The owner selected Cloudflare Free for this Oriz website. That explicit local choice does not reverse the wider Firebase-first policy below. Firebase accounts remain optional, Spark only and without linked billing; selecting Cloudflare hosting does not activate Firebase authentication or any optional service.[^owner-20261229]

- Prefer classic Firebase Hosting on the no-cost Spark plan for ORIZ static output. This is not Firebase App Hosting and does not require a rewrite of Astro/React pages.[^owner-20261228][^firebase-plans]
- Cloudflare Free is the alternate when Firebase's limits prevent the workload from fitting. Approaching or reaching a quota must produce a warning and an explicit decision, not an automatic provider switch, DNS change, deployment or paid upgrade.[^owner-20261228]
- Firebase Hosting quotas are shared at project level, not independently assigned to each site or preview channel. Retained releases consume Hosting storage. On Spark, exhausted Hosting storage blocks new deployments; exhausted transfer can disable serving after the documented grace period rather than create paid overage.[^firebase-hosting]
- Static Hosting does not run a Hono server. Keep Hono APIs separate and opt-in, on an explicitly approved free runtime such as Cloudflare Workers Free when its limits fit. Do not enable Blaze-only server products to make the Firebase frontend work. Keep one primary datastore; quota exhaustion is not permission to send writes to another provider.[^owner-20261228][^firebase-plans][^cloudflare-pricing]

## Website-specific choice and permissions

For this Oriz website, the owner selected Cloudflare Free. The Firebase-first family preference above remains applicable elsewhere unless the owning site records its own explicit choice. Optional accounts remain on Firebase Spark without billing linkage; this decision does not enable a provider, deploy, change DNS or approve spending.[^website-20261229]

The root disables automatic beacon rendering. Analytics and recording are independent opt-in purposes on explicitly eligible public routes; signing in does not grant either. Advertising additionally needs provider eligibility, configuration and affirmative revision-matching advertising consent. Sensitive, private and children's routes remain ineligible. Personal-me retains its stronger no-ads and separate-domain exception. Local consent fixtures and package tests do not establish live provider approval or compliance.[^website-20261229][^personal-exclusion]

## Hard no-charge boundary

- No automatic charges, paid resource usage, paid subscriptions, plan upgrades, credit purchases, automatic top-ups or paid overages. A payment card already on file is not permission to spend or link a billing account.[^owner-20261228]
- Keep Firebase projects on Spark without a linked Cloud Billing account. Linking billing upgrades a project to Blaze, including when credits are involved. Budget alerts do not cap charges and are not a substitute for the no-charge boundary.[^firebase-plans]
- For Cloudflare and every optional service, approve the exact product and plan separately. A provider's free allowance inside a pay-as-you-go plan is not sufficient. If exceeding the allowance can bill automatically, do not activate that service under this policy.[^owner-20261228][^cloudflare-pricing]
- At a limit, stop the affected operation or degrade explicitly to cached/read-only/local functionality where correct. Preserve data and report the limit. Never silently upgrade, create accounts/projects to evade quotas, dual-write, or replay an uncertain write through a fallback provider.[^owner-20261228]
- Multiple providers may supply distinct genuinely free capabilities under their terms. They are not an automatically pooled quota or an unlimited-service guarantee. Recheck current product terms and account configuration before activation; this policy records no live billing audit.[^owner-20261228]

## Rollout and evidence

Keep useful Astro, Next.js static export and Vite frameworks. Shared palette: warm light `#f7f5f0`, primary `#174f78`; enriched navy dark `#111820`, card `#192b40`, primary `#7dd3fc`, with five semantic tones. Preserve browser-default root sizing, `1rem` prose, `.875rem` secondary text and 44px targets. Use purposeful source-attributed imagery and grouped comparisons with text/icon meaning alongside color.[^owner-20261229]

The 21 extracted packages live at `../packages/subs/oriz-kit/subs/oriz-*` relative to this repository. This is not a claim of publication, complete caller cutover or resolved all-site ownership. Serving Kit under `oriz-misc` remains until verified migration; catalog clean-checkout Kit registration remains unresolved. Automatic deploy/publish workflows are release gates, not implicit authorization to run them.[^owner-20261229]

Shared analytics, errors, auth, storage, sync and notifications remain optional capabilities with per-site permissions, exclusions and data contracts. Sharing code must not activate a vendor or move private leaf data into shared catalogs. Package propagation proves package parity only; migrations still require scoped builds and behavior/UI checks. Deployment, billing changes and provider activation require their own authorization.[^owner-20261228]

No live hosting migration, advertising activation, chart cutover or billing enforcement is certified here. The cited Firebase, Cloudflare and shadcn pages were read while preparing this policy; no human verification event is recorded because the owner did not supply a verifier ID.[^firebase-plans][^firebase-hosting][^cloudflare-pricing][^shadcn-chart]

[^website-20261229]: Later website-specific owner choice and checked-out SiteLayout/optional-services implementation; no live billing or provider certification.
[^owner-20261229]: Owner-authorized December 29, 2026 knowledge closure inputs; these decisions do not certify deployment, provider activation or complete migration.
[^root-layout]: Locally inspected `site/src/layouts/SiteLayout.astro` disables the default beacon; the source URL identifies the path, not a verified published revision.
[^root-optional]: Locally inspected `site/src/lib/optional-services.ts` validates optional provider IDs and uses a public-path allowlist.
[^root-privacy]: Locally inspected `site/src/components/PrivacyControls.astro` starts purpose-specific consent and distinguishes account/Drive authorization.
[^owner-20261228]: Owner's explicit December 28, 2026 request in this session.
[^advertising-clarification]: Owner's subsequent clarification permits advertising providers other than AdSense; provider selection and activation remain separate decisions.
[^firebase-plans]: Firebase pricing-plans documentation; distinguishes Spark, Blaze, billing linkage and budget alerts.
[^firebase-hosting]: Firebase Hosting usage, quotas and pricing documentation.
[^cloudflare-pricing]: Cloudflare Workers pricing documentation; free-plan and product-specific charges require separate consideration.
[^shadcn-chart]: Official shadcn chart documentation identifies Recharts as its chart engine.
[^personal-exclusion]: Personal-me owning session confirmed the existing privacy exceptions; no new activation is implied.
