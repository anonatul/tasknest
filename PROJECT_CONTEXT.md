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
| D13 | Master-data pagination | Academic admin lists use `page`/`limit` (API.md §10) — unlike M4's `page`/`pageSize`. Consistent going forward: single resource list shape = `{ items, total, page, pageSize? }`. |
| D14 | Task audit actions | Shared `writeAudit`'s action union can't express task-domain actions (STATUS/CLOSE). M7 uses a module-local writer (`tasks/tasks.audit.ts`) with an identical row shape. Consolidate into `shared/audit.ts` when the union grows (M11). |
| D15 | M15 required changes | Mobile foundation avoided suite-required changes: D11 resolved via Metro workspace resolution of `@tasknest/shared` (source); NativeWind/ tailwind deferred (Paper + design tokens only, per MOBILE.md fallback); EAS/APK deferred to M20. |
| D16 | Multi-workstream integration | Parallel milestone agents work in dedicated local clones on per-milestone branches; shared surface (`shared/index.ts` contract registration, route mounts, DB, docs) is owned by the integrator, who merges branches sequentially, resolves `routes.ts` conflates, and runs the full suite against an isolated `tasknest_ci` database. |
| D17 | Task fan-out seam | Cross-module fan-out to in-scope students is a published seam (`shared/queues/notifier.ts`) wired into `tasks.service.ts` by the integrator (fire-and-forget with error logging so a notifier failure never fails publish). |
| D18 | FCM deployment | No Firebase creds in repo. `createFcmTransport(env)` returns a `NoopFcmTransport` until `FCM_SERVICE_ACCOUNT` + `FCM_PROJECT_ID` are set; the real transport (admin SDK via computed dynamic import) ships behind the interface and activates when credentialed. |
| D19 | Import semantics | CSV student import uses email-or-registrationNumber **first-wins** idempotency, a single shared temporary argon2 hash (first-login change), and batch `createMany` for <5 s 2k-row throughput. |
| D20 | Storage-on-demand | No third-party storage at rest. `createStorage(env)` returns `LocalTestStorage` (writes to `os.tmpdir()/tasknest-attachments`) by default and activates `CloudinaryStorage` only when `CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET` exist — mirroring the D18 credential-gated pattern. |
| D21 | Attachment purge seam | Task hard-delete owns lifecycle: `attachmentsService.purgeTaskAttachments(taskId)` (storage destroy + DB row delete) is wired into `tasks.service.ts remove()` by the integrator so deleting a task can never orphan attachments or fail the transaction. |
| D22 | Announcement fan-out | Announcement distribution to in-scope students is a fan-out seam (`announcements.fanout.ts`) that is synchronous + idempotent (pre-check then `createMany`) so a stale/stale scope never distrusts the authoritative answer. |
| D23 | Shared type collisions | The shared barrel ships exactly one canonical type per domain concept: M9's dashboard announcement digest is `LatestAnnouncementSummary`, distinct from M13's full `AnnouncementSummary`, avoiding `export` name clashes that `tsc` rejects. |
| D24 | Reminder exactly-once | Reminder dispatch is exactly-once via two layers: a Postgres advisory lock (`pg_try_advisory_lock` on a `connection_limit=1`-pinned client, since advisory locks are session-scoped) serializes concurrent workers, and the Notification `(type, entityType, entityId)` pre-check+diff makes re-runs idempotent. Only the single current bucket (T-3/T-1/T-0) ever fires; past windows never retro-fire. |
| D25 | Scheduler purity | `packages/shared/src/jobs/reminderScheduler.ts` is a pure, dependency-free clock-freeze planner (`now` injected); all I/O (lock, dispatch, interval, signals) lives in the `apps/api/workers/scheduler.worker.ts` entrypoint. |
| D26 | Analytics read-only | M14 analytics are read-only Prisma `count`/`groupBy` aggregates (no row loading, `<500 ms` asserted); ADMIN middleware applied inside the module router so no routes.ts guard is required. |
| D27 | Teacher subjects seam | The teacher's task-publish form prefills from `GET /me/subjects` (TEACHER-only; the teacher's assigned subjects for the *current* session; `{id,name,code}[]`), closing the gap left by admin-only `/admin/subjects`. |
| D28 | Mobile verification | The mobile app has no unit-test harness; milestone DoD for `apps/mobile` is `typecheck` + `expo lint` + `expo export --platform web` (bundles every route). Integrator-owned mobile shell files (`(tabs)/_layout`, `(app)/_layout`, `services/http|schemas|auth`, `store/auth`) are never touched by workstream agents — they report a diff instead. |
| D29 | Optimistic client cache | Mobile mutations (student status advance, teacher close/delete, publish rollback) write the React Query cache optimistically with rollback-on-error; server truth is re-established via cache invalidation, never by full-screen reloads. |

## Definitions of Done (per milestone)

- lint + typecheck + tests green in CI
- contracts live in `@tasknest/shared` (no hand-built client schemas)
- docs updated (CHANGELOG + relevant `docs/*`)

## Conventions

- `docs/BACKEND.md` = backend folder layout (feature-first modules, thin controllers → services → repositories).
- Response envelope + error codes: `packages/shared/src/api/*`.
- Commits: Conventional Commits (commitlint enforced).