# TaskNest — Technical Architecture (v1)

> Companion to `docs/TaskNest-PRD.md`. Authoritative engineering design for the MVP. Target: Computer Applications Department (MCA & BCA), mobile-first.

---

## 1. Verdict on the PRD

The PRD is strong on product and mostly sensible on stack. The decision changes below are the ones that must be settled **before** Phase 1, because they reshape the schema and the UI.

### Decision changes (challenge the PRD)

| # | Challenge | PRD says | Change |
|---|---|---|---|
| 1 | Student status vs V1 scope | `Submitted / Returned / Approve` statuses + teacher `Return Tasks` permission exist, but V1 has no student submission | V1 track = `NOT_STARTED / IN_PROGRESS / COMPLETED` (self-marked). `SUBMITTED / RETURNED / APPROVED` re-added with the V2 submission feature. |
| 2 | Static student→semester | `One Student → one Program, one Semester` | `enrollments` table (student × program × semester × division × session, `is_active`). Current scope = active enrollment. |
| 3 | Tasks unanchored in time | `AcademicSessions` entity exists but never used | `Task.session_id` required. Prevents next year's tasks leaking to this year's cohort. |
| 4 | Function of two theme systems | React Native Paper + NativeWind | Single MD3 theme system (Paper). NativeWind reserved for layout utilities only. Decide via ADR before Phase 1. |
| 5 | Submissions entity in data model | §11.3 lists `Submissions` while §4.2 defers it | Remove from V1 schema. Model lean in V2. |
| 6 | Expo Go push | "Instant notifications" success metric | FCM requires a **development build** (EAS dev client), not Expo Go. Budget it into Phase 1. |
| 7 | "Clean Architecture" ceremony | Controller/Service/Repository/Interface per layer | Thin controllers → services → Prisma (repository = Prisma, no wrapper interface). No per-use-case classes or factory layers. |
| 8 | Division broadcast rule | Undefined | `Task.division_id` nullable → `null` = "all divisions of the subject". |
| 9 | Multi-teacher subjects | Open question | A subject may have multiple teachers, all with full CRUD; `created_by` on each task + audit log. No ownership model in V1. |

### Accepted as-is (sensible for this size)

- Single-department monolith, Express + Prisma + PostgreSQL + JWT + REST `/api/v1`.
- Generic `Task` entity over per-type modules.
- Multer + Cloudinary for attachments; Firebase Cloud Messaging for push.
- Zod validation at middleware boundary; RBAC server-side; argon2/bcrypt hashing.
- One department now, `department_id` FK everywhere for cheap multi-dept later.

---

## 2. High-level architecture

```
┌──────────────────┐         HTTPS          ┌────────────────────────────┐
│  Mobile App       │──────────────────────▶│  Backend (Node/Express)   │
│  (React Native,  │     REST /api/v1       │  modules/ (auth, tasks,   │
│   Expo, TS)       │                        │  subjects, notifications, │
└──────────────────┘                        │  announcements, users)    │
        │ HTTPS                                  └───────────┬───────────┘
        │ expo-notifications                              Prisma / PostgreSQL
        ▼                                                   ▼
   ┌───────────┐   FCM    ┌─────────────────┐        ┌───────────────────┐
   │    FCM     │◀────────│ Notification     │        │  PostgreSQL 16    │
   └───────────┘          │  fan-out (async) │        │  single instance  │
                          └─────────────────┘        └─────────┬─────────┘
        ┌──────────────┐      HTTP uploads      ┌──────────────▼─────────┐
        │  Cloudinary   │◀──────────────────────│ Multer (memoryStorage) │
        │  (files/CDN)  │                       └────────────────────────┘
        └──────────────┘
```

- Monolith backend. One process serves REST + scheduler. No microservices at this scale.
- **Async push fan-out**: publish responds immediately; notification rows + FCM sends run in a background job.
- **Scheduler** (reminders T-3d / T-1d / T) in a separate process, single-instance gated by a DB lock.

---

## 3. Mobile architecture

```
app/
├── (auth)/            → login, changePassword
├── (app)/             → protected group (token check before mount)
│   └── (tabs)/        → dashboard, tasks, notifications, search, profile
│   └── task/[id].tsx  → detail
│   └── announcement/[id].tsx
components/
features/              → dashboard/, tasks/, tasks/announcements/, notifications/, profile/
hooks/                 → useAuth, useTasks, useNotifications, useDashboard
services/              → API client (axios), secure storage, device token
store/                 → zustand (auth, theme, UI state only)
types/                 → API models (shared with backend package)
constants/             → enums mirroring backend, theme tokens
lib/                   → queryClient, theme (single MD3 theme)
assets/
```

