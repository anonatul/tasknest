# Changelog

All notable changes to TaskNest are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versioned per milestone.

## [Unreleased] — Milestones 16, 17, 18 (mobile surface waves)

Sequential mobile workstreams in dedicated clones/branches (M16 → M17 → M18), integrated per ADR D16. Mobile has no test harness; verification is typecheck + lint + `expo export --platform web` bundle.

### Added — Milestone 16 (Mobile auth & onboarding)
- Forced password-change flow: `app/(auth)/change-password.tsx` (current/new/confirm, client validation mirroring the API policy), `changePassword()` service → `POST /auth/change-password`, then clears the session and routes to login with a "password changed — sign in again" banner (server revokes all tokens on change; no dead-end).
- Silent refresh confirmed/completed in `src/services/http.ts` (401 → refresh → retry-once; excludes `/auth/login`, `/auth/refresh`, `/auth/logout`); failed refresh → local sign-out + login.
- Session hardening: logout clears tokens AND stored user; poor-network errors map to user-actionable messages.

### Added — Milestone 17 (Student task/dashboard/calendar surface)
- Dashboard (`index.tsx`): real `GET /dashboard` widgets (pending/due-today/overdue/upcoming/unread + latest announcement) with skeleton → data → empty + pull-to-refresh.
- Tasks (`tasks.tsx`): `GET /tasks` with a `FilterSheet` (status/type/priority/search/sort), infinite paging, skeleton/empty, deep-links to detail.
- Detail (`task/[id].tsx`): `GET /tasks/:id` (+ embedded attachments), optimistic `POST /tasks/:id/status` advancing NOT_STARTED → IN_PROGRESS → COMPLETED with rollback.
- Calendar (`calendar.tsx`): `GET /calendar?year=&month=` month grid with deadline markers; tap → task detail.
- Offline: cached-last-view with `StaleBanner`, refetch on foreground/`online` (react-query), no native deps.
- `src/services/student.ts` (colocated zod schemas), `src/features/student/*`, `src/components/student/*`.

### Added — Milestone 18 (Teacher publish/attach/progress surface)
- Manage tab (`manage.tsx`): paged `GET /tasks` with Open/Closed filter, aggregate submissions summary, FAB → publish; rows → progress.
- Publish (`create-task.tsx`): subject prefilled from the new `GET /me/subjects`, type/priority, due min=now, whole-class switch, attachment queue; optimistic `POST /tasks` with per-file attachment upload + inline rollback (`POST /tasks/:id/attachments`, multipart `file` field).
- Progress (`task-progress/[id].tsx`): `GET /tasks/:id` aggregate + `GET /tasks/:id/progress` per-student rows; Close (`POST /tasks/:id/close`) and Delete (`DELETE /tasks/:id`) behind a `ConfirmDialog` (delete requires typing the title); optimistic with rollback.
- `expo-document-picker ~57.0.1`; picker enforces the PDF/PNG/JPEG/DOCX/PPTX whitelist and 5-file / 20 MB caps (added UploadPicker pre-validation).

### Changed
- Added **`GET /me/subjects`** (TEACHER) returning `{id,name,code}[]` for the current session — integration seam for the teacher publish prefill (contract `MeSubjectSummary`, new module `packages/shared/src/api/me.ts`, tests `tests/integration/me.test.ts`).
- ADRs D27–D29 appended.

## [Unreleased] — Milestones 12, 14 (parallel wave 4)

Two parallel workstream agents (M12, M14) in dedicated clones/branches, integrated sequentially (process ADR D16).

### Added — Milestone 12 (Reminder scheduler worker)
- Worker `apps/api/workers/scheduler.worker.ts` + pure planner `packages/shared/src/jobs/reminderScheduler.ts`: fires T-3d / T-1d / due-today reminders exactly once for each open in-scope task.
- Exactly-once = advisory lock (schedules) + idempotent Notification create (`type: REMINDER`, `entityType: TaskReminder`, bucket-encoded `entityId` `${taskId}:T3|T1|T0`).
- DB lock helper `apps/api/src/shared/jobs/dbLock.ts` pins a `connection_limit=1` client (advisory locks are session-scoped); `--once`/`RUN_ONCE=1` one-shot mode; graceful SIGTERM/SIGINT exit.
- Pure clock-freeze planner (injectable `now`), `SCHEDULER_INTERVAL_MS` env; npm scripts `worker` / `worker:once`.

