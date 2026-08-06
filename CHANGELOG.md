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