#!/usr/bin/env bash
# Restore PostgreSQL database and photo volume from a backup created by scripts/backup.sh.
# Usage: ./scripts/restore.sh backups/db-YYYYMMDDTHHMMSSZ.sql.gz backups/photos-YYYYMMDDTHHMMSSZ.tar.gz
set -euo pipefail

if [ $# -lt 2 ]; then
  echo "Usage: $0 <db-backup.sql.gz> <photos-backup.tar.gz>" >&2
  exit 1
fi

DB_DUMP="$1"
PHOTOS_TAR="$2"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
PG_USER="${POSTGRES_USER:-poultry}"
PG_DB="${POSTGRES_DB:-poultry}"

echo "[restore] Stopping backend to prevent concurrent writes..."
docker compose -f "$COMPOSE_FILE" stop backend

echo "[restore] Recreating database ${PG_DB}..."
docker compose -f "$COMPOSE_FILE" exec -T db \
  psql -U "$PG_USER" -d postgres -c "DROP DATABASE IF EXISTS \"${PG_DB}\";"
docker compose -f "$COMPOSE_FILE" exec -T db \
  psql -U "$PG_USER" -d postgres -c "CREATE DATABASE \"${PG_DB}\";"

echo "[restore] Restoring SQL dump ${DB_DUMP}..."
gunzip -c "$DB_DUMP" | docker compose -f "$COMPOSE_FILE" exec -T db \
  psql -U "$PG_USER" -d "$PG_DB" >/dev/null

echo "[restore] Starting backend and restoring media archive ${PHOTOS_TAR}..."
docker compose -f "$COMPOSE_FILE" start backend
docker compose -f "$COMPOSE_FILE" exec -T backend \
  sh -c "mkdir -p /data/photos && rm -rf /data/photos/* && tar -xzf - -C /data" < "$PHOTOS_TAR"

echo "[restore] Running alembic upgrade head to ensure schema matches current release..."
docker compose -f "$COMPOSE_FILE" exec -T backend uv run alembic upgrade head

echo "[restore] Done. Verify health at /api/health."
