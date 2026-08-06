# TaskNest — Implementation Roadmap (v1)

Senior-engineering view over the approved designs:
`ARCHITECTURE.md` · `DATABASE.md` · `API.md` · `BACKEND.md` · `MOBILE.md`.

Each milestone is **independently testable**, ships value, and avoids mixing unrelated features. Backend chain (M1→M14) is the critical path; mobile (M15→M19) can run parallel once the API contracts in `packages/shared` are frozen.

**Complexity scale:** S ≤ 3d · M ≤ 5–6d · L ≤ 10d · XL ≥ 12d · Effort = solo working days.

---

## M1 — Foundation & monorepo

- **Goal:** Repo that boots, lints, tests, and builds; every later milestone rides on it.
- **Files:** `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `packages/shared/src/*`, `apps/api/src/{config.ts,app.ts,server.ts,routes.ts}`, `.env.example`, `docker-compose.yml`, `.github/workflows/ci.yml`, `.eslintrc.cjs`, `.prettierrc`, Husky
- **Complexity:** M (3–4d)
- **Depends on:** —
- **Acceptance:**
  - `pnpm lint`, `pnpm typecheck`, `pnpm test` all green on `main` via GitHub Actions.
  - `docker compose up -d postgres` boots reachable Postgres 16.
  - `GET /api/v1/health` returns `200 { success: true }`.
  - Conventional Commits enforced; Husky pre-commit runs lint+format.
  - Two devs can build from a clean checkout in < 10 min.

---

## M2 — PostgreSQL schema & seed

- **Goal:** Ship the approved schema from `DATABASE.md` as the single source of truth.
- **Files:** `apps/api/prisma/schema.prisma`, `migrations/*`, `seeds/`, `scripts/migrate-deploy.sh`, `packages/shared/src/enums.ts`
- **Complexity:** M (4–5d)
- **Depends on:** M1
- **Acceptance:**
  - `prisma migrate dev` produces one baseline migration applying cleanly to a fresh DB.
  - All 8 enums + CUID PKs present; table/column names match `DATABASE.md`.
  - Partial unique index (single current session) exists via migration SQL (verified in `psql`).
  - Seed creates 1 ADMIN + department + MCA/BCA programs + semesters + 1 session + sample subject/teacher/enrollment.
  - `prisma migrate deploy` exercised in CI (non-interactive).
  - `prisma studio` shows no stray tables/columns.

---

## M3 — Auth foundation (JWT, RBAC middleware)

- **Goal:** Know *who* is calling; every subsequent endpoint is gated from day one.
- **Files:** `apps/api/src/shared/middleware/{authenticate,requireRole,rateLimiter,errorHandler}.ts`, `shared/utils/{jwt,password,apiError,apiResponse,logger}.ts`, `modules/auth/*`
- **Complexity:** M (4–5d)
- **Depends on:** M2
- **Acceptance:**
  - `POST /auth/login|refresh|logout|change-password` pass full integration suite (valid / token-expired / revoked / rotated).
  - Access (15 min) + rotated refresh; refresh-reuse revokes the whole session chain.
  - `DEACTIVATED` → 403; missing `passwordChangedAt` → 403 `PASSWORD_CHANGE_REQUIRED`.
  - Rate limiter returns 429 after N login attempts.
  - No endpoint reachable without a valid JWT except the 2 public ones.
  - Argon2 hash stored in DB verified in a test.

---

## M4 — Identity: users/students/teachers, admin management

- **Goal:** Full account lifecycle so admins can onboard everyone.
- **Files:** `modules/users`, `modules/students`, `modules/teachers`, `audit_logs` writes
- **Complexity:** L (8–10d)
- **Depends on:** M3
- **Acceptance:**
  - Admin CRUD for students (+enrollment) and teachers (+subject links); per-route authorization enforced.
  - RBAC matrix test: any non-admin hitting admin routes → 403.
  - `PATCH /admin/users/:id/status` deactivate/reactivate; self/last-ADMIN restrictions enforced.
  - `reset-password` revokes all tokens and forces change.
  - Audit rows written for every admin action (verified in DB).

---

## M5 — Academic master data & scope engine

- **Goal:** The enrollment-driven scope computation on which tasks/notifications depend.
- **Files:** `modules/academic` (sessions), `modules/programs`, `modules/semesters`, `modules/divisions`, `modules/subjects`, `modules/teacher-subjects`, `modules/enrollments`, `shared/prisma/extensions.ts` (scope helpers), API §10
- **Complexity:** XL (10–12d)
- **Depends on:** M4
- **Acceptance:**
  - Admin CRUD for programs→semesters→divisions→subjects→teacher-subjects→enrollments; conflicts → 409.
  - "Single current session" enforced by DB + API.
  - `scopeOf(studentId)` returns the EXACT task set expected from fixtures: scope match, division-null match, historical-session exclusion.
  - Rollover flow (`isActive=false`) preserves history fixtures.
  - Student active-task query stays under 50 ms on fixture data.

---

## M6 — Bulk student import (CSV)

- **Goal:** Admins onboard hundreds of students in one pass — make-or-break for teacher adoption.
- **Files:** `modules/students/students.import.service.ts`, `shared/utils/csv.ts`, admin CSV endpoint
- **Complexity:** M (3–4d)
- **Depends on:** M5 (scope resolution by program/semester codes)
- **Acceptance:**
  - Fixture CSV → `201 { created, failed, failures[] }` with exact per-row failure reasons.
  - Duplicate email / bad program / missing semester are captured; other rows still commit.
  - 2k-row import completes < 5 min (local env).
  - Re-running after a partial failure does not duplicate rows.

---

## M7 — Task management (teacher publish + student state)

- **Goal:** The core domain: publish a task in < 30 s, owner CRUD, assignment states.
- **Files:** `modules/tasks/*` (controller/service/repo/routes/schemas), `tasks.scope.ts`, task status endpoints, progress endpoint
- **Complexity:** XL (10–12d)
- **Depends on:** M4 (identity), M5 (scope)
- **Acceptance:**
  - Publish triple-tested: happy path, `INVALID_SCOPE` (not assigned), deadline-not-in-future.
  - Owner-only: PATCH/DELETE/close by another teacher → 403.
  - Student status transitions (IN_PROGRESS/COMPLETED) enforced; COMPLETED not downgraded.
  - `GET /tasks/:id/progress` matrix (real states vs derived "not started") matches fixtures.
  - Response shapes match `docs/API.md` 1:1 (contract test against `packages/shared`).
  - Teacher `GET /tasks` returns authored tasks only (no cross-teacher data).

---

## M8 — Student task surface: list, filters, search

- **Goal:** All student core reads with consistent behavior from the task API.
- **Files:** `modules/tasks/tasks.queries.ts`, task filter schemas, `shared/utils/pagination.ts`
- **Complexity:** L (5–6d)
- **Depends on:** M7
- **Acceptance:**
  - Filters (status/type/priority/subject/from/to/search/sort) each return the correct subset; boundaries tested.
  - Pagination meta correct (page/limit/total); invalid params → 400.
  - Search via ILIKE (trgm) on title; sort whitelist enforced, anything else → 400.

---

## M9 — Dashboard & calendar (aggregation)

- **Goal:** The "What do I work on now?" widgets + deadline calendar — the PRD's primary student promise.
- **Files:** `modules/dashboard/*`, calendar endpoint (under tasks), dashboard/calendar schemas
- **Complexity:** L (4–5d)
- **Depends on:** M8
- **Acceptance:**
  - Dashboard fixture: pending / dueToday / overdue / upcoming counts match computed control.
  - Unread-badge + latest announcements render correct values.
  - Calendar maps fixture due-dates 1:1; invalid year/month → 400.
  - No N+1 in any dashboard widget (SQL budget test).

---

## M10 — Attachments & file storage

- **Goal:** Teacher can attach a real file in the publish flow; secure from the start.
- **Files:** `modules/tasks/attachments.{service,repository,routes}.ts`, `shared/storage/cloudinary.ts`, upload middleware, `shared/validation/mime.ts`
- **Complexity:** L (6–8d)
- **Depends on:** M7, Cloudinary env configured
- **Acceptance:**
  - Multipart ≤ 20 MB, ≤ 5 files/task; magic-byte mismatch → 400/415; oversize → 413.
  - Upload → download URL round-trip via test Cloudinary account; delete purges remote object (404 after).
  - Hard-delete task → attachments + remote files gone (orphan check).
  - Two concurrent uploads of the same file → deterministic result.

---

## M11 — Notifications: feed, fan-out, devices, FCM

- **Goal:** Publish → in-app feed + push, near-real-time.
- **Files:** `modules/notifications/*`, `modules/devices/*`, `shared/queues/notifier.ts`, `shared/fcm/fcm.ts`, `@tasknest/shared` notification types
- **Complexity:** L (8–10d)
- **Depends on:** M7 (task events), M5 (scope), M1 (worker pattern)
- **Acceptance:**
  - Creating a task inserts a Notification per in-scope user; scope changes re-fan correctly.
  - Feed, unread count, mark-single, mark-all all return correct state.
  - Device tokens register/unregister per user; a reused token is repointed (no duplicates).
  - FCM topic send verified; at least 1 real push lands on a test emulator (EAS dev build) and bumps unread.
  - Fan-out is non-blocking: publish response < 300 ms on fixtures.

---

## M12 — Reminder scheduler (worker)

- **Goal:** T-3d / T-1d / due-today reminders fire exactly once.
- **Files:** `shared/jobs/reminderScheduler.ts`, `apps/api/workers/scheduler.worker.ts`, DB lock helper
- **Complexity:** M (3–4d)
- **Depends on:** M11
- **Acceptance:**
  - Clock-freeze tests: T-3, T-1, T-0 each fire exactly once (unique-key guard).
  - Two workers running concurrently → single-fire (lock test).
  - Missed window back-fills current bucket only (no duplicates).
  - Worker exits cleanly on SIGTERM.

---

## M13 — Announcements

- **Goal:** Teacher → class broadcast; student feed; reuses the notification pipeline.
- **Files:** `modules/announcements/*`, schemas, fan-out hook (reuses M11)
- **Complexity:** M (3–4d)
- **Depends on:** M11 (fan-out), M7 (teacher), M5 (scope)
- **Acceptance:**
  - Publish scoped by subject/division/session; student list filters correctly across fixtures.
  - Create announcement → Notification rows for recipients (+1 unread each).
  - Teacher not assigned to a subject cannot announce it (403 INVALID_SCOPE).
  - Feed is read-only.

---

## M14 — Admin analytics

- **Goal:** Operations visibility.
- **Files:** `modules/analytics/*`, admin aggregate queries
- **Complexity:** L (4–5d)
- **Depends on:** M7, M9
- **Acceptance:**
  - Totals (students/teachers/subjects/tasks/announcements) match fixture DB exactly.
  - Task-by-type, by-subject, completion drill-downs match counts.
  - ADMIN-only; TEACHER → 403.
  - Response < 500 ms on fixture data.

---

## M15 — Mobile foundation

- **Goal:** Navigable shell with real API wiring; nothing shipped blind.
- **Files:** `apps/mobile/*` (Expo init), `src/lib/theme/*`, `tailwind.config.js`, `src/services/http.ts`, root layout + role-aware tabs skeleton, SecureStore bootstrap
- **Complexity:** L (5–6d)
- **Depends on:** M1 (shared package), M3 (auth contract), EAS account
- **Acceptance:**
  - App boots; dark theme tokens apply consistently (visual snapshot).
  - `(auth)/(app)` gate: no token → login; token → tabs; logout resets gate.
  - API layer live: axios interceptors + Zod response validation via `@tasknest/shared`.
  - Typed routes compile clean; no `as any` runtime.
  - CI builds a dev-client APK (EAS) — catches build-matrix regressions.

---

## M16 — Mobile auth & onboarding

- **Goal:** Full auth experience including forced reset; no dead-ends.
- **Files:** `app/(auth)/login.tsx`, `change-password.tsx`, `src/features/auth/*`, session bootstrap
- **Complexity:** S–M (2–3d)
- **Depends on:** M15, M3 (API)
- **Acceptance:**
  - Login → dashboard; guest screens guarded; logout clears tokens + device.
  - 403 `PASSWORD_CHANGE_REQUIRED` auto-routes to change-password with next-step.
  - Refresh happens behind the scenes (no bounce to login on timeout).
  - Poor-network behavior recovers correctly (injected network tests).

---

## M17 — Student app surface (tasks, dashboard, calendar)

- **Goal:** Student value stream live on device.
- **Files:** `src/features/tasks/*`, `src/features/dashboard/*`, `src/features/calendar/*`, `src/components/*`
- **Complexity:** L (7–9d)
- **Depends on:** M16, M8/M9 API
- **Acceptance:**
  - Dashboard widgets show real data (skeleton → data → empty state).
  - Task list respects FiltersSheet; detail shows description + attachments + status; status actions update badge.
  - Calendar visuals match due-dates; task → detail deep-link.
  - Offline: cached last view with stale banner; refetch on reconnect (TanStack).

---

## M18 — Teacher surface (publish, attach, progress)

- **Goal:** The teacher <30s task-publish loop with real uploads and progress.
- **Files:** `src/features/teacher`, task form, upload action, progress rows
- **Complexity:** L (6–8d)
- **Depends on:** M17, M7/M10 API
- **Acceptance:**
  - Create task < 30 s with subject prefilled + async upload; appears in Manage tab.
  - Optimistic publish with rollback on error.
  - Progress screen reads per-student rows; close/delete with ConfirmDialog.
  - Attachment picker: PDF/PNG/DOCX/PPTX accepted; size/limit errors surfaced.

---

## M19 — Mobile notifications & push

- **Goal:** The PRD's push loop visible on device.
- **Files:** `src/features/notifications/*`, `src/lib/notifications.ts`, device registration
- **Complexity:** M (4–5d)
- **Depends on:** M17, M11 API
- **Acceptance:**
  - Feed + unread badge + mark-read.
  - Push token registered on login; removed on logout.
  - Incoming push (triggered via notifier on dev) deep-links to the task; badge driven by unread count.
  - Permission flow handled (granted / denied with retry hint).

---

## M20 — Hardening & production deploy

- **Goal:** Reach "safe to run a real class" state.
- **Files:** e2e suite, production Dockerfile/compose, deploy workflow (GitHub Actions), dependency audit, runbook
- **Complexity:** L (7–8d)
- **Depends on:** M18, M19, M3/M11 final
- **Acceptance:**
  - e2e happy path green: teacher creates → student sees → student updates status → notification arrives.
  - `pnpm audit` no high-risk leftovers; helmet headers verified via curl.
  - `NODE_ENV=production` boots with docs; env secrets required; INFO-level logging.
  - Deploy to a test server (Docker + Postgres TLS) + smoke test.
  - Load test (10k notifications) stays within budget, no blocking.
  - Internal test build (APK) ready.

---

## Dependency graph

```
M1 ─▶ M2 ─▶ M3 ─▶ M4 ─▶ M5 ─▶ M6
                │         └───▶ M7 ─▶ M8 ─▶ M9
                │               │
                │               └──▶ M10 ─▶ M11 ─▶ M12
                │               │        └──▶ M13
                │               └──▶ M14 (uses M8/M9)
                ▼
M15 ─▶ M16 ─▶ M17 ─▶ M18 ─▶ M19 ─▶ M20
 (mobile chain may start once M3 + shared contracts are frozen; M17 needs M8/M9 API)
```

## Parallelization advice

- **Solo/small team:** critical path ≈ M1→M12 + M17 + M20 → **~10–12 weeks**; M13/M14/M19 can trail.
- **Two pods:** Pod A runs M1–M14 (backend). Pod B forks at **M15 once `packages/shared` contracts are frozen** (after M8/M9); both land at M20.
- Do not merge a milestone that fails its acceptance matrix.

## Definition of Done (every milestone)

- All acceptance criteria green in CI (lint + typecheck + unit + integration).
- `packages/shared` contracts used — no hand-built client schemas.
- Docs updated where behavior changed (per-milestone changelog).
- Ship the seam, not the spice.
