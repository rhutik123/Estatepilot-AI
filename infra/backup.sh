#!/usr/bin/env sh
set -eu

CONTAINER="${1:-estatepilot-postgres}"
DB_USER="${2:-estatepilot}"
DB_NAME="${3:-estatepilot}"
OUT_DIR="${4:-./backups}"

mkdir -p "$OUT_DIR"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
TARGET="${OUT_DIR}/estatepilot-${STAMP}.dump"

docker exec "$CONTAINER" pg_dump -U "$DB_USER" -Fc "$DB_NAME" > "$TARGET"
echo "Backup written to $TARGET"
