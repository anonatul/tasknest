# TaskNest

TaskNest is a task management platform built as a pnpm monorepo with a Node.js/TypeScript API backend and shared packages.

## Prerequisites

- Node.js 22 (see `.nvmrc`)
- pnpm 9
- Docker (for the local PostgreSQL database)

## Quickstart

```bash
# Install dependencies
pnpm install

# Start the PostgreSQL database
pnpm db:up

# Copy environment variables
cp apps/api/.env.example apps/api/.env

# Apply migrations and seed demo data (admin/teacher/student accounts)
pnpm --filter @tasknest/api db:migrate
pnpm --filter @tasknest/api db:seed

# Run the API dev server
pnpm dev
```

Verify the API is running:

```bash
curl http://localhost:3000/api/v1/health
```

## Scripts

`pnpm db:down` stops the database. Other useful commands:

- `pnpm lint` - lint all packages
- `pnpm typecheck` - typecheck all packages
- `pnpm test` - run all tests
- `pnpm build` - build all packages
- `pnpm format` - format the entire repo with Prettier
- `pnpm --filter @tasknest/api db:deploy` - apply migrations without interaction (CI/deploy)
- `pnpm --filter @tasknest/api db:seed` - seed demo data
- `bash scripts/migrate-deploy.sh` - migrations + client regen for a deploy

## Monorepo Layout

```
tasknest/
├── apps/
│   └── api/            # API application
├── packages/
│   └── shared/         # Shared utilities and types
├── docs/               # Documentation
├── scripts/            # Development helper scripts
├── .husky/             # Git hooks
├── docker-compose.yml  # Local PostgreSQL setup
└── ...
```