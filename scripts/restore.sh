#!/bin/sh
# Usage: scripts/restore.sh backups/alumni-20261116T020000Z.dump   (replaces the live database contents)
set -eu
docker compose exec -T db pg_restore -U alumni -d alumni --clean --if-exists < "$1"
