#!/usr/bin/env bash
# Automatic rollout of Running. Run from cron on the Docker host, for example every 5 minutes. See docs/deploy.md.
#   BACKUP_DIR=/path/to/backups ./deploy/auto-update.sh
#
# CI publishes the images only after every test and the security scan are green, so this script follows the published images
# and not `main` itself:
#   1. Find the newest image from main (the tag `main` in GHCR). Is it the one that runs, nothing happens.
#   2. Take a backup with backup.sh. If it fails, nothing is updated.
#   3. Fast-forward this checkout (compose.yaml and these scripts) to the commit the image was built from, write
#      RUNNING_VERSION in .env and restart.
#   4. Wait for the backend (it reads the database) and the frontend. If they do not answer: go back and report.
#
# Migrations only go forward. If the script rolls back after a release with a new migration, the database may be newer than
# the old code: restore it from the backup the script just took (the path is in the log).
#
# RUNNING_VERSION=local or v* in .env is a choice made by hand: the script then does nothing.
# A version that has been rolled back from is not tried again until you delete .auto-update.failed.
set -euo pipefail

cd "$(dirname "$0")/.."
BRANCH="${BRANCH:-main}"
BACKUP_DIR="${BACKUP_DIR:?Set BACKUP_DIR}"
HEALTH_URL="${HEALTH_URL:-http://localhost:18000/api/health}"
FRONTEND_URL="${FRONTEND_URL:-http://localhost:18080/}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-120}"
# Optional ntfy topic addresses. NOTIFY_URL gets a message on update. NOTIFY_ALERT_URL gets failures and rollbacks with high
# priority; without it they go to NOTIFY_URL too.
NOTIFY_URL="${NOTIFY_URL:-}"
NOTIFY_ALERT_URL="${NOTIFY_ALERT_URL:-$NOTIFY_URL}"
# Optional: a file holding one ntfy token, if ntfy requires login. Sent as Authorization: Bearer.
NOTIFY_TOKEN_FILE="${NOTIFY_TOKEN_FILE:-}"
NOTIFY_AUTH=""
if [ -n "$NOTIFY_TOKEN_FILE" ] && [ -r "$NOTIFY_TOKEN_FILE" ]; then NOTIFY_AUTH="$(cat "$NOTIFY_TOKEN_FILE")"; fi
BACKEND=ghcr.io/hsk-dk/running-backend
FRONTEND=ghcr.io/hsk-dk/running-frontend

log() { echo "$(date '+%F %T') $*"; }
# send <address> <priority> <tags> <message>
send() {
	if [ -n "$1" ]; then curl -fsS -m 10 ${NOTIFY_AUTH:+-H "Authorization: Bearer $NOTIFY_AUTH"} -H "Title: Running" -H "Priority: $2" -H "Tags: $3" -d "$4" "$1" >/dev/null || true; fi
}
notify() { log "$1"; send "$NOTIFY_URL" default "running,update" "$1"; }
alert() { log "$1"; send "$NOTIFY_ALERT_URL" high "running,warning" "$1"; }

# Only one run at a time, also if an update takes longer than the cron interval.
exec 9>.auto-update.lock
flock -n 9 || exit 0

current="$(sed -n 's/^RUNNING_VERSION=//p' .env)"
case "$current" in
	local|v*) log "RUNNING_VERSION=$current is set by hand: auto-update is skipped"; exit 0 ;;
esac
if [ "$(git rev-parse --abbrev-ref HEAD)" != "$BRANCH" ]; then
	log "Not on $BRANCH: auto-update is skipped"
	exit 0
fi

revision_of() { docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$1"; }

# GHCR can be away for a while. Report it once, when it has failed for about an hour (12 runs).
if ! { docker pull -q "$BACKEND:main" && docker pull -q "$FRONTEND:main"; } >/dev/null; then
	misses=$(($(cat .auto-update.misses 2>/dev/null || echo 0) + 1))
	echo "$misses" > .auto-update.misses
	if [ "$misses" -eq 12 ]; then alert "Error: the images cannot be fetched from ghcr.io (12 tries). Is docker login still valid?"; fi
	log "The images could not be fetched (try $misses)"
	exit 0
fi
rm -f .auto-update.misses

revision="$(revision_of "$BACKEND:main")"
if [ -z "$revision" ]; then alert "Error: $BACKEND:main has no revision label"; exit 1; fi
# The two images are published one after the other: wait for the next run if only one of them is new.
if [ "$revision" != "$(revision_of "$FRONTEND:main")" ]; then log "The two images are not from the same commit yet"; exit 0; fi
latest="${revision:0:7}"
[ "$latest" = "$current" ] && exit 0
if [ "$(cat .auto-update.failed 2>/dev/null)" = "$latest" ]; then exit 0; fi

give_up() {
	echo "$latest" > .auto-update.failed
	alert "$1"
	exit 1
}

before="$(git rev-parse HEAD)"
git fetch -q origin "$BRANCH"
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
	give_up "Error: the checkout has local changes, so $latest is not applied. Clean it up, then delete .auto-update.failed"
fi
if ! git merge-base --is-ancestor "$before" "$revision"; then
	# The checkout is newer than the newest image: CI is still running, or it is red.
	if git merge-base --is-ancestor "$revision" "$before"; then log "The checkout is ahead of the newest image $latest: waiting for CI"; exit 0; fi
	give_up "Error: ${before:0:7} is not an ancestor of $latest, so nothing is updated"
fi

# The commit tags must exist, so .env always points at a fixed version and a rollback works.
docker pull -q "$BACKEND:$latest" >/dev/null
docker pull -q "$FRONTEND:$latest" >/dev/null

log "New version $latest (running ${current:-a local build}): taking a backup"
if ! backup="$(./deploy/backup.sh)"; then give_up "Error: the backup before the update to $latest failed. No update"; fi
log "$backup"

set_version() {
	if grep -q '^RUNNING_VERSION=' .env; then
		sed -i "s/^RUNNING_VERSION=.*/RUNNING_VERSION=$1/" .env
	else
		# .env may lack a newline at the end.
		[ -z "$(tail -c1 .env)" ] || echo >> .env
		echo "RUNNING_VERSION=$1" >> .env
	fi
}
healthy() {
	local answer deadline=$((SECONDS + HEALTH_TIMEOUT))
	while [ "$SECONDS" -lt "$deadline" ]; do
		answer="$(curl -fsS -m 5 "$HEALTH_URL" 2>/dev/null || true)"
		if grep -q '"ok": *true' <<< "$answer" && curl -fsS -m 5 -o /dev/null "$FRONTEND_URL" 2>/dev/null; then return 0; fi
		sleep 5
	done
	return 1
}

git merge --ff-only -q "$revision"
set_version "$latest"
if docker compose up -d --no-build && healthy; then
	notify "Updated from ${current:-a local build} to $latest"
	exit 0
fi

echo "$latest" > .auto-update.failed
alert "Error: $latest does not start or answer ok. Rolling back to ${current:-the local build}. Backup: ${backup#ok }"
docker compose logs --tail 50 || true
git reset --hard -q "$before"
set_version "$current"
if docker compose up -d --no-build && healthy; then
	alert "Back on ${current:-the local build}. If $latest had a new migration, restore the database from the backup"
else
	alert "Error: ${current:-the local build} does not answer after the rollback either. Restore the database from ${backup#ok }"
fi
exit 1