### Added — Milestone 14 (Admin analytics)
- ADMIN-only aggregate endpoints under `/analytics` (`authenticate()` + `requireRole('ADMIN')` inside the router; TEACHER/STUDENT → 403, unauth → 401).
- `GET /analytics` (summary), `/analytics/summary` (totals + tasksByStatus), `/analytics/tasks/by-type` (zero-filled all 10 types), `/analytics/tasks/by-subject` (volume + completion), `/analytics/completion` — all Prisma `count`/`groupBy` aggregates (no row loading, <500 ms asserted).
- Contracts in `packages/shared/src/api/analytics.ts` (reserved stub filled).

### Changed
- ADRs D24–D26 appended.

## [Unreleased] — Milestones 9, 13, 10 (parallel wave 3)

Three parallel workstream agents (M9, M13, M10) in dedicated clones/branches, integrated sequentially (process ADR D16), with cross-cutting seams (attachment purge) wired at integration.

### Added — Milestone 9 (Student dashboard & calendar)
- `GET /dashboard` (STUDENT) → `DashboardSummary { pending, dueToday, overdue, upcoming, unread, latestAnnouncement }`, computed from in-scope OPEN tasks only (reuses M5 `scopeOf`); fixed 7 queries, no N+1.
- `GET /calendar?year=&month=` (STUDENT) → `CalendarItem[]` for in-scope OPEN tasks in the month (bounds-inclusive); invalid year/month → 400.
- Contracts in `packages/shared/src/api/dashboard.ts`; the dashboard digest is `LatestAnnouncementSummary` (distinct from full `AnnouncementSummary`).

### Added — Milestone 13 (Announcements)
- `POST /announcements` (TEACHER) creates broadcast or subject-scoped announcements (assigns to subject-in-current-session or broadcasts when holding the assignment; tuple not in-session → 400/403).
- `GET /announcements` — students get their active enrollment's feed (unread badge), teachers authored-only, admins all.
- Fan-out via own `announcements.fanout.ts` (synchronous, idempotent via entity pre-check, `NotificationType.ANNOUNCEMENT`).
- Contracts in `packages/shared/src/api/announcements.ts`.

### Added — Milestone 10 (Attachments)
- Storage layer `shared/storage/cloud.ts`: `CloudStorage` interface + `createStorage()` factory (`LocalTestStorage` writing to `os.tmpdir()` by default; `CloudinaryStorage` automatic when `CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET` are set).
- Validation `shared/validation/mime.ts`: PDF/PNG/JPEG/DOCX/PPTX, magic-byte check → 415, unsupported → 400, >20 MB → 413.
- `POST/GET /tasks/:id/attachments`, `DELETE /tasks/:id/attachments/:id`; multer in-memory (≤5 files / ≤5 per task), ADMIN on task create, TEACHER on create/list; audit CREATE/DELETE.
- `attachmentsService.purgeTaskAttachments(taskId)` seam — **wired** into task hard-delete `remove()` during integration so attachment records/cleanup cascade.

### Changed
- Dashboard digest renamed `AnnouncementSummary` → `LatestAnnouncementSummary` to resolve a shared-barrel type collision with M13.
- Fixed cross-file DB-cleanup ordering in the legacy `auth`/`admin-users` suites (delete task dependents before `subject`/`user`), removing nondeterministic whole-file FK failures.
- ADRs D20–D23 appended.

## [Unreleased] — Milestones 6, 8, 11 (parallel wave 2)

Three parallel workstream agents (M6, M8, M11) in dedicated clones/branches, integrated sequentially (process ADR D16).

### Added — Milestone 6 (Bulk student import)
- `POST /admin/students/import` (ADMIN, multipart CSV ≤4 MB) → `201 { created, failed, failures[] }` with exact per-row reasons (duplicate email/reg, invalid program/semester/division/department/format) without aborting the batch.
- Resolution by codes/names (program→code, semester→program+number, division→semester+label, session→name/current); enrollments created against the current session. Email-or-registration **first-wins** re-import idempotency.
- Batch inserts (createMany) + one shared temporary argon2 hash for the batch (forces first-login change). 200 rows ≈ 366 ms.
- Dependency-free RFC-4180 CSV parser (`shared/utils/csv.ts`), `multer` added for multipart.
- Contracts in `packages/shared/src/api/student-import.ts`.

