#!/bin/sh
# Earlier versions ran as root, so the database on the host may belong to root. Give it to the app user (uid 1000) and
# drop the root rights before the server starts. Started as another user already: just run the command.
set -eu
if [ "$(id -u)" = 0 ]; then
	find /data ! -user 1000 -exec chown 1000:1000 {} +
	exec setpriv --reuid=1000 --regid=1000 --clear-groups "$@"
fi
exec "$@"
