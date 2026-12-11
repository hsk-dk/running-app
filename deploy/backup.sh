#!/usr/bin/env bash
# Nightly backup of the Running SQLite database. Run from cron on the Docker host. See docs/deploy.md.
#   BACKUP_DIR=/path/to/backups ./deploy/backup.sh
#
# Uses SQLite's online backup API inside the backend container, so the copy is consistent while the app runs.
# The copy is checked (PRAGMA integrity_check, valid gzip, not tiny) before it replaces anything.
#
# Optional: BACKUP_PING_URL is a push monitor in Uptime Kuma. It gets "up" after a good backup and "down" if it fails.
set -euo pipefail

cd "$(dirname "$0")/.."
BACKUP_DIR="${BACKUP_DIR:?Set BACKUP_DIR}"
KEEP_DAYS="${KEEP_DAYS:-14}"
BACKUP_PING_URL="${BACKUP_PING_URL:-}"

ping_kuma() {
	if [ -n "$BACKUP_PING_URL" ]; then curl -fsS -m 10 -G --data-urlencode "status=$1" --data-urlencode "msg=$2" "$BACKUP_PING_URL" >/dev/null || true; fi
}

mkdir -p "$BACKUP_DIR"
out="$BACKUP_DIR/running-$(date +%F-%H%M).db.gz"
tmp="data/sqlite/.backup.tmp"
# Never leave a half-written file behind, however the script ends. A failure is reported to Kuma.
trap 'rc=$?; rm -f "$out.tmp" "$tmp"; if [ "$rc" -ne 0 ]; then ping_kuma down "Backup failed (exit $rc)"; fi' EXIT

docker compose exec -T backend python - <<'PY'
import os, sqlite3, sys
src = sqlite3.connect(os.environ.get("DATABASE_PATH", "/data/running.db"))
dst = sqlite3.connect("/data/.backup.tmp")
src.backup(dst)
result = dst.execute("PRAGMA integrity_check").fetchone()[0]
dst.close()
src.close()
if result != "ok":
    sys.exit("integrity_check: " + result)
PY

gzip -c "$tmp" > "$out.tmp"
gzip -t "$out.tmp"
if [ "$(stat -c %s "$out.tmp")" -lt 200 ]; then
	echo "The backup is suspiciously small: nothing saved" >&2
	exit 1
fi
mv "$out.tmp" "$out"

find "$BACKUP_DIR" -name 'running-*.db.gz' -mtime +"$KEEP_DAYS" -delete
ping_kuma up "$(basename "$out") $(du -h "$out" | cut -f1)"
echo "ok $out"
