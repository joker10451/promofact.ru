# PromoFact Live Catalog: VPS runtime refresh

## Scope
A one-time application release adds a read-only refresh endpoint. Subsequent
updates from the already configured Perfluence widget do not require a Git
commit, dependency installation, or VPS restart. Approved manual offers still
come from customCoupons until the reviewed website placement is actually available
in the widget; the job does not invent a missing promotion, code, ERID or expiry.

- Runtime snapshot: `data/local/perfluence-live-widget.json`, ignored by Git.
- A failed fetch, invalid or empty feed, missing verified active offers, or
  suspicious >50% shrink (when the previous verified count is >=10) retains the
  previous complete snapshot. Expiry and publication policy continue to apply.
- Vercel and fixture builds retain their original bundled fallback. Pages never
  directly fetch the widget in ordinary production rendering.
- Only a successful refresh (or a change in time-dependent active eligibility)
  expires the catalog tag immediately and invalidates page caches. An unchanged
  refresh does not repeatedly invalidate the entire site.
- Authorization uses existing server-side credentials. No caller-supplied URL,
  promo code, personal data or partner credential is accepted.
- The worker is separate from the existing 20-minute campaign autopilot; it
  does not take projects, activate placements, send reports, or post to Telegram.

## Rollout
1. Run `npm run test:perfluence-live-catalog` and the normal lint/build/CI.
2. Release the reviewed application using the existing VPS deployment gate.
3. On the VPS, as the existing application user, run the new
   `scripts/vps-live-catalog-cron.sh` once. It uses the configured local server
   and existing authorization, not a new secret. A successful response contains
   counts and a snapshot timestamp, not promo codes or credentials.
4. The VPS owner installs that script in a separate once-per-minute cron job,
   with stdout/stderr redirected to the existing protected application logs.
   Keep the original campaign autopilot schedule unchanged. This branch does
   not automatically modify the VPS crontab or production deploy workflow.
5. Confirm that a genuinely new approved website offer present in the widget is
   visible on the canonical store page and in the catalog after a refresh;
   verify the code, correct placement link/ERID, conditions, and expiry.
   Do not generate synthetic affiliate clicks for testing.
6. If refresh fails, inspect the sanitized status and resolve the provider issue.
   Do not overwrite or delete the snapshot merely to force a smaller catalog live.
   To stop minute refresh, disable its separate cron entry. Keep the last snapshot
   until the owner has reviewed the reason and fallback inventory.

Target: approximately one to two minutes after a verified change reaches the
widget, assuming a healthy VPS and a configured minute job. This is not a
guarantee for cabinet-only manual offers or a page already open in a visitor's
browser. Existing expiration guards continue to operate in the client.

## Future work
A separately authenticated, auditable admin publication workflow for individual
reviewed website placements that are not in the widget, and a live visibility
check/alert. Do not expose a generic public coupon write endpoint or migrate to
a new Supabase schema before its security and ownership are verified.
