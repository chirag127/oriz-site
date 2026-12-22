---
type: Runbook
title: Push alerts
description: Opt-in push policy preserves the historical FCM design and identifies the missing sender in the current Astro tree.
tags: [push, fcm, firebase, alerts]
generated: { by: "omp/gemini-4-carbon", at: "2026-12-22T20:00:00Z" }
sources:
  - id: original
    resource: Original repository push-alerts note dated December 11 2026
    title: Historical opt-in FCM implementation
  - id: workflow
    resource: https://github.com/chirag127/oriz-site/blob/main/.github/workflows/push-test.yml
    title: Current manual push workflow
---

# Push alerts

## Current policy and source gap

Permission must follow an explicit user action, never page load. Keep stop/unsubscribe controls and same-origin notification links.[^original]

The current `push-test.yml` still calls `node scripts/push-send.ts`, accepts topics `all`, `new-guides` and `new-tools`, and sends failure notices to a GitHub issue and optionally Telegram. The referenced sender and the old push UI files are not present in this Astro checkout. Do not claim that the workflow or UI is operational, or run the old setup commands as a repair.[^workflow]

## Historical December 11 implementation

The remaining sections preserve the original Next.js-era design and setup record. Old repository names, `NEXT_PUBLIC_*` variables and source paths below are historical, not current commands. The current repo is `chirag127/oriz-site`; restore and review a sender and opt-in UI before treating these instructions as executable.[^original]

Owner choice (2026-12-11): push alerts with an opt-in button only; error alerts go to a GitHub issue plus Telegram.

## How it works

- `components/push/GetAlerts.tsx` is the "Alerts for new guides and tools" card on `/settings/` (section
  `#alerts`, under Account and sync). Nothing runs on page load. The browser asks for permission only after
  "Get alerts" is pressed. "Stop alerts" deletes the token.
- Topics: `new-guides` and `new-tools` (`lib/push-alerts.ts` `PUSH_TOPICS`).
- Alerts need sign-in. The token is saved at `users/{uid}/push/{token}` as `{ token, topics, createdAt }`.
  The live Firestore rules already allow `users/{uid}/**` for the owner. A browser cannot subscribe itself to
  an FCM topic (that needs a server credential), and there is no Worker for it, so signed-out visitors are
  asked to sign in first.
- `public/firebase-messaging-sw.js` is a static, push-only service worker on scope
  `/firebase-cloud-messaging-push-scope` (matches no page). It has no fetch handler and caches nothing.
  Notification clicks open only same-origin links.
- `/blog/` (built in oriz-guides) has a "Get alerts" link to `/settings/#alerts`.
- `NEXT_PUBLIC_FCM_VAPID_KEY` is the Web Push public key. Empty means the SDK default key, which works in
  Chrome and Firefox but Google recommends a project key.

## Sending (`.github/workflows/push-test.yml`, manual)

- `scripts/push-send.ts` signs a service account JWT, reads every `push` doc (collection group query),
  subscribes each token with the FCM Topic Subscription API
  (`POST fcm.googleapis.com/v1/projects/{id}/registrations/{token}/topicSubscriptions?topicName=...`),
  deletes docs whose token is gone (404 / `NOT_FOUND` / `UNREGISTERED`), then sends one FCM HTTP v1 message
  per topic. It needs only Node built-ins.
- On failure the workflow opens or comments on one issue titled "push-test workflow failed" and posts to the
  Telegram ops chat (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_OPS_CHAT_ID` secrets).

## Owner steps

1. Web Push key (no API or CLI exists for this): Firebase console, project oriz-in, Project settings, Cloud
   Messaging, Web configuration, Web Push certificates, "Generate key pair". Copy the public key into
   `C:/ws/.env` as `NEXT_PUBLIC_FCM_VAPID_KEY`, then run
   `gh secret set NEXT_PUBLIC_FCM_VAPID_KEY --repo chirag127/oriz-site-in` and paste it. The next CI build uses it.
2. Service account key: Firebase console, oriz-in, Project settings, Service accounts, "Generate new private
   key" (account `firebase-adminsdk-fbsvc`). Save the JSON outside any repo, store it in `C:/ws/.env` as
   `FIREBASE_ORIZ_IN_SERVICE_ACCOUNT_JSON` (one line), and run
   `gh secret set FIREBASE_SERVICE_ACCOUNT_JSON --repo chirag127/oriz-site-in < key.json`. Delete the file.
   The `FIREBASE_SERVICE_ACCOUNT_JSON` in `C:/ws/.env` is for project `oriz-app` and cannot send for oriz-in.
3. Test: GitHub, Actions, push-test, Run workflow. Healthy log tail:
   `push-send: N saved tokens, M topic subscriptions, P pruned, sent 2 messages.`

## Limits

- FCM, topic messaging and Firestore reads here are free on Spark. Each send run reads every push doc once.
- iPhone and iPad get web push only for sites added to the Home Screen.

[^original]: Existing push-alerts note from the retired root implementation.
[^workflow]: Checked-out workflow definition; sender existence is not established by a workflow reference.
