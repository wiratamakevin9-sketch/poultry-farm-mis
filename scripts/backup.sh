#!/usr/bin/env bash
# Daily backup of PostgreSQL database and uploaded photo/audio volume.
# Usage: ./scripts/backup.sh [backup_dir]
set -euo pipefail

BACKUP_DIR="${1:-./backups}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
PG_USER="${POSTGRES_USER:-poultry}"
PG_DB="${POSTGRES_DB:-poultry}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

mkdir -p "$BACKUP_DIR"

echo "[backup] Dumping PostgreSQL database ${PG_DB}..."
docker compose -f "$COMPOSE_FILE" exec -T db \
  pg_dump -U "$PG_USER" -d "$PG_DB" --no-owner --no-acl \
  | gzip -9 > "${BACKUP_DIR}/db-${STAMP}.sql.gz"

echo "[backup] Archiving photo & voice volume..."
docker compose -f "$COMPOSE_FILE" exec -T backend \
  tar -czf - -C /data photos > "${BACKUP_DIR}/photos-${STAMP}.tar.gz"

# Keep last 30 days of backups
find "$BACKUP_DIR" -type f \( -name "db-*.sql.gz" -o -name "photos-*.tar.gz" \) -mtime +30 -delete

echo "[backup] Completed:"
ls -lh "${BACKUP_DIR}/db-${STAMP}.sql.gz" "${BACKUP_DIR}/photos-${STAMP}.tar.gz"
