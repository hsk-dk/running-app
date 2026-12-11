# Deploy: backup and automatic update

Running is built on the Docker host from this git checkout (`docker compose up -d --build`). Two scripts in `deploy/` take care of backup and rollout. Both run from cron on the host.

## Backup

`deploy/backup.sh` uses SQLite's online backup inside the backend container, checks the copy (`PRAGMA integrity_check`, valid gzip, not tiny) and saves `running-YYYY-MM-DD-HHMM.db.gz` in `BACKUP_DIR`. Files older than `KEEP_DAYS` (default 14) are deleted. The app keeps running while it works.

Optional: `BACKUP_PING_URL` is a push monitor in Uptime Kuma. It gets `up` after a good backup and `down` if it fails.

## Automatic update

`deploy/auto-update.sh` compares `HEAD` with `origin/main`. When origin is ahead it takes a backup, fast-forwards, runs `docker compose up -d --build` and waits up to 120 seconds for `/api/health`. If the build fails or the app does not answer ok, it goes back to the previous commit, rebuilds and reports. A version it has rolled back from is written to `.auto-update.failed` and not tried again until you delete the file.

It does nothing when the checkout is not on `main`, has local changes to tracked files, or `HEAD` is not an ancestor of `origin/main`. It reports that once and writes `.auto-update.failed`.

Migrations only go forward. If the script rolls back after a release with a new migration, the database may be newer than the old code. Restore it from the backup the script took (the path is in the log).

Optional: `NOTIFY_URL` is an ntfy topic address that gets a message on update and on failure. `NOTIFY_TOKEN_FILE` is the path to a file holding one ntfy token, if ntfy requires login. Keep that file out of git (`ntfy.token` is ignored).

## Cron

```bash
# crontab -e on the Docker host
10 3 * * * BACKUP_DIR=/opt/backups /opt/docker/running-app/deploy/backup.sh >> /var/log/running-backup.log 2>&1
*/5 * * * * BACKUP_DIR=/opt/backups NOTIFY_URL=http://<ntfy>/<topic> NOTIFY_TOKEN_FILE=/opt/docker/running-app/ntfy.token /opt/docker/running-app/deploy/auto-update.sh >> /var/log/running-update.log 2>&1
```

The cron user must be able to run `docker` and `git` in the checkout and write the logs.

## Restore

```bash
cd /opt/docker/running-app
docker compose stop backend
gunzip -c /opt/backups/running-YYYY-MM-DD-HHMM.db.gz > data/sqlite/running.db
rm -f data/sqlite/running.db-wal data/sqlite/running.db-shm
docker compose start backend
```
