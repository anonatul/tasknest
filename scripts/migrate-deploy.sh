#!/usr/bin/env bash
# Apply pending migrations and (re)generate the Prisma client for deploy.
# Source the DATABASE_URL for the target environment the same way the app does.
set -euo pipefail

cd "$(dirname "$0")/.."

pnpm --filter @tasknest/api db:deploy
pnpm --filter @tasknest/api prisma:generate