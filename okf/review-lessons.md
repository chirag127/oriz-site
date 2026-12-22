---
type: Playbook
title: ORIZ review lessons
description: Recurring defects from earlier ORIZ reviews guide focused checks for sync, consent, datasets, tools, AI, and test quality.
tags: [oriz, code-review, lessons]
generated: { by: "omp/gemini-4-carbon", at: "2026-12-22T20:00:00Z" }
sources:
  - id: s1
    resource: Archived oriz-in code-reviewer lessons from December 8 to 10 2026
    title: Review lessons preserved from the former workspace ORIZ note
---

# ORIZ review lessons
These are historical findings, not a claim that the same defects exist in the current Astro tree. Apply each check to the repository that now owns the feature. Old Next.js paths and Clear Paper observations are context, not current architecture.


Written by the `code-reviewer` agent after real reviews (2026-12-08 to 2026-12-09).[^s1]

Checks that found real defects in oriz-in auth-sync review (2026-12-09):

- Workflow tasks ask the reviewer to "fix, commit and push". The reviewer role is read-only: report findings and say plainly that no fixes were made.
  **Why:** the system role forbids changing files, the index or remotes. A computed task text cannot override that.
  **How to apply:** always state "no fixes applied (read-only reviewer)" in the report.
- Object literals with `__proto__: {...}` in tests set the prototype. They do not add an own key, so prototype-pollution tests built that way prove nothing. Use `JSON.parse('{"__proto__":...}')`.
- `encodeURIComponent` throws URIError on lone surrogates. Check any "never throws" parser or boolean-returning helper that calls it.
- Docs that promise "listen for X event after sync" vs code that writes with `emit:false`: check that the event contract matches the code.
- Capped stores (prune to N newest) silently evict items while the save call still returns true. Flag this as a success-shaped failure.
- With a PWA service worker, old cached code can read newer-version localStorage. A parse that falls back to empty state and is then followed by a write wipes the data.
- Firestore rules "tests" that only grep the rules text do not run the rules. Note that no emulator test exists.
- Reauth popups started after several awaits lose user activation, so the browser blocks them. Check for pending flags that are left set when this happens.

Checks that found real defects in the oriz-in core/consent review (2026-12-09):

- Each tracker must load only on its own checkbox. PostHog was loading on the GA-only "analytics" box. Ads need a positive signal, not just "not opted out".
- A `role="status"` region inside the element that gets `hidden=true` announces nothing. Focus is also lost when the clicked button gets hidden.
- Workbox with `navigateFallback: null` and no `setCatchHandler` never serves `/offline/`. Grep `dist/sw.js` to confirm.
- Function-matcher runtime routes (`url.pathname.endsWith('.json')`) also match cross-origin requests and live datasets.
- The a11y suite builds with no PUBLIC_* IDs, so axe never sees the consent banner, newsletter or ad slot.
- Clear Paper: look for `text-decoration: none` on links and placeholder-only inputs (Pagefind `pagefind-input`).

Checks that found real defects in the oriz-in /data review (2026-12-09):

- Check each dataset note against its rows with a small node heredoc script. Bank-codes said "first four IFSC letters are the bank code", but 1156 of 1511 sample IFSCs had a sponsor-bank prefix.
- `DATE_RE` plus `Date.parse` accepts 2026-02-31 (V8 rolls it over to 3 March). Flag "ISO date" validators built that way.
- `str.replace(token, replacementString)` with data in the replacement string expands `$&` and `$'`. Look for this in serializers.
- schema.org `temporalCoverage` must be ISO 8601. Free text such as "AY 2026-27" or "release v2.0.62" is invalid.
- tests/a11y/pages.spec.ts lists only fixed paths. New dynamic pages (/data/<slug>/ with big tables) are missing from axe and from the 320px reflow test.
- Shape-only tests (contiguous slabs) do not pin values; a wrong rate still passes.
- Live-check official sources with curl (RBI home page, incometax.gov.in) before you trust or doubt numbers. Inline `node -e` with `$` and backticks trips the rm safety check; use a `node - <<'EOF'` heredoc.

Checks that found real defects in the oriz-in tools-files review (2026-12-09):

- pdf-lib "rewrite into PDFDocument.create() + copyPages" drops the Info dict, outlines, AcroForm and struct tree. A "keep metadata" option on that path keeps nothing. A test that asserts "title is empty" on the fresh doc passes even if stripping is deleted.
- `embedJpg` ignores EXIF orientation, so phone photos land sideways in images-to-PDF.
- `canvas.toBlob('image/webp')` falls back to PNG where WebP encoding is missing (Safari). Check that the code compares `blob.type` with the requested type before naming the file.
- A `{status && <div role="status">}` region is created together with its text, so screen readers often skip the first message. Look for live regions that are always mounted.
- Check whether tests enshrine wrong output (for example `'Jammu- Kashmir'`). Do not just check that they pass.
- Check that internal links point to pages in this repo (`/tools/dev/...` was owned by an agent that had not committed yet). The a11y PAGES list did not include tool pages.

