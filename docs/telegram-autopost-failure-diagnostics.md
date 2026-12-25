# Why scheduled Telegram publication appears stopped (25 Dec 2026)

Read-only diagnostic, not a deployment. Source reviewed on main f462dc7; historical job logs inspected through GitHub Actions. No credentials or partner creative in this note.

## Evidence

| Scheduled pipeline run | Actual time (MSK) | Result |
|---|---|---|
| 51421104095 / job 158889640121, 23 Dec | Pipeline 22:40, selection 22:42 | Explicit quiet-hour skip; job success |
| 51608196590 / job 159513543649, 24 Dec | Pipeline 17:50, send 17:51 | Provider returned a matching channel message; history committed, job success |
| 51654100223 / job 159667054809, 24 Dec | Pipeline 22:37, selection 22:42 | Explicit quiet-hour skip; job success |

All three historical workflow definitions and current main use 07:17/13:23 UTC (10:17/16:23 MSK). Actual starts were much later. The logs prove that the local quiet-hours policy caused the two no-send runs; they do not prove why GitHub scheduled execution arrived late. There were zero logged Telegram-send errors in these three jobs.

The 24 Dec VPS health run 51585093896 found app and nginx active and disk 32% used. This is not a current bot-token/cron execution check. Feed sync run 51748298052 on 25 Dec failed its website audit (24 broken internal links); it explicitly used site-screenshots-only and skipped Telegram publication. Do not equate that failure with Telegram outage.

## Two defects beyond scheduling

- `scripts/pipeline-orchestrator.mjs:245–284`: historical Telegram report matching is by project ID or slug and date within 21 days, not exact placement/report ID, approved account, codes, link or ERID. At :556–583 it automatically submits that old permalink. Recent reports were rejected as already present, publication not found, or invalid date. The job still succeeded. Never reuse a previous placement's permalink for a new report.
- `scripts/pipeline-orchestrator.mjs:797–875`: scheduled project IDs are prioritization scores for widget candidates, not an actual selected-placement queue. At :877–918 the code verifies channel offer link/ERID, but this does not ensure the exact requested report is used. Site-first approval must be checked before activation/posting. Current SberDevices channel cutoff must remain in force regardless of urgency/force.
- `:957–959` returns silently when quiet hours block, `:1157–1159` returns after Telegram error, `:1324` catches top-level error with console.error without a nonzero exit. Green workflow status is not publication evidence.
- VPS `/api/perfluence-live/autopilot` defaults to website-only activation and handles website reports (its own design), not a direct Telegram backlog drain.

## Minimal corrective patch after coordination

1. Keep quiet hours and 3.5h cooldown. Do not use force to drain backlog overnight. Add a preflight before expensive install/report work; expose a structured outcome (posted, skipped_quiet_hours, skipped_cooldown, no_eligible_content, blocked_unverified_placement, provider_failed, report_failed). Log reason, actual MSK time, counts, and provider message ID only on success. A provider failure/top-level exception must set nonzero exit; intended skips remain success with explicit no-publication Summary. Capture report failures separately; never mislabel a successful send as failed and then retry it.
2. Remove automatic old-post report matching until exact report/account/ERID/current link/code match and actual channel evidence are proven. Invalid date or already-published responses stop further attempts on that report; reconcile manually rather than alter dates or reuse old messages.
3. Build read-only exact queue plan first: site approved -> no additional Telegram post; site rejected with verified approved Telegram account -> eligible only for that selected placement and valid current conditions; site pending/unknown -> hold. Preserve brand pauses/cutoffs, especially SberDevices. No delete solely based on project name; prove exact removal eligibility and preserve valid website placements. The larger shared atomic claim and private media gate are defined independently in draft PR #302.
4. Test schedule reliability through read-only scheduler observation and simulated clock; if late schedule is repeated, move only preflight/selection to a verified reliable scheduler after controlled review, without changing production send permissions. Do not launch an existing broad workflow as a test.

## Acceptance checks

- Simulated 22:42 MSK: explicit quiet-hours skip and zero provider calls.
- Simulated 17:51 MSK, valid exact placement: provider message ID recorded once with correct outcome.
- Provider timeout or error: nonzero failure, no duplicate fallback or retry; do not report the post.
- Project-level old permalink with new report/ERID: no submission.
- Already published/invalid date response: no further automated attempts for that report.
- Site approved, site pending, forbidden brand or unknown account: no Telegram activation/send; cutoff cannot be bypassed.
- One scheduled report eligible but not yet reachable: retain it and state the blocker; do not falsely submit/delete.

No code changes, sends, report submissions, deletions or production access were performed for this diagnostic. The actual live channel history and current bot API rights remain unverified; a successful previous send does not establish present connectivity.