### Added — Milestone 8 (Student task surface)
- `GET /tasks` extended filters: `status`, `type`, `priority`, `subjectId`, `from`/`to` (inclusive dueAt bounds), `search`/`q` (case-insensitive ILIKE), `sort` whitelist (`dueAt|priority|createdAt` × asc/desc). Invalid params → 400. Pagination meta `{ page, limit, total }` reflects the filtered set.
- Filters applied as `{ AND: [roleBase, filters] }` so a student cannot leak closed/out-of-reach tasks. Teacher authored-only behavior preserved.
- Contracts in `packages/shared/src/api/task-queries.ts`.

### Added — Milestone 11 (Notifications, devices, fan-out)
- `GET /notifications` (unreadOnly/page/limit, `meta.unread`), `PATCH /notifications/:id/read` (idempotent, 404 hides foreign rows), `POST /notifications/read-all`.
- `POST /devices` (register/repoint by `fcmToken`, no dup rows, multiple devices), `DELETE /devices/:tokenId` (owner-only).
- Fan-out seam `shared/queues/notifier.ts`: `notifyTaskAssigned` / `notifyTaskDeadlineChanged` — in-scope cohort from reverse of M5 `scopeOf`, idempotent (createMany diff), fire-and-forget (<300 ms). **Wired** into task create (TASK_ASSIGNED) and deadline change (DEADLINE_UPDATED) in `tasks.service.ts` during integration.
- FCM transport `shared/fcm/fcm.ts`: interface + factory returning `NoopFcmTransport` until `FCM_SERVICE_ACCOUNT`/`FCM_PROJECT_ID` are set (real Firebase push documented as deployable-when-credentialed).
- Contracts in `packages/shared/src/api/notifications.ts`.

### Changed
- ADRs D17–D19 appended.

## [Unreleased] — Milestones 5, 7, 15 (parallel wave)

Delivered as a parallel workstream wave: three agents worked in dedicated local clones on per-milestone branches (M5, M7, M15), integrated sequentially on `main` (process ADR D16).

### Added — Milestone 5 (Academic master data & scope engine)
- Admin CRUD under `/api/v1/admin`: programs (+ nested `/:id/semesters`), semesters (+ `/:id/divisions`), divisions (+ assignments), academic sessions (list/create/patch + `/:id/activate` rollover), subjects (+ `/:id/teachers`), teacher↔subject assignments, enrollments (paginated list/create/patch). All ADMIN-gated, audit-logged, conflict → 409.
- "Single current session" enforced by the API (setting `isCurrent=true` while another is current → 409) plus the existing DB partial unique index.
- Scope engine `apps/api/src/shared/prisma/extensions.ts`: `scopeOf(studentId)` — exact in-scope task ids (division match, division-null breadth, historical-session exclusion, per-enrollment pairing) and `teacherAssignedToSubject()`.
- Shared contracts in `packages/shared/src/api/master-data.ts`.

### Added — Milestone 7 (Task management)
- `/api/v1/tasks`: role-scoped `GET /tasks` (teacher: authored-only + per-task submission counts; student: in-scope OPEN tasks, paginated, with `myStatus`), `POST` publish, `GET /tasks/:id`, owner-only `PATCH`/`DELETE`/`POST :id/close`, student `POST :id/status`, owner `GET :id/progress` (matrix of real states vs derived NOT_STARTED).
- Publish guards: `dueAt` must be in the future (400), teacher must be assigned to the subject in the current session (403 INVALID_SCOPE), division ⊆ subject's semester (400 INVALID_SCOPE).
- Student status lazy-upserts `TaskState`; COMPLETED is not downgraded (409 CONFLICT); closed tasks rejected (403); all five actions audit-logged via a module-local writer (ADR D14).
- Shared contracts in `packages/shared/src/api/tasks.ts`.

### Added — Milestone 15 (Mobile foundation)
- `apps/mobile` — Expo SDK 57 (Expo Router, RN 0.86, TypeScript strict, react-native-paper, TanStack Query, SecureStore).
- Dark-first MD3 design tokens + theme provider; `(auth)/(app)` SecureStore gate + role-aware tab bar.
- API layer built on `@tasknest/shared` (base path + envelope + zod-validated login), Bearer interceptor, single-flight `/auth/refresh` with logout fallback; 0 `any` in mobile code.
- Runbook in `apps/mobile/README.md`; NativeWind/EAS (ADR D15) deferred.

