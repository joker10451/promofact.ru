#!/usr/bin/env bash
# Read-only partner feed refresh, separate from the 20-minute campaign autopilot.
set -euo pipefail
umask 077
exec 9>/tmp/promofact-live-catalog.lock
flock -n 9 || exit 0
LOG_FILE="/tmp/promofact-live-catalog.log"
if [ -f "$LOG_FILE" ] && [ "$(wc -c < "$LOG_FILE")" -gt 524288 ]; then
  tail -n 200 "$LOG_FILE" > "${LOG_FILE}.tmp" && mv "${LOG_FILE}.tmp" "$LOG_FILE"
fi
set -a
[ -f /etc/promofact.env ] && . /etc/promofact.env
[ -f /srv/promofact/.env.production.local ] && . /srv/promofact/.env.production.local
set +a
SECRET="${TELEGRAM_POSTING_SECRET_DEPLOYED:-${TELEGRAM_POSTING_SECRET:-${CRON_SECRET:-}}}"
if [ -z "$SECRET" ]; then
  echo "[$(date -Is)] ERROR: no refresh secret configured"
  exit 1
fi
# Do not follow redirects or invoke the campaign/Telegram mutation endpoint.
curl --fail-with-body --silent --show-error --max-time 45 -X POST \
  -H "Host: promofact.ru" \
  -H "X-Forwarded-Proto: https" \
  -H "Authorization: Bearer ${SECRET}" \
  "http://127.0.0.1:3000/api/perfluence-live/refresh"
echo
