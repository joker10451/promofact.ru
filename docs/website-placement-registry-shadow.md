# Perfluence website placement registry — Phase 1 (shadow only)

## Problem and boundary

A shared widget can contain a newer Telegram publication even while an earlier website report remains Published. The current merger checks partner/ERID identity, but the partner-link channel does not establish approval of the website publisher account. Conversely, website-shaped paths do not prove an account or individual report is approved. The current combined catalogue is consumed by website routes **and** Telegram/VK code, so changing it globally risks silently removing valid offers or changing the social pipeline.

This stage adds a pure registry and audit CLI. It does **not** import the module in page, bot, pipeline, report, cache or catalogue runtime. No real ledger entries, private source material, account credentials or report contents are checked into the repository. No existing public cards, code IDs, static reviewed placements, ad networks or Telegram messages are changed.

## Ledger contract

An authenticated cabinet check supplies an append-only observation for each exact website publication: network, project, website account, exact display code, slug, post ID, original publication time, observation time, publication status, account status/publisher policy and source report URL. A confirmed offer supplies its exact approved site affiliate URL, marker and legal text, display title and conditions, audience, limits, region, coupon expiry, attribution mode/deadline and ORD removal deadline. A discrepancy in source conditions is marked ambiguous, rather than guessed. The original code spelling remains separate from the normalized identity.

The website key is `(network=perfluence, projectId, websiteAccountId=3074542, trim+uppercase(code))`. The ID is the original Perfluence project, not the output slug or another network's ID. Preserve source evidence independently of the raw widget. Account/report observations expire after 24 hours in the shadow policy; no unknown or stale observation qualifies. The newest website **post** wins by original publication time, then the newest observation of that exact post. Contradictions at equal timestamps are quarantined. A newer Telegram report is ignored by the website ledger. A newer withdrawn, expired, stale or invalid website report is a tombstone: no revival of older widget rows or site reports. An older post's later withdrawal does not revoke a distinct newer site report.

All deadlines are checked with a specified offset. Coupon date-only uses end of Moscow day, but unknown time-of-day on attribution/ORD dates conservatively closes at the **start** of Moscow day. The safe cutoff is the earliest of expiry, tracking, removal and stale evidence; no deadline is extended. Site link and legal disclosure must have the same single exact ERID. Extra Telegram click links are not carried into a website projection. Future materialization must use reviewed terms and not clone a Telegram coupon.

## Publication routing (no side effects)

- `SITE_FIRST`: verified website account approved and allowed, regardless of Telegram status. Website publication only; report only after independently proved publication.
- `TG_ONLY`: website account explicitly unavailable/denied or site-specific policy prohibits, and Telegram account independently approved and allowed. Do not copy its link, personal codes, or legal token to the site.
- `DEFER`: unknown/stale website status or other missing verification. No inference of denial.
- `BLOCKED`: publisher/global policy prohibits, or neither verified channel is available.

The separate generic-public-code policy permits *review* of an independently authorized, non-personal, non-affiliate code only with current evidence and an untracked official merchant source. Explicit site prohibition blocks it. It is not a way to re-publish a personal Telegram offer, borrow its ERID, bypass a campaign restriction or claim website attribution.

## Run locally

Registry tests (synthetic only):

```sh
node --loader ./scripts/ts-loader.mjs scripts/test-perfluence-website-placement-registry.mjs
```

Audit an existing local catalogue capture without fetching any URL:

```sh
node --loader ./scripts/ts-loader.mjs scripts/audit-website-placement-registry.mjs snapshot.json - 2026-12-24T19:20:00+03:00
```

Optional private ledger event array in place of the first dash, and optional channel-evidence array as fourth argument; do not commit these files. Output defaults to counts. Opt-in `--public-rows` includes only the captured **public** row ID/code and classification, never legal copy, affiliate URL, source report ID or private observation details. The matrix distinguishes complete verified site ledger, partial published-site-record-confirmed (terms/link review still pending), known absent after a fresh exhaustive site-report check with project/account/code/source-page provenance, unknown, verified Telegram report, actual rendered channel and candidate route. An exact reviewed site identity whose public expiry is later than the dynamic safe cutoff is explicitly tagged review-safe-cutoff; later production projection must enforce the effective safe window rather than just copying the original coupon expiry. A `/smart_zakupka/` URL alone is **not** proof that a code has a Telegram-only approval. For confirmed code-level Telegram-only, both an exact published Telegram report (report ID, account, channel, source, status, link and marker; legal text if independently observed) and fresh complete structured proof of no matching current site report are required. A boolean alone is ignored. Report-status evidence does not authorize public republishing. The account-level route is separate: an approved website account remains SITE_FIRST even when a particular code lacks a website report.

A pre-release public snapshot on 24 December was 1548 rows: 26 rendered Telegram-link rows across 7 brands, 77 website-shaped rows missing reviewed records in the intentionally empty ledger, 11 mixed/unknown-channel rows, 1 row lacking a code identity, and 1433 external/unclassified rows. These are review counts, **not** a deletion list. No channel status was inferred from the empty registry. A fresh post-PR282 API read on 24 December returned 1546 rows and 22 Telegram-linked rows; the two confirmed PPM site codes have exact site URLs and matching ERIDs, while the two unresolved PPM codes were absent from the returned snapshot (not confirmed revoked). The remaining 22 include 17 source-confirmed existing published site records (Food Band 9, Sunlight 4, VkusVill 4; one Food Band terms conflict stays pending), 1 exact Telegram-only **code** after a complete website report search, and 4 unknown code-level site statuses. All still had rendered affiliate Telegram links, not code-only public info. No partial source records are committed; this is a dated observation only.

## Migration and release gate (future PR, not enabled here)

1. Persist the verified private ledger and report observations safely; never expose ledger in public API or client bundle. Retain tombstones and refresh statuses every day before expiry.
2. Shadow compare live and bundled data, explicitly validate account approvals, pending reports, source post identity, terms, expiry/tracking/ORD and current restrictions. Preserve legacy offers until each is reviewed; no blanket removal.
3. Add an explicit website-channel projection **before** deduplication (one reviewed website record per key); preserve raw import and separate Telegram/VK candidate inputs. An explicit verified website-positive row can replace an ineligible cached Telegram row; missing active reviewed site offers can be restored only after independent verification. Existing active reviewed Dec22/Dec24 site placements and their tombstones keep priority during migration.
4. Prove exact API/store/article/search/redirect attribution, site/account precedence, no social repost, no duplicate reporting, refresh/cache boundaries, multi-network/channel isolation and counts. Check website first vs Telegram-only routing at activation, selection, send and report stages; compliance restrictions supersede both. No automatic external actions during tests.
5. Roll out only after independent review of shadow differences, narrow approved records and authority to deploy. Do not enable broad enforcement by merging this phase-1 module. No code-only public data without independent permission.