### Changed
- Root `pnpm test` → `pnpm -r --if-present test` (mobile has no tests yet).
- Full API suite now run against an isolated `tasknest_ci` database to protect the dev DB; integration files already sequential.
- ADRs D13–D16 appended.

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

## [Unreleased] — Milestone 4 (Identity & admin user management)

### Added
- **`GET /api/v1/admin/users`** admin user directory: pagination (`page`/`pageSize`, defaults 1/20) + filters (`role`, `status`, case-insensitive `search` on email/fullName), returns `PagedResult<UserSummary>`.
- **`POST /api/v1/admin/users/students`**: creates STUDENT + profile + active enrollment. Guards: 409 `DUPLICATE_ENTRY` email / registration number; 403 `INVALID_SCOPE` when the semester doesn't belong to the program or the division doesn't belong to the semester; 404 missing session. First-login change is forced (`passwordChangedAt = null`).
- **`POST /api/v1/admin/users/teachers`**: creates TEACHER + profile + `TeacherSubject` rows linked to the current session (duplicates skipped); 409 on duplicate staff code.
- **`PATCH /api/v1/admin/users/:id/status`**: activate/deactivate. Cannot deactivate yourself (403) and cannot deactivate the last active ADMIN (409 `CONFLICT`).
- **`POST /api/v1/admin/users/:id/reset-password`**: argon2 new hash, forces change on next login, revokes the entire refresh-token chain.
- **Audit trail** (`src/shared/audit.ts`): rows written for user/enrollment creates, activate/deactivate, and password resets (`CREATE`/`ACTIVATE`/`DEACTIVATE`/`RESET_PASSWORD`) with actor + entity IDs.
- **Shared contracts**: `UserSummary` / `PagedResult` in `@tasknest/shared/src/api/admin.ts`.
- **Tests**: 18 admin integration tests incl. scope validation, last-ADMIN and self-guards (service level), audit rows; vitest now runs test **files** sequentially (`fileParallelism: false` + `pool: 'forks'`) since multiple DB-touching suites share the Postgres instance.

### Changed
- `routes.ts` mounts `/admin` behind `authenticate` + `requireRole('ADMIN')`; users router lives at `/admin/users`.

### Fixed
- Admin test helper `seedAcademic()` now creates the owning `department` first; beforeEach truncation covers the newly added `department` table.

## [Unreleased] — Milestone 3 (Auth foundation)

### Added
- **`POST /auth/login|refresh|logout|change-password`** + `GET /me`, per `API.md §4`.
- **JWT access tokens** (HS256, 15 min default) carrying a `pwd` claim = epoch-second of `passwordChangedAt` at issue; a password change deterministically revokes every older token. Tokens stay opaque (no user data beyond standard claims).
- **Refresh-token rotation with chain revocation**: raw tokens hashed (SHA-256) in `refresh_tokens`; reuse of a rotated/revoked key revokes the user's entire session chain (`INVALID_REFRESH_TOKEN`).
- **Argon2id** password hashing (`shared/utils/password.ts`) — verified hash prefix in DB via unit test.
- **Middleware**: `authenticate` (JWT → `req.user`, `DEACTIVATED` → 403, missing `passwordChangedAt` → 403 `PASSWORD_CHANGE_REQUIRED`, opened for `/auth/change-password` and `/auth/logout`), `requireRole` (RBAC), in-memory login rate limiter (per-IP 5/min + per-email 10/min → `429 RATE_LIMITED` with `Retry-After`), `validate` (zod body).
- **Env contract**: `JWT_SECRET` (dev default, refused in production), access/refresh TTLs, rate-limit knobs; `DATABASE_URL`.
- **Test harness**: vitest `globalSetup` migrates + truncates the DB; 18 auth integration tests (rotation, chain-revoke, deactivated, first-login, rate limit, token expiry) + argon2/refresh-token unit tests — CI `quality` job now runs with a Postgres service.
- **Seed** now hashes real argon2 passwords (`SEED_USER_PASSWORD`, default `TaskNest#2026`) and stes `passwordChangedAt` so demo accounts log in immediately.

### Changed
- ESLint `ignores` now globs nested `dist` (the build output was being linted after `pnpm build`).
- API doc 429 example code fixed to the canonical `RATE_LIMITED`.