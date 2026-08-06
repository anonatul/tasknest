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

### Fixed
- Failure envelope always serializes `errors` array (API.md §1.1); adds top-level `code` for client dispatch on error type.

### Security
- `helmet` security headers; `x-powered-by` disabled; no secrets in repo (`.env` gitignored); no CORS needed for native client (D6).