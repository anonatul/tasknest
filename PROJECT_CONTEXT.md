# TaskNest — Project Context

Landing page for engineers. Every commit should honour the decisions below.

## What TaskNest is

Mobile-first academic task management for the Computer Applications Department (MCA & BCA).
Teachers are the single source of truth; students get dashboard, calendar, notifications.
See `docs/TaskNest-PRD.md` for product, `docs/ARCHITECTURE.md` for system design,
`docs/ROADMAP.md` for the milestone plan.

## Stack (fixed)

- **Workspace:** pnpm monorepo (`apps/*`, `packages/*`), Node 20.19+, pnpm 9.
- **API:** Express 5 + TypeScript (strict) + Prisma + PostgreSQL 16 + Zod + JWT (M3+).
- **Shared:** `packages/shared` — API envelope types, canonical error codes, DTOs; consumed as **source** by apps.
- **Mobile (M15+):** Expo Router + TypeScript + React Native Paper + NativeWind (layout only) + Zustand + TanStack Query + SecureStore/MMKV.

## Approved architecture decisions (ADR log)

| # | Decision | Ruling |
|---|---|---|
| D1 | Turbo? | No — `pnpm -r` scripts (2 packages). |
| D2 | Module resolution / build | `moduleResolution: bundler`; dev via `tsx`, build via `tsup`; `@tasknest/shared` consumed as source (no `dist` ceremony). |
| D3 | CI Postgres smoke | Yes — GitHub Actions `postgres-smoke` job. |
| D4 | Express | **Express 5** (async error propagation built in). |
| D5 | Env validation | **Zod now** (fail-fast at boot, `src/config.ts`). |
| D6 | CORS | Not installed — native mobile, no browser origin. Re-add if a web client appears. |
| D7 | commitlint | `@commitlint/config-conventional` defaults (scope optional). |
| D8 | `users.role` | Postgres enum, no `roles` table (DATABASE.md D1). |
| D9 | Status tracks (V1) | Teacher lifecycle `OPEN/CLOSED`; student self-track `NOT_STARTED/IN_PROGRESS/COMPLETED`. No submission in V1. |
| D10 | Division | `Task.division_id` nullable = "all divisions". |
| D11 | Shared package consumability | Source-first for the API. Before the mobile app starts (M15), either configure Metro workspace (`watchFolders`/`nodeModulesPaths`) or switch `@tasknest/shared` to a pre-built `dist` + dual `exports`. Deferred to M15 kickoff — flagged now because M2 adds Zod DTOs that make shared load-bearing. |
| D12 | Health semantics | `GET /api/v1/health` = liveness. When the DB lands (M2), add a `db` status field and split `/ready` for orchestration probes. |

## Definitions of Done (per milestone)

- lint + typecheck + tests green in CI
- contracts live in `@tasknest/shared` (no hand-built client schemas)
- docs updated (CHANGELOG + relevant `docs/*`)

## Conventions

- `docs/BACKEND.md` = backend folder layout (feature-first modules, thin controllers → services → repositories).
- Response envelope + error codes: `packages/shared/src/api/*`.
- Commits: Conventional Commits (commitlint enforced).