# Deploy: backup and automatic update

CI builds the two images, starts them together, scans them and publishes them in GHCR (`ghcr.io/hsk-dk/running-backend` and `running-frontend`), but only from `main` and only when every test is green. The Docker host fetches the finished images. Two scripts in `deploy/` take care of backup and rollout. Both run from cron on the host.

The host needs a `docker login ghcr.io` with a token that can read packages, as long as the images are private.

## Backup

`deploy/backup.sh` uses SQLite's online backup inside the backend container, checks the copy (`PRAGMA integrity_check`, valid gzip, not tiny) and saves `running-YYYY-MM-DD-HHMM.db.gz` in `BACKUP_DIR`. Only the owner can read the files: the database holds the keys for Garmin and Smashrun. Files older than `KEEP_DAYS` (default 14) are deleted. The app keeps running while it works.

Optional: `BACKUP_PING_URL` is a push monitor in Uptime Kuma. It gets `up` after a good backup and `down` if it fails.

## Automatic update

`deploy/auto-update.sh` looks at the tag `main` in GHCR. When it is a new version, the script takes a backup, fast-forwards this checkout to the commit the images were built from, writes the short commit id as `RUNNING_VERSION` in `.env` and restarts. It then waits up to 120 seconds for `/api/health` (which reads the database) and the frontend. If they do not answer, it goes back to the previous version and reports. A version it has rolled back from is written to `.auto-update.failed` and not tried again until you delete the file.

It waits, without a message, while the checkout is ahead of the newest images (CI is running, or it is red). It does nothing when the checkout is not on `main`, or when `RUNNING_VERSION` is `local` or starts with `v`: then the version is a choice made by hand. It reports once and writes `.auto-update.failed` when the checkout has local changes to tracked files or commits of its own.

To go back by hand: set `RUNNING_VERSION` in `.env` to an earlier commit id and run `docker compose up -d --no-build`. Put the current version in `.auto-update.failed`, or the script updates again within five minutes.

`bash deploy/test-auto-update.sh` tests the script without Docker. CI runs it too.

Migrations only go forward. If the script rolls back after a release with a new migration, the database may be newer than the old code. Restore it from the backup the script took (the path is in the log).

Optional: `NOTIFY_URL` is an ntfy topic address that gets a message on update. `NOTIFY_ALERT_URL` gets failures and rollbacks with high priority; without it they go to `NOTIFY_URL` too. `NOTIFY_TOKEN_FILE` is the path to a file holding one ntfy token, if ntfy requires login. Keep that file out of git (`ntfy.token` is ignored).

## Cron

```bash
# crontab -e on the Docker host
10 3 * * * BACKUP_DIR=/opt/backups /opt/docker/running-app/deploy/backup.sh >> /var/log/running-backup.log 2>&1
*/5 * * * * BACKUP_DIR=/opt/backups NOTIFY_URL=http://<ntfy>/<topic> NOTIFY_ALERT_URL=http://<ntfy>/<alert topic> NOTIFY_TOKEN_FILE=/opt/docker/running-app/ntfy.token /opt/docker/running-app/deploy/auto-update.sh >> /var/log/running-update.log 2>&1
```

The cron user must be able to run `docker` and `git` in the checkout and write the logs.

## Containers

Both containers have a read-only file system and only the rights they need. The backend runs as uid 1000. Its entrypoint gives the files in `data/sqlite` to that user at start, so a database from an earlier version, or one restored as root, needs no manual `chown`.

To run a local build instead of the published images: remove `RUNNING_VERSION` from `.env` or set it to `local`, and run `docker compose up -d --build`.

## Restore

```bash
cd /opt/docker/running-app
docker compose stop backend
gunzip -c /opt/backups/running-YYYY-MM-DD-HHMM.db.gz > data/sqlite/running.db
rm -f data/sqlite/running.db-wal data/sqlite/running.db-shm
docker compose start backend
```