**State split (strict):**
- **Server state → TanStack Query**: fetch cache, focus refetch, optimistic mutations. 90% of all data.
- **Client/UI state → Zustand**: theme, auth flags, tab/filter ephemeral state.
- Never copy TanStack data into Zustand.

**Working rules:**
- **Forms:** React Hook Form + Zod (schemas shared with backend so both agree on shape).
- **Storage:** `expo-secure-store` for access + refresh tokens; MMKV for non-secret cache (last dashboard snapshot, filters).
- **Offline (V1):** read-only snapshot of last synced tasks from MMKV; TanStack Query `persist` with `staleTime`. No offline writes.
- **Push:** `expo-notifications` on a **dev-client build** (not Expo Go). FCM topics keyed by scope.
- **Files:** `expo-document-picker` for teachers; `expo-file-system` for download/open; format previews in-app.

**Theme decision (ADR-1):** React Native Paper is the component system with a **single dark-first MD3 theme** as the default; NativeWind is used only for layout utilities (spacing / flex), never for color semantics. Avoids two sources of truth for dark mode.

---

## 4. Backend architecture

```
src/
├── modules/
│   ├── auth/            → login, refresh, logout, change-password
│   ├── users/           → me, admin user CRUD
│   ├── students/        → admin student CRUD + bulk CSV import
│   ├── academic/        → programs, semesters, sessions, enrollments, divisions
│   ├── subjects/        → subjects + teacher-subject assignment
│   ├── tasks/           → CRUD, task status, lifecycle, attachments
│   ├── announcements/   → publish, feed
│   ├── notifications/   → device tokens, in-app feed, fan-out job, reminder scheduler
│   └── dashboard/       → student/api-composite
├── shared/
│   ├── middleware/      → auth, rbac, validate (zod), error, rate-limit
│   ├── lib/             → prisma client, logger (pino), env config, cloudinary client
│   ├── jobs/            → cron: reminders; queue: notification fan-out
│   └── utils/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── tests/               → vitest unit + supertest integration
```

Layering rules:
- Controller: parse → validate → call service → uniform response envelope. No business logic.
- Service: business rules, scope/ownership checks, transaction control.
- Repository: Prisma queries. **Do not** wrap Prisma in a synthetic repository interface.
- Each module exports its routes; `app.ts` mounts them under `/api/v1` with global middleware order.

---

## 5. Database architecture

