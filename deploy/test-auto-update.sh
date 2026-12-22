#!/usr/bin/env bash
# Tests deploy/auto-update.sh against a real git repository, with stand-ins for docker, curl and backup.sh. Run in CI and by
# hand: `bash deploy/test-auto-update.sh`. Needs only git and bash.
# shellcheck disable=SC2016,SC2034 # the conditions are evaluated later, by check()
set -euo pipefail

script="$(cd "$(dirname "$0")" && pwd)/auto-update.sh"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
export GIT_CONFIG_GLOBAL="$work/gitconfig" GIT_CONFIG_SYSTEM=/dev/null
git config --global user.email test@example.com
git config --global user.name Test
git config --global init.defaultBranch main

mkdir "$work/bin"
# docker: images are described by files in $STATE; "up" fails or works by version.
cat > "$work/bin/docker" <<'S'
#!/usr/bin/env bash
case "$1 $2" in
	"pull -q") [ ! -e "$STATE/registry-down" ] ;;
	"image inspect") case "$*" in *backend*) cat "$STATE/backend" ;; *) cat "$STATE/frontend" ;; esac ;;
	"compose up") sed -n 's/^RUNNING_VERSION=//p' .env > "$STATE/running"; echo "up $(cat "$STATE/running")" >> "$STATE/calls" ;;
	"compose logs") ;;
esac
S
# curl: health answers unless the running version is the broken one; messages to ntfy are written down.
cat > "$work/bin/curl" <<'S'
#!/usr/bin/env bash
for last; do :; done
case "$last" in
	http://ntfy/*) echo "$last" >> "$STATE/messages" ;;
	*) if [ "$(cat "$STATE/running")" = "$(cat "$STATE/broken" 2>/dev/null || echo none)" ]; then exit 22; fi; echo '{"ok":true}' ;;
esac
S
printf '#!/bin/sh\nexit 0\n' > "$work/bin/sleep"
chmod +x "$work/bin/"*

commit() { git -C "$work/origin" commit -q --allow-empty -m "$1"; git -C "$work/origin" rev-parse HEAD; }
# A fresh origin with one commit, a checkout of it, and images built from that commit.
setup() {
	rm -rf "$work/origin" "$work/host" "$work/state"
	export STATE="$work/state"
	mkdir -p "$STATE" "$work/origin/deploy"
	git init -q "$work/origin"
	cp "$script" "$work/origin/deploy/"
	printf '#!/bin/sh\n[ ! -e "$STATE/backup-fails" ] && echo "ok /backups/x.gz"\n' > "$work/origin/deploy/backup.sh"
	chmod +x "$work/origin/deploy/"*.sh
	printf '.env\n.auto-update.*\n' > "$work/origin/.gitignore"
	git -C "$work/origin" add .
	first="$(commit first)"
	git clone -q "$work/origin" "$work/host"
	printf 'APP_BASE_URL=x' > "$work/host/.env" # no newline at the end, as in a file edited by hand
	image "$first"
	touch "$STATE/messages" "$STATE/calls" "$STATE/running"
}
image() { echo "$1" > "$STATE/backend"; echo "${2:-$1}" > "$STATE/frontend"; }
run() {
	set +e
	PATH="$work/bin:$PATH" BACKUP_DIR=/backups HEALTH_TIMEOUT=1 NOTIFY_URL=http://ntfy/info NOTIFY_ALERT_URL=http://ntfy/alert \
		"$work/host/deploy/auto-update.sh" > "$work/log" 2>&1
	code=$?
	set -e
}
head_is() { [ "$(git -C "$work/host" rev-parse HEAD)" = "$1" ]; }
version_is() { [ "$(sed -n 's/^RUNNING_VERSION=//p' "$work/host/.env")" = "$1" ]; }
messages_are() { [ "$(tr '\n' ' ' < "$STATE/messages")" = "$1" ]; }
no_restart() { [ ! -s "$STATE/calls" ]; }
check() {
	local name="$1"; shift
	for condition in "$@"; do
		if ! eval "$condition"; then echo "FAIL $name: $condition"; cat "$work/log"; exit 1; fi
	done
	echo "ok   $name"
}

setup; run
check "takes over a checkout that was built on the host" '[ $code = 0 ]' 'version_is ${first:0:7}' 'messages_are "http://ntfy/info "' 'grep -qx APP_BASE_URL=x "$work/host/.env"'
: > "$STATE/calls"; run
check "does nothing when the newest image runs" '[ $code = 0 ]' no_restart

second="$(commit second)"; run
check "waits while CI has not published the new commit" '[ $code = 0 ]' no_restart 'head_is $first'
image "$second" "$first"; run
check "waits until both images are from the same commit" '[ $code = 0 ]' no_restart 'head_is $first'
image "$second"; run
check "updates the images and the checkout together" '[ $code = 0 ]' 'version_is ${second:0:7}' 'head_is $second'

third="$(commit third)"; image "$third"; echo "${third:0:7}" > "$STATE/broken"; : > "$STATE/messages"; run
check "rolls back both when the new version does not answer" '[ $code = 1 ]' 'version_is ${second:0:7}' 'head_is $second' 'messages_are "http://ntfy/alert http://ntfy/alert "'
: > "$STATE/calls"; run
check "does not try the same broken version again" '[ $code = 0 ]' no_restart
fourth="$(commit fourth)"; image "$fourth"; run
check "takes the next version after a broken one" '[ $code = 0 ]' 'version_is ${fourth:0:7}' 'head_is $fourth'

setup; touch "$STATE/backup-fails"; run
check "does not update without a backup" '[ $code = 1 ]' no_restart 'messages_are "http://ntfy/alert "'

setup; second="$(commit second)"; git -C "$work/host" pull -q; run
check "waits when the checkout is ahead of the newest image" '[ $code = 0 ]' no_restart 'head_is $second' 'messages_are ""'

setup; git -C "$work/host" commit -q --allow-empty -m local; image "$(commit second)"; run
check "reports a checkout with its own commits" '[ $code = 1 ]' no_restart 'messages_are "http://ntfy/alert "'

setup; echo changed >> "$work/host/.gitignore"; run
check "reports local changes and leaves them alone" '[ $code = 1 ]' no_restart 'grep -qx changed "$work/host/.gitignore"'

setup; printf '\nRUNNING_VERSION=local\n' >> "$work/host/.env"; run
check "respects a version set by hand" '[ $code = 0 ]' no_restart 'version_is local'

setup; touch "$STATE/registry-down"
for _ in $(seq 1 13); do run; done
check "reports a registry that stays away, once" '[ $code = 0 ]' no_restart 'messages_are "http://ntfy/alert "'