Checks that found real defects in the oriz-in tools/finance review (2026-12-09):

- Tool state kept in the URL hash still leaves the device. Sentry (always on) and PostHog or Clarity (after consent) record `location.href`, hash included. Check every "nothing is sent" claim against this.
- Rates with a quarterly `validTo` need a build-time staleness test. Without one the page keeps saying "current rate" after the quarter ends.
- A tool that states a statutory rule (NPS 40% annuity) with `sources: []` breaks the AGENTS.md citation rule. Also check that sources are not just ministry home pages.
- A loan prepayment at the last EMI is silently ignored: the balance is already 0, and the page shows "Interest saved Rs 0".
- CGST and SGST rounded separately can add up to 1 paisa more than the GST total.
- `calculators.test.ts` imports `src/tools/registry.ts`, so another agent's uncommitted group breaks the finance suite. Run `formulas.test.ts` on its own to isolate.
- A `near(actual, sameFormula)` test that re-implements the code's formula is a tautology. Look for pinned official figures instead.

Checks that found real defects in the oriz-in /ai review (2026-12-09):

- Compare the prompt budget with each free upstream's documented cap. Pollinations allows 16,000 chars in total, but the page context was 12,000 plus history of 12 messages. A deterministic 413 then opened a 5-minute breaker.
- Session-long breakers on 401 or 402 for BYOK must be reset when the visitor adds or changes a key. Otherwise the fixed key stays skipped until the tab closes.
- Check that a component the docs point to ("Ask AI about this page" panel) is actually mounted on some page: `git grep` its import outside its own folder.
- Look for hard-coded third-party script URLs (js.puter.com). AGENTS.md wants every third-party script gated by a PUBLIC_* env value. An unversioned same-origin script can also use a non-extractable IndexedDB CryptoKey.
- Look for catch blocks whose comment justifies swallowing the error ("stale record fails to decrypt later"). Check that claim: a record encrypted with the same wrapping key still decrypts.
- Look for client-side pacing that skips a provider which queues requests on its own server. It turns "wait a bit" into "all free options failed".

Checks that found real defects in the oriz-in tools/dev review (2026-12-09):

- Hand-rolled YAML scanners that toggle quote state on every `'` break plain scalars such as `Don't panic # note`: the comment is kept, and `[it's, b]` becomes an error. Also check `\\"` before the closing quote.
- A parse-then-stringify round-trip test with one shared NUMBER regex hides type drift. Check `.5`, `0o17`, `.inf`, `0755`, `2025-01-01` and `12:30` against the YAML 1.2 core schema and YAML 1.1 parsers.
- JSON formatters built on JSON.parse silently round big integer IDs and drop duplicate keys.
- An LCS diff with a size cap that falls back to "all deleted plus all added" reports every line as changed once prefix/suffix trimming fails. Probe it with a 700-line input that changes the first and last lines.
- A "Full URL" decode mode that runs decodeURIComponent and turns `+` into a space corrupts URLs.
- `record[header] = ...` with a CSV header named `__proto__` drops the column silently.
- A value at the ECMAScript ±8.64e15 ms limit passes the range check, then `toISOString` throws on `ms + offset`.
- A "never sent to any server" note next to Clarity (after consent) with no `data-clarity-mask` makes the claim false for DOM text such as decoded JWTs. [LIKELY]
- Probe pure libs fast with a `node - <<'EOF'` heredoc that uses `module.stripTypeScriptTypes` and data: URL imports. Build `\n` and `\\` with String.fromCharCode to avoid escape errors.

Checks that found real defects in the oriz-in cards review (2026-12-09):

- Free-text money parsers that take the first "Rs N" pick the fee, not the threshold. "Renewal fee of Rs 4,500 waived on spends of Rs 1,50,000" gave 4500. Count `waiverSpendInr === annual fee` across all cards with a loader heredoc.
- A waiver object built from any non-empty text makes `waivable: true` even for "No waiver". Grep the condition texts.
- The same spend parser reused for welcome `valueInr` stores the spend condition as the reward value.
- Migration fallbacks (`default: 'private-bank'`, type `'credit'`, `verifiedOn` defaulting to today) invent facts that the rule says must be null.
- A React effect keyed on a per-render array (`columns`) with no in-flight set refetches on every keystroke.
- `scope="colgroup"` on a group header row inside `<tbody>` should be `rowgroup`.

[^s1]: Moved from the `code-reviewer` subagent memory on 2026-12-10, when subagent memory was turned off.