Normalized (PRD §11.3). Two structural amendments: `enrollments` (challenge #2) and `session_id` scope everywhere (challenge #3).

### Entity list (V1)

| Entity | Key fields / notes |
|---|---|
| `departments` | id, name, code |
| `programs` | id, department_id, name (MCA/BCA), code |
| `semesters` | id, program_id, number |
| `divisions` | id, semester_id, label (A/B) — real data table, not a string |
| `academic_sessions` | id, name, start_date, end_date, is_current |
| `users.role` | enum (no `roles` table — see DATABASE.md D1) |
| `users` | id, role_id, email (unique), password_hash (argon2id), name, status, password_changed_at |
| `teachers` | user_id (PK/FK), staff_code |
| `students` | user_id (PK/FK), registration_number (unique) |
| `enrollments` | id, student_id, program_id, semester_id, division_id NULL, session_id, is_active, unique(student_id, session_id) |
| `subjects` | id, name, code, program_id, semester_id |
| `teacher_subjects` | id, teacher_id, subject_id, session_id, unique composite |
| `tasks` | id, subject_id, teacher_id, session_id, title, description, type (ENUM), priority (ENUM), due_at, division_id NULL, status (OPEN/CLOSED), created_at, updated_at |
| `task_attachments` | id, task_id, cloudinary_public_id, url, mime_type, size_bytes |
| `task_user_states` | id, task_id, user_id, status (NOT_STARTED/IN_PROGRESS/COMPLETED), updated_at, unique(task_id, user_id) |
| `announcements` | id, author_teacher_id, subject_id NULL, session_id, division_id NULL, title, body |
| `notifications` | id, user_id, type (TASK_ASSIGNED/DEADLINE_UPDATED/ANNOUNCEMENT/REMINDER), entity_type, entity_id, title, body, is_read, created_at |
| `device_tokens` | id, user_id, fcm_token (unique), platform, last_seen |
| `refresh_tokens` | id, user_id, token_hash, expires_at, revoked_at, device_info |

### Removed from V1 (per challenge #1 / #5)

- `submissions` — joins not built. V2 only.
- `SUBMITTED / RETURNED / APPROVED` statuses in any state — re-added V2.
- `roles` table — replaced by `users.role` enum (see DATABASE.md D1).

### Indexes (scalability-critical)

- `tasks (session_id, subject_id)`, `tasks (due_at)`, `tasks (status)`
- `task_user_states (user_id, status)` — dashboard/queue
- `notifications (user_id, is_read, created_at)` — feed + badge
- `enrollments (program_id, semester_id, division_id, session_id, is_active)` — fan-out scope resolution
- `refresh_tokens (user_id)`, `device_tokens (user_id)`

### Relationships

```
departments ─1─N─ programs ─1─N─ semesters ─1─N─ divisions
users ─1─1─ roles
users ─1─1─ students ─1─N─ enrollments ─N─1─ academic_sessions
users ─1─1─ teachers ─1─N─ teacher_subjects ─N─1─ subjects (<- program/semester)
users ─1─N─ tasks (teacher) → task_attachments / task_user_states
teachers ─1─N─ announcements
users ─1─N─ notifications / device_tokens / refresh_tokens
```

---

## 6. Authentication flow

- **Access JWT**: short (10–15 min), stateless, sent on every authorized request.
- **Refresh JWT**: long-lived (30 days), stored **hashed** in `refresh_tokens` for rotation + revocation.
- **Login flow:** `POST /auth/login` → validate → return `accessToken + refreshToken + user + role`. refresh token returned only to SecureStore.
- **Interception:** axios request interceptor attaches `Bearer`; response interceptor on 401 → `POST /auth/refresh` → retry original; on refresh failure → purge SecureStore → route to `(auth)`.
- **Onboarding for students/teachers:** admin creates account → gets temporary password → first login forces `POST /auth/change-password` (enforced by `password_changed_at IS NULL`).
- **Reset:** admin issues temp password (no email infra in V1).
- **RBAC:** role middleware (`requireRole: ['TEACHER','ADMIN']`) + object-level ownership guard in the service (`assertTeacherOwnsSubject`, `assertStudentInScope`). Never trust UI.
- **Security:** argon2id with per-user salts; refresh rotation on every use; revoke all on password change; rate-limit login.

---

## 7. Notification flow

1. Teacher publishes a task (or updates a deadline) → task/update committed, response returned immediately.
2. **Background fan-out job:**
   - Compute recipient set = students with active enrollment matching `subject → program/semester` + `task.division_id` (null = all) + `session_id`.
   - Batch-insert `notifications` rows (type `TASK_ASSIGNED`/`DEADLINE_UPDATED`).
   - Send FCM push via **topic** per scope: `p{p}_s{s}_d{div}` (devices subscribe/unsubscribe on login/logout).
3. **In-app feed:** reads `notifications` for the user; badge from `is_read=false`; mark-single / mark-all.
4. **Automatic reminders:** scheduler, `node-cron`, hourly:
   - T-3 days, T-1 day, T-0 (> due today) batch to `notifications` with type `REMINDER`.
   - Idempotent: unique tag (task_id + user_id + reminder-bucket) prevents duplicates.
   - Separate process with a DB-held lock to avoid double-firing on multi-instance deploys.
5. Device token registered at login (`POST /device`); removed on logout or on FCM error (looks like a revoked token).

---

## 8. File upload flow

1. Client → `POST /api/v1/tasks/:id/attachments` (FormData, file).
2. Multer `memoryStorage` with size limits (e.g. ≤ 50MB, ≤ 5 files/task).
3. Server validates **magic bytes**, not the extension header: PDF `%PDF`, PNG/JPEG sniff; DOCX/PPTX zip signature. Allowed MIME allowlist.
4. Stream to **Cloudinary** (`resource_type: auto`); store `cloudinary_public_id`, `url`, `mime_type`, `size_bytes` in `task_attachments`.
5. Client shows/opens via the returned CDN URL (public-read for dept-internal V1).
6. Delete → removes the `cloudinary_public_id`.
7. A cleanup job removes orphaned uploads from failed multipart.

---

## 9. API communication flow

```
RN ── axios ── interceptor adds Bearer
   │ 401 ─▶ /auth/refresh ─▶ retry (single-flight)
   ▼
   express: helmet → cors(no browser origin → not needed) → rate-limit
             → zod validate (query/params/body)
             → auth (JWT) → rbac (role) → controller → service (scope guard) → prisma
   ▼
   envelope: { success: true, data }           error: { success: false, message, errors[] }
   global error handler → pino log → 4xx/5xx
```

**Endpoint map (V1):**

```
POST   /auth/login           POST /auth/refresh        POST /auth/logout
POST   /auth/change-password
GET    /dashboard
GET    /tasks?subject&status&priority&dueFrom&dueTo&type   (student)
POST   /tasks                                         (teacher)
PATCH /tasks/:id          DELETE /tasks/:id           (teacher)
POST   /tasks/:id/attachments                         (teacher)
GET    /tasks/:id/progress                          (teacher)
POST /announcements                              (teacher)
GET    /announcements                             (student)
GET    /notifications        PATCH /notifications/:id/read
POST   /devices             DELETE /devices/:token
ADMIN  /admin/users /students /programs /semesters /sessions /enrollments /subjects /teacher-subjects /analytics
```

---

## 10. Recommended libraries (final)

| Layer | Choice |
|---|---|
| Mobile | Expo SDK 50+, Expo Router, TypeScript (strict), React Native Paper (+ NativeWind layout-only), TanStack Query, Zustand, React Hook Form, Zod, Axios, expo-secure-store, expo-notifications, expo-document-picker, expo-file-system, react-native-mmkv |
| Backend | Express, TypeScript (strict), Prisma, PostgreSQL 16, Zod, Argon2, jsonwebtoken, multer, node-cron, cloudinary SDK, helmet, express-rate-limit, pino, vitest + supertest |
| Shared | `packages/shared` monorepo (same TS types + Zod schemas + API contract) via pnpm workspaces |
| Dev | Linux, VS Code, pnpm, Docker (Postgres), Git, GitHub; Prettier, ESLint, Husky, Conventional Commits |

**M1 implementation rulings (see `PROJECT_CONTEXT.md` ADR log):** pnpm monorepo, no Turbo; `moduleResolution: bundler` + `tsx` (dev) + `tsup` (build); `@tasknest/shared` consumed as source; **Express 5**; zod env validation at boot; no `cors`; commitlint conventional. Defined in `PROJECT_CONTEXT.md` (D1–D7).

---

## 14. Security considerations

- Argon2 password hashing; 15-min access JWT; rotated + revoked refresh.
- Tokens in SecureStore only (never MMKV, never logs).
- RBAC middleware + service-level ownership/scope guards.
- Upload: magic-byte validation, size caps, allowlist MIME, never trust extension; no user files served from our origin.
- Zod validation on every endpoint at the boundary (before controllers).
- Rate limiting on `/auth/*` + global; helmet for headers; CORS effectively empty (no browser origin).
- Env-secrets only, validated at boot with zod; fail fast in dev if missing.
- HTTP TLS in production (reverse proxy/env).
- Logger via pino; no PII beyond identifiers needed; optionally signed.

---

## 15. Scalability considerations

- Honest scope: single dept ≈ under ~2,000 students. No special architecture needed.
- Optimize the hot path instead: async publish (background fan-out), FCM topics, good indexes.
- Scheduler and push fan-out can be extracted into separate worker processes behind a DB lock later, keeping REST API constant.
- Prisma Migrate for schema versioning from commit.
- Multi-department later = add department + its programs/semesters/sessions; `department_id` already tabled. No redesign.
- Keep monolith; only split if queue/consumer grows past the dept scale.

---

## 16. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Push not testable in Expo Go | Dev client (EAS) from Phase 1; test FCM early |
| NativeWind + Paper theme conflict | ADR + single MD3 theme (dark-first default) |
| Status track without submission | Trim V1 to `NOT_STARTED/IN_PROGRESS/COMPLETED`; re-add with V2 |
| Session rollover scope bugs | Enrollments + `session_id` on tasks now |
| Teacher adoption (<30s create) | Prefill all subject defaults; async upload; optimistic UI |
| Notification fatigue (dept-wide) | Design feed to filter subs+scope later with subject-level mute |
| Admin onboarding friction | Bulk CSV import for students in Phase 1 |
| Division data quality | Null division = "all"; explicit |
| Cloudinary lock | Upload behind a `files` service module; swap to S3/MinIO with presigned URLs if needed |
| DOCX/PPTX macro risk | Accept at V1 scale (trusted teachers); signed URL for richer size in V2 |

---

## 18. Next actions

1. Ratify the decision changes in §1.
2. (This doc is a **living architecture**; update it as decisions change.)
3. Then — and only then — Phase 1: monorepo scaffold, Docker Postgres, Prisma schema (this design), auth (login / refresh / change-password), admin user management.