#!/usr/bin/env bash
set -euo pipefail

if docker compose exec -T postgres pg_isready -U tasknest; then
  echo "PostgreSQL connection OK."
else
  echo "PostgreSQL connection FAILED." >&2
  exit 1
fi