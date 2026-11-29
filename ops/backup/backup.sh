#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${MJ_AGE_RECIPIENT:?Set the recovery public key}"
: "${MJ_BACKUP_REMOTE:?Set the private rclone remote and prefix}"
: "${MJ_RECOVERY_CONFIG:?Set the private recovery configuration directory}"
: "${PGDATABASE:?Set the source database name}"
[[ "$MJ_AGE_RECIPIENT" == age1* && "$MJ_BACKUP_REMOTE" =~ ^[a-zA-Z0-9_-]+: ]] || exit 2
[[ -d "$MJ_RECOVERY_CONFIG" && -n "$(find "$MJ_RECOVERY_CONFIG" -type f -print -quit)" ]] || exit 2
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
read -r identifier < /proc/sys/kernel/random/uuid
set_id="$(date -u +%Y%m%dT%H%M%SZ)-$identifier"
target="${MJ_BACKUP_REMOTE%/}/$set_id"
encrypt() { age --recipient "$MJ_AGE_RECIPIENT" --output "$work/$1.age"; }

# Passwords come from libpq's private passfile. The database stream is encrypted
# immediately. Keep roles separately for review before a provider-managed restore.
pg_dump --no-password --format=custom | encrypt database.dump
pg_dumpall --no-password --roles-only --no-role-passwords | encrypt roles.sql
tar -czf - -C "$MJ_RECOVERY_CONFIG" . | encrypt configuration.tgz
(cd "$work" && sha256sum -- *.age > SHA256SUMS)
rclone copy "$work" "$target" --immutable
rclone check "$work" "$target" --download --one-way
# A set is restorable only after this final successful write.
printf '%s\n' "$set_id" | rclone rcat "$target/COMPLETE"
printf 'Verified encrypted recovery set %s\n' "$set_id"
