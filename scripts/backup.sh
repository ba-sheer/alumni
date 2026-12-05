#!/bin/sh
# Nightly: dump, prove the dump restores into a scratch database, copy it off-site (S3/R2), prune local copies.
# `last_ok` is only written when every step succeeded; the compose healthcheck turns stale into "unhealthy".
set -eu
: "${PGPASSWORD:?}" "${BACKUP_S3_URL:?}" "${BACKUP_S3_KEY:?}" "${BACKUP_S3_SECRET:?}"
PG="-h db -U alumni"
tables() { psql $PG -d "$1" -Atc "select count(*) from information_schema.tables where table_schema = 'public'"; }

backup() {
  file="/b/alumni-$(date -u +%Y%m%dT%H%M%SZ).dump"
  pg_dump $PG -Fc -f "$file" alumni || return 1
  scratch="verify_$(date +%s)"
  createdb $PG "$scratch" || return 1
  ok=0
  if pg_restore $PG -d "$scratch" --exit-on-error "$file" \
     && [ "$(tables "$scratch")" = "$(tables alumni)" ] \
     && psql $PG -d "$scratch" -Atc 'select count(*) from members' >/dev/null; then ok=1; fi
  dropdb $PG --if-exists "$scratch"
  [ "$ok" = 1 ] || { echo "restore verification failed: $file" >&2; return 1; }
  curl -fsS --retry 3 --aws-sigv4 "aws:amz:${BACKUP_S3_REGION:-auto}:s3" --user "$BACKUP_S3_KEY:$BACKUP_S3_SECRET" \
    -H "x-amz-content-sha256: UNSIGNED-PAYLOAD" -T "$file" "${BACKUP_S3_URL%/}/$(basename "$file")" || return 1
  find /b -name '*.dump' -mtime +7 -delete
  date +%s > /b/last_ok
}

while true; do
  if backup; then echo "backup ok"; sleep 86400; else echo "backup FAILED; retrying in 1h" >&2; sleep 3600; fi
done
