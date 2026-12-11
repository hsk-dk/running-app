#!/usr/bin/env bash
# Automatic rollout of Running. Run from cron on the Docker host, for example every 5 minutes. See docs/deploy.md.
#   BACKUP_DIR=/path/to/backups ./deploy/auto-update.sh
#
# The app is built on the host from this git checkout, so the procedure follows `origin/main`:
#   1. Compare HEAD with origin/main. If they are the same, nothing happens.
#   2. Take a backup with backup.sh. If it fails, nothing is updated.
#   3. Fast-forward to origin/main and run `docker compose up -d --build`.
#   4. Wait for /api/health. If it does not answer ok (or the build fails): go back to the previous commit and report.
#
# Migrations only go forward. If the script rolls back after a release with a new migration, the database may be newer than
# the old code: restore it from the backup the script just took (the path is in the log).
#
# A version that has been rolled back from is not tried again until you delete .auto-update.failed.
set -euo pipefail

cd "$(dirname "$0")/.."
BRANCH="${BRANCH:-main}"
BACKUP_DIR="${BACKUP_DIR:?Set BACKUP_DIR}"
HEALTH_URL="${HEALTH_URL:-http://localhost:18000/api/health}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-120}"
# Optional: an ntfy topic address that receives a message on update and on failure.
NOTIFY_URL="${NOTIFY_URL:-}"
# Optional: a file holding one ntfy token, if ntfy requires login. Sent as Authorization: Bearer.
NOTIFY_TOKEN_FILE="${NOTIFY_TOKEN_FILE:-}"
NOTIFY_AUTH=""
if [ -n "$NOTIFY_TOKEN_FILE" ] && [ -r "$NOTIFY_TOKEN_FILE" ]; then NOTIFY_AUTH="$(cat "$NOTIFY_TOKEN_FILE")"; fi

log() { echo "$(date '+%F %T') $*"; }
notify() {
	log "$1"
	if [ -n "$NOTIFY_URL" ]; then curl -fsS -m 10 ${NOTIFY_AUTH:+-H "Authorization: Bearer $NOTIFY_AUTH"} -H "Title: Running" -d "$1" "$NOTIFY_URL" >/dev/null || true; fi
}

# Only one run at a time, also if an update takes longer than the cron interval.
exec 9>.auto-update.lock
flock -n 9 || exit 0

if [ "$(git rev-parse --abbrev-ref HEAD)" != "$BRANCH" ]; then
	log "Not on $BRANCH: auto-update is skipped"
	exit 0
fi

git fetch -q origin "$BRANCH"
current="$(git rev-parse HEAD)"
latest="$(git rev-parse "origin/$BRANCH")"
[ "$current" = "$latest" ] && exit 0
# A version that has already been rolled back from, or could not be started, is not tried again. Delete the file to retry.
if [ "$(cat .auto-update.failed 2>/dev/null)" = "$latest" ]; then exit 0; fi

short="${latest:0:7}"
was="${current:0:7}"

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
	echo "$latest" > .auto-update.failed
	notify "Error: the checkout has local changes, so $short is not applied. Clean it up, then delete .auto-update.failed"
	exit 1
fi
if ! git merge-base --is-ancestor "$current" "$latest"; then
	echo "$latest" > .auto-update.failed
	notify "Error: $was is not an ancestor of origin/$BRANCH ($short), so nothing is updated"
	exit 1
fi

log "New version $short (running $was): taking a backup"
if ! backup="$(./deploy/backup.sh)"; then
	echo "$latest" > .auto-update.failed
	notify "Error: the backup before the update to $short failed. No update"
	exit 1
fi
log "$backup"

healthy() {
	local deadline=$((SECONDS + HEALTH_TIMEOUT))
	while [ "$SECONDS" -lt "$deadline" ]; do
		if curl -fsS -m 5 "$HEALTH_URL" 2>/dev/null | grep -q '"ok": *true'; then return 0; fi
		sleep 5
	done
	return 1
}

git merge --ff-only -q "origin/$BRANCH"
if docker compose up -d --build && healthy; then
	docker image prune -f >/dev/null 2>&1 || true
	notify "Updated from $was to $short"
	exit 0
fi

echo "$latest" > .auto-update.failed
notify "Error: $short does not start or answer ok on /api/health. Rolling back to $was. Backup: ${backup#ok }"
docker compose logs --tail 50 || true
git reset --hard -q "$current"
if docker compose up -d --build && healthy; then
	notify "Back on $was. If $short had a new migration, restore the database from the backup"
else
	notify "Error: $was does not answer after the rollback either. Restore the database from ${backup#ok }"
fi
exit 1
