#!/usr/bin/env bash
# Rebuilds the website when Super Admin has pressed "Publish website". Run every minute from cron:
#   * * * * * /home/ubuntu/merepoints/deploy/publish-web.sh >> /home/ubuntu/publish-web.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
COMPOSE="${COMPOSE:-docker compose}"
# Where the build reads shop and contractor data from.
SEO_API_URL="${SEO_API_URL:-https://merepoints.com/v1}"

# Only one build at a time.
LOCK="${TMPDIR:-/tmp}/merepoints-publish.lock"
mkdir "$LOCK" 2>/dev/null || { [ -n "$(find "$LOCK" -maxdepth 0 -mmin +45)" ] && rmdir "$LOCK" && mkdir "$LOCK"; } || exit 0
trap 'rmdir "$LOCK"' EXIT

sql() { $COMPOSE exec -T db psql -U merepoints -d merepoints -qtAX -v ON_ERROR_STOP=1 -c "$1" < /dev/null; }

id="$(sql "UPDATE seo_publishes SET state = 'building', started_at = now() WHERE id = (SELECT id FROM seo_publishes WHERE state = 'requested' ORDER BY id LIMIT 1) RETURNING id" | tr -d '\r')"
[ -n "$id" ] || exit 0
echo "$(date -Is) publish $id: building"

# SEO_REQUIRED=1 stops the build if the data cannot be read, so the old pages stay online.
if $COMPOSE build --build-arg SEO_REQUIRED=1 --build-arg "SEO_API_URL=$SEO_API_URL" --build-arg "SEO_CACHE_BUST=$(date +%s)" web < /dev/null && $COMPOSE up -d --no-deps web < /dev/null; then
  sql "UPDATE seo_publishes SET state = 'done', ok = true, message = 'Website published.' WHERE id = $id"
  echo "$(date -Is) publish $id: done"
else
  sql "UPDATE seo_publishes SET state = 'done', ok = false, message = 'The website build failed; the old pages are still online.' WHERE id = $id"
  echo "$(date -Is) publish $id: FAILED"
  exit 1
fi
