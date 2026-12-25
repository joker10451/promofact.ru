# Exact Telegram recovery: gate before implementation

Status: design only (no endpoint, no migration, no live send). Scope: one already-selected Perfluence placement, not the general posting queue or website publication.

## Verified baseline

Reviewed main f462dc7e5af605527fc73aeceb33c3da10e43c49 on 25 Dec 2026.

- `src/lib/apiAuth.ts`: explicit Bearer authentication, empty/missing secret denies. Use a distinct operator posting secret and the existing helper; do not make a public posting endpoint.
- `src/lib/supabase.ts`: existing server-only service role client. The existing `20261024200813_posting_delivery_ledger.sql` RLS/permissions are a useful persistence pattern, but its reserve RPC can reclaim a sent key after 14 days. A report-specific recovery must never reclaim a key automatically.
- `src/lib/perfluenceAutopilot.ts`: read-only `fetchScheduledPosts` lists scheduled/approved placement metadata; `isProjectAllowed` checks current publisher pause, global blocks and Telegram restrictions. The list alone does **not** prove exact campaign link, codes, expiration, or approved creative.
- `src/lib/telegram.ts`: `sendCustomPostToTelegram` takes an HTTP photo URL, may fall back to text and may send an administrator notification. It is not suitable for this exact private photo task.
- `.github/workflows/telegram-post.yml` takes a store or one code; `src/app/api/telegram/post/route.ts` selects from the catalogue. The existing VPS autopilot is broad. Do not dispatch either to recover a specific placement.

## Minimum implementation contract

1. **Operator preparation, read-only**: obtain fresh authorized project/account and selected placement details from the official Perfluence account; verify the exact active approved Telegram account, promotion window/earliest expiry, link/ERID, advertiser marker, codes and creative. Never assume a website placement permits Telegram, or vice versa. Generate a short-lived server-side approved manifest with report ID, project ID, exact account ID, destination, policy timestamp, expiry, caption SHA-256, original PNG SHA-256/size, and history evidence. The manifest must be derived from independently verified placement + operator review, not arbitrary fields supplied by a caller. No bearer, bot token, image, live campaign data or signed private link in GitHub/logs.
2. **Destination and history**: official server-side `getMe`, `getChat` against configured allowlisted Telegram channel, then `getChatMember` for current administrator post right. Compare returned channel identity; reject other channels. The operator must inspect actual authenticated channel history for matching codes/link/ERID and provide a last observed message reference and timestamp. Bot API does not expose a general channel-history read; repo history is only corroboration. Missing/stale evidence blocks. Reject expired, paused or unknown projects, forbidden content, and any active global/channel cutoff (reuse the existing policy functions, check again just before reservation and send).
3. **Private upload**: authorized HTTPS multipart from trusted operator or existing private SSH/SFTP, not a public asset URL, GitHub artifact, or committed image. Validate manifest, media size limit (e.g. 10 MiB), PNG signature and dimensions, original exact SHA-256 plus caption fingerprint, UTF-8/Telegram caption limit before send. Avoid storing media/caption in access logs, and remove temporary bytes according to internal retention.
4. **Shared atomic reservation is required**: all queue and recovery paths that may send the same report must first claim one durable, globally unique report/placement ID. Existing generic store/code delivery keys cannot guarantee this. Otherwise a simultaneous broad worker may duplicate the placement. Minimum migration is a new service-role-only table with immutable unique report ID and `pending | sent | uncertain` state, timestamps, fingerprints and optional verified message ID. Atomic INSERT ... ON CONFLICT DO NOTHING; no reclaim window, no deletion/overwrite/retry on pending/uncertain/sent. Both queue and recovery must claim the same row, or recovery must be gated off while a verified exclusive operational lock prevents the queue from ever selecting the placement. Do not weaken existing delivery protections.
5. **Exactly one transport attempt**: multipart `sendPhoto` with exact caption and bytes, fixed verified destination, no reply-markup invention, no fallback, notification, generic selection or admin message. Persist pending reservation before network attempt (fail closed if database unavailable). If provider response is lost, invalid, timed out, or marking sent fails, leave blocked pending/uncertain; never resend automatically. Verify returned chat, message ID, photo and exact caption, then atomically mark sent. No automatic partner report. Operator confirms actual post permalink/photo/metadata in channel and submits the already-existing partner report separately.

## Proposed acceptance tests (synthetic data, no network)

| Scenario | Expected |
|---|---|
| Missing/invalid auth or missing bot configuration | 401/refuse; no provider call |
| Unknown/expired/rejected placement or cutoff changed | refuse; no reservation/send |
| Altered caption, missing code/ERID, mismatched image SHA/size | refuse |
| Wrong configured/returned channel or missing post permission | refuse |
| Missing/stale live-history review | refuse |
| Two concurrent queue/recovery requests for one report | one atomic claim, at most one sendPhoto |
| DB unavailable before reservation | no send |
| Provider failure, timeout, malformed response or DB finalization failure | pending/uncertain blocked forever until manual reconciliation; no retry |
| Existing sent row older than 14 days | blocked |
| Valid confirmed delivery | one matching photo/caption message; no fallback or admin notification |
| Provider error contains credential URL | safe redacted error only |

## Explicit go/no-go

No send route is implementable safely until both the manifest source is proven to bind real selected placement details and shared queue/recovery reservation exists (or a verified exclusive queue lock). This is the reason for this design-only PR, not a substitute for recovery or proof of current Telegram connectivity. The first implementation PR should establish the minimum shared claim and exact live detail fixture, then add a narrow fail-closed endpoint behind a disabled-by-default operator gate. Use the existing authorized server token only inside that server process. Verify private file transport and actual channel access before enabling for any real placement. Any production deploy/send requires separate review and explicit authorization.
