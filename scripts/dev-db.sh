#!/usr/bin/env bash
set -euo pipefail

docker compose up -d postgres

for _ in $(seq 1 12); do
  status="$(docker inspect --format '{{.State.Health.Status}}' tasknest-postgres 2>/dev/null || echo 'unhealthy')"
  if [[ "$status" == "healthy" ]]; then
    echo "PostgreSQL is healthy."
    exit 0
  fi
  echo "Waiting for PostgreSQL to become healthy (status: $status)..."
  sleep 5
done

echo "PostgreSQL did not become healthy within 60 seconds." >&2
exit 1