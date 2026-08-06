# Changelog

All notable changes to TaskNest are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versioned per milestone.

## [Unreleased] — Milestone 1 (Foundation)

### Added
- **pnpm monorepo**: workspace (`apps/*`, `packages/*`), Node 20.19+/pnpm 9 pinned via `packageManager` + `.nvmrc`.
- **Tooling**: TypeScript strict base config, ESLint 9 flat config (TS-aware, Prettier-composed), Prettier, Husky v9 + lint-staged, commitlint (Conventional Commits).
- **`@tasknest/shared`**: API envelope contracts (`ApiSuccess`/`ApiFailure`/`ApiFieldError`/`ApiResponse`), canonical error codes (`ApiErrorCode`), `API_VERSION`/`API_BASE_PATH`. Consumed as source, zero runtime deps.
- **`@tasknest/api` spine**: Express 5 app — helmet, JSON (1 MB), pino/pino-http request logging, `/api/v1` router, 404 catch-all, central error handler (HttpError → envelope, ZodError → 400, body-parse errors → 400, unhandled → 500).
- **`GET /api/v1/health`** health endpoint with uptime/version/env.
- **Config**: zod-validated env (fail-fast at boot) via `src/config.ts`; `.env.example`.
- **Docker**: `postgres:16` dev container with healthcheck + `db:up`/`db:down` scripts and CI Postgres smoke job.
- **CI**: GitHub Actions `quality` (lint → typecheck → build → test) + `postgres-smoke`.
- **Docs**: `PROJECT_CONTEXT.md` (ADR log), `TODO.md` (milestone tracker), README quickstart.

### Changed
- (none)

### Changed
- `ApiFieldError.code` is now strongly typed as `ApiErrorCode` (RFC A2).
- Error handler renders each error code through the canonical `ApiErrorCode` enum instead of string literals (A2).
- Config boot refactored to a pure `buildConfig(env)` factory (A1) — `process.env` read at the entrypoint; covered by new unit tests.

### Fixed
- Failure envelope always serializes `errors` array (API.md §1.1); adds top-level `code` for client dispatch on error type.
- Every failure envelope and unhandled-error log now carries a `requestId` (A3); a dedicated early middleware guarantees an id even when the body parser fails before pino-http runs.
- `/api/v1/health` responses are excluded from pino-http request logs (A4).
- Graceful shutdown calls `server.closeIdleConnections()` before closing to drop keep-alive sockets (A5).
- Documents D11 (shared/Metro consumability, deferred to M15) and D12 (health becomes readiness-aware when the DB lands in M2) in PROJECT_CONTEXT.md.

### Security
- `helmet` security headers; `x-powered-by` disabled; no secrets in repo (`.env` gitignored); no CORS needed for native client (D6).

## [Unreleased] — Milestone 2 (PostgreSQL schema & seed)

### Added
- **Prisma 6** in `@tasknest/api`: `prisma/schema.prisma` is the authoritative V1 schema — 15 tables + 8 enums, CUID PKs, table names exactly per `docs/DATABASE.md`.
- **Baseline migration** `20260806193226_init` applied cleanly to a fresh DB; includes raw SQL partial unique index `uq_academic_sessions_one_current` (D2, single current session) and commented-out `pg_trgm` task-title index for M8.
- **Seed** (`prisma/seed.ts`, idempotent): 1 ADMIN + 1 department + MCA(4 sem)/BCA(6 sem) programs + divisions + current session `2026-27` + subject `DS2001 Data Structures` + teacher/student/enrollment/teacher-subject links. Seeded logins use a placeholder hash until M3 (argon2).
- **`packages/shared`** canonical enums (`Role`, `UserStatus`, `TaskType`, `Priority`, `TaskStatus`, `StudentTaskStatus`, `NotificationType`, `Platform`) with guards, mirroring the DB enums.
- **Ops scripts**: `db:migrate`/`db:deploy`/`db:check`/`db:seed`/`prisma:generate`; `scripts/migrate-deploy.sh`; README quickstart covers migrate + seed.
- **CI `migrate-deploy` job**: fresh Postgres 16 service → `prisma migrate deploy` + `prisma migrate status` (non-interactive), mirroring prod deploy.

### Changed
- `apps/api/.env.example` gains `DATABASE_URL`; tsconfig now typechecks `prisma/`.

### Fixed
- `docs/DATABASE.md` supporting SQL referenced `is_current`, but the authoritative schema generates camelCase columns (`isCurrent`); the doc SQL now matches the migration exactly.