# TaskNest — REST API Design (v1)

Companion to `docs/DATABASE.md` / `docs/ARCHITECTURE.md`. Contract for the Mobile client and Teacher/Admin clients.

- Base URL: `/api/v1`
- Encoding: JSON (`application/json`); file uploads via `multipart/form-data`
- Auth: `Authorization: Bearer <accessToken>` (JWT, ~15 min TTL) + rotating refresh via `POST /auth/refresh`
- All timestamps ISO-8601 in UTC.
- Pagination: `?page=1&limit=20` (default 20, max 100) → `meta` in response.
- Idempotency: destructive/creation endpoints accept an optional `Idempotency-Key` header; duplicate key within 5 min returns the original result.

---

## 1. Conventions

### 1.1 Envelope (PRD §11.5)

Success:
```json
{ "success": true, "message": "ok", "data": { } }
```

Paginated success:
```json
{ "success": true, "message": "ok", "data": { "items": [], "page": 1, "limit": 20, "total": 137 } }
```

Error:
```json
{ "success": false, "message": "Validation failed", "errors": [
  { "field": "email", "code": "REQUIRED",       "message": "email is required" },
  { "field": "type",   "code": "INVALID_ENUM",   "message": "type must be one of: ASSIGNMENT, TUTORIAL, ..." }
]}
```

### 1.2 HTTP status codes used

| Code | Meaning |
|---|---|
| `200` | OK (read / update) |
| `201` | Created |
| `204` | No Content (delete, empty body) |
| `400` | Validation error (body malformed / rule violated) |
| `401` | Unauthenticated (missing/expired/invalid token) |
| `403` | Forbidden (insufficient role / not owner / not in scope) |
| `404` | Not found |
| `409` | Conflict (duplicate email/code/enrollment, deactivated account state) |
| `413` | Payload too large (file upload) |
| `415` | Unsupported media type |
| `429` | Rate limited |
| `500` | Internal error |

### 1.3 Error codes (canonical `code` values)

`REQUIRED`, `INVALID_EMAIL`, `INVALID_FORMAT`, `INVALID_ENUM`, `OUT_OF_RANGE`, `MIN_LENGTH`, `MAX_LENGTH`,
`INVALID_DATE`, `NOT_IN_FUTURE`, `CONFLICT`, `NOT_FOUND`, `FORBIDDEN`, `TOKEN_EXPIRED`, `TOKEN_INVALID`,
`INVALID_CREDENTIALS`, `ACCOUNT_DEACTIVATED`, `PASSWORD_CHANGE_REQUIRED`, `INVALID_REFRESH_TOKEN`,
`TOO_LARGE`, `UNSUPPORTED_MEDIA`, `DUPLICATE_ENTRY`, `INVALID_SCOPE`.

---

## 2. Roles & authorization model

| Role | Can |
|---|---|
| `ADMIN` | Authentication + All `/admin/*`, analytics, master data, deactivate/reset accounts |
| `TEACHER` | Auth, its own profile, tasks/announcements **only on subjects assigned to them (current session)**, progress of students in those subjects |
| `STUDENT` | Auth, own profile, tasks/announcements/notifications **only within own enrollment scope**, self status updates, own devices |

**Enforcement layers (server side only):**
1. `auth` middleware — validates JWT, loads user+role+status; rejects `DEACTIVATED` (403) and users with `passwordChangedAt IS NULL` (must `change-password` first, sees 403 `PASSWORD_CHANGE_REQUIRED`).
2. `requireRole('ADMIN'|...)` — coarse role gate.
3. Service-level **ownership/scope guards** — final word, returns 403 `FORBIDDEN` / `INVALID_SCOPE`.

---

## 3. Endpoint index

| Method | Path | Auth | Role |
|---|---|---|---|
| POST | `/auth/login` | — | public |
| POST | `/auth/refresh` | — | public (refresh token) |
| POST | `/auth/logout` | 🟢 | any |
| POST | `/auth/change-password` | 🟢 | any |
| GET | `/me` | 🟢 | any |
| PATCH | `/me` | 🟢 | any |
| GET | `/dashboard` | 🟢 | student |
| GET | `/tasks` | 🟢 | student/teacher |
| POST | `/tasks` | 🟢 | teacher |
| GET | `/tasks/:id` | 🟢 | student/teacher (scoped) |
| PATCH | `/tasks/:id` | 🟢 | teacher (owner) |
| DELETE | `/tasks/:id` | 🟢 | teacher (owner) |
| POST | `/tasks/:id/close` | 🟢 | teacher (owner) |
| POST | `/tasks/:id/status` | 🟢 | student (in scope) |
| GET | `/tasks/:id/progress` | 🟢 | teacher (owner) |
| POST | `/tasks/:id/attachments` | 🟢 | teacher (owner) |
| DELETE | `/tasks/:id/attachments/:attachmentId` | 🟢 | teacher (owner) |
| GET | `/calendar?year&month` | 🟢 | student |
| GET | `/announcements` | 🟢 | student/teacher |
| POST | `/announcements` | 🟢 | teacher |
| GET | `/announcements/:id` | 🟢 | student/teacher (scoped) |
| GET | `/notifications` | 🟢 | any |
| PATCH | `/notifications/:id/read` | 🟢 | any (owner) |
| POST | `/notifications/read-all` | 🟢 | any |
| POST | `/devices` | 🟢 | any |
| DELETE | `/devices/:tokenId` | 🟢 | any (owner) |
| GET | `/admin/analytics` | 🟢 | admin |
| GET | `/admin/users` | 🟢 | admin |
| POST | `/admin/users/students` | 🟢 | admin |
| POST | `/admin/users/teachers` | 🟢 | admin |
| POST | `/admin/students/import` | 🟢 | admin |
| PATCH | `/admin/users/:id/status` | 🟢 | admin |
| POST | `/admin/users/:id/reset-password` | 🟢 | admin |
| GET | `/admin/programs` | 🟢 | admin |
| POST | `/admin/programs` | 🟢 | admin |
| PATCH | `/admin/programs/:id` | 🟢 | admin |
| GET | `/admin/programs/:id/semesters` | 🟢 | admin |
| POST | `/admin/semesters` | 🟢 | admin |
| PATCH | `/admin/semesters/:id` | 🟢 | admin |
| GET | `/admin/semesters/:id/divisions` | 🟢 | admin |
| POST | `/admin/divisions` | 🟢 | admin |
| DELETE | `/admin/divisions/:id` | 🟢 | admin |
| GET | `/admin/sessions` | 🟢 | admin |
| POST | `/admin/sessions` | 🟢 | admin |
| PATCH | `/admin/sessions/:id` | 🟢 | admin |
| POST | `/admin/sessions/:id/activate` | 🟢 | admin |
| GET | `/admin/subjects` | 🟢 | admin |
| POST | `/admin/subjects` | 🟢 | admin |
| PATCH | `/admin/subjects/:id` | 🟢 | admin |
| DELETE | `/admin/subjects/:id` | 🟢 | admin |
| GET | `/admin/subjects/:id/teachers` | 🟢 | admin |
| POST | `/admin/teacher-subjects` | 🟢 | admin |
| DELETE | `/admin/teacher-subjects/:id` | 🟢 | admin |
| GET | `/admin/enrollments` | 🟢 | admin |
| POST | `/admin/enrollments` | 🟢 | admin |
| PATCH | `/admin/enrollments/:id` | 🟢 | admin |

---

## 4. Auth & session

### POST `/auth/login`
Public. Rate limited (`5/min/IP` + `10/min/email`).

```json
{ "email": "a@b.edu", "password": "sensitive#1" }
```
Validation: `email` required, valid email, ≤ 254; `password` required, ≤ 72.

Responses:
- `200`:
```json
{ "success": true, "data": {
  "accessToken": "eyJ...", "refreshToken": "eyJ...", "expiresIn": 900,
  "user": { "id": "…", "email": "a@b.edu", "fullName": "…", "role": "STUDENT", "status": "ACTIVE" }
}}
```
- `403 PASSWORD_CHANGE_REQUIRED` when first-login reset pending.
- `403 ACCOUNT_DEACTIVATED` when status is `DEACTIVATED`.
- `401 INVALID_CREDENTIALS` for bad email/password.
- `429 TOO_MANY_REQUESTS`.

### POST `/auth/refresh`
Body: `{ "refreshToken": "…" }`. Validates hash in `refresh_tokens`, not expired, not revoked; **rotates** (revokes old, issues new pair).
- `200` → `{ accessToken, refreshToken, expiresIn }`
- `401 INVALID_REFRESH_TOKEN` (on use of a revoked/rotated/orphan key → revoke the whole session chain).

### POST `/auth/logout`
Body: `{ "refreshToken": "…" }`. Revokes token. `204`.

### POST `/auth/change-password`
Body:
```json
{ "currentPassword": "old", "newPassword": "NewPass#123" }
```
Validation: `newPassword` min 8, must include letter + number (or symbols); cannot equal current.
Updates `passwordHash`, sets `passwordChangedAt=now`, revokes **all** prior refresh tokens.
- `200` → `{ success: true }` (client re-auths); `400` weak password; `401` wrong current password.

### GET `/me`
`200`:
```json
{ "success": true, "data": {
  "id": "…", "email": "…", "fullName": "…", "role": "STUDENT", "status": "ACTIVE",
  "profile": { "registrationNumber": "22MCA31" },            // student
  "activeEnrollment": { "programId": "…", "program": "MCA", "semesterId": "…",
                        "semester": 3, "divisionId": null, "division": null,
                        "sessionId": "…", "session": "2026-27" }
}}
```

### PATCH `/me`
Body: `{ "fullName": "…" }` (only editable field in V1). `200` returns updated user. `400` for empty/short.

---

## 5. Dashboard & tasks

### GET `/dashboard` — **STUDENT**
`200`:
```json
{ "success": true, "data": {
  "pendingCount": 12, "dueToday": [ {taskSummary} ], "overdue": [ {taskSummary} ],
  "upcoming": [ {taskSummary} ],                     // next 7 days, sorted
  "inProgress": [ {taskSummary} ],
  "recentlyCompleted": [ {taskSummary} ],
  "unreadNotifications": 3,
  "latestAnnouncements": [ {announcementSummary} ],
  "calendarPreview": { "2026-08-07": ["taskId","taskId"] }
}}
```

### GET `/tasks` — student & teacher (role-scoped result)

Query params:
`status` (`OPEN`|`CLOSED`), `myst` (`NOT_STARTED`|`IN_PROGRESS`|`COMPLETED`), `type` (enum), `priority` (enum),
`subjectId`, `from`, `to` (dueAt range, ISO date/time), `search` (ILike on title), `sort` (`dueAt|priority|createdAt`, `<field>_asc|_desc`), `page`, `limit`.

- **STUDENT:** returns only tasks in scope (see reachability query) where status `OPEN`.
- **TEACHER:** returns only authored tasks (optionally filtered by `sessionId`); includes `progress.totalSubmissions`.

`200` → paginated `{ items: [Task], meta }` where:
```json
{ "id": "…", "subjectId": "…", "subject": { "id":"…", "name":"…", "code":"…" },
  "title": "…", "description": "…", "type": "ASSIGNMENT", "priority": "HIGH",
  "dueAt": "2026-08-10T18:00:00.000Z", "divisionId": null, "status": "OPEN",
  "teacher": { "id": "…", "fullName": "…" },
  "attachmentCount": 2, "myStatus": "IN_PROGRESS" }
```
- `400 INVALID_ENUM` / `400 INVALID_FORMAT` on bad filter values.

### POST `/tasks` — **TEACHER**
Body:
```json
{ "subjectId": "…", "title": "DBMS Assignment 3", "description": "…",
  "type": "ASSIGNMENT", "priority": "HIGH",
  "dueAt": "2026-08-10T18:00:00Z", "divisionId": null }
```
Validation (all fields):
- `subjectId` required, must exist **and** teacher must have a `TeacherSubject` for it in the **current** session → else `403 INVALID_SCOPE`.
- `title` required, 3–100 chars.
- `description` required, ≤ 10_000 chars.
- `type` ∈ enum; `priority` ∈ enum (default `MEDIUM`).
- `dueAt` required, ISO-8601, must be in the future (`400 NOT_IN_FUTURE`).
- `divisionId` optional; if set, must belong to the subject's semester → `400 INVALID_SCOPE`.

`201` → full task object + `attachments: []`. **Side effect:** async fan-out → `notifications` (`TASK_ASSIGNED`) + FCM push to scope.

### GET `/tasks/:id`
- Student: `403 FORBIDDEN` if task not in own scope.
- Teacher: `403 FORBIDDEN` if not owner.
`200` → full task + `attachments` + `division` + personal `taskState` (student) or `progress.*` aggregate (owner).

### PATCH `/tasks/:id` — owner only
Body (PATCH semantics, all optional; at least one field required):
```json
{ "title": "…", "description": "…", "priority": "HIGH", "dueAt": "…", "divisionId": null, "status": "CLOSED" }
```
- `dueAt` must be in future; changing it the trigger → `DEADLINE_UPDATED` notifications (existing recipients + new scope).
- `divisionId` changes → fan-out re-scoped → `TASK_ASSIGNED` for newcomers, `FORBIDDEN` for outside visible leave.
- `200` → updated task; `403` non-owner; `404` missing; `400` same validation as POST.

### DELETE `/tasks/:id` — owner only, audit-logged
Destructive: removes task, cascades `task_attachments` + `task_states` (staging Cloudinary deletion in the SAME service call, then actual Cloudinary purge), deletes pending `notifications` for that `entityId`.
- `204`; `403` non-owner.

### POST `/tasks/:id/close` — owner only
Body: `{}` → toggles `status=CLOSED` (task no longer student-visible in active lists). `200` → `{ status: "CLOSED" }`.

### POST `/tasks/:id/status` — **STUDENT** in scope
Body: `{ "status": "IN_PROGRESS" | "COMPLETED" }`
- Creates/upserts `TaskState` row (lazy, per D6). Cannot downgrade `COMPLETED`→ again without a `400 CHANGE_NOT_ALLOWED`.
- `200` → `{ status: "IN_PROGRESS", updatedAt }`; `403` out-of-scope; `404` missing/open.

### GET `/tasks/:id/progress` — **owner teacher**
`200` → per-student progress:
```json
{ "success": true, "data": { "taskId": "…", "dueAt": "…", "submitted/inProgress/…": "…", "students": [
   {"userId": "…", "fullName": "…", "registrationNumber": "…", "division": "A",
    "taskState": { "status": "IN_PROGRESS", "updatedAt": "…" } },
   { "…", "taskState": null }
]}}
```
`null` = not started (derived — see D6). `403` if not owner.

### POST `/tasks/:id/attachments` — **TEACHER owner**, `multipart/form-data`
Fields: `files[]` (array). Constraints: ≤ 5 files/task, ≤ 20 MB each; allowed MIME: `application/pdf`, `image/png`, `image/jpeg`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document` (.docx), `application/vnd.openxmlformats-officedocument.presentationml.presentation` (.pptx); **magic-byte verification** (per database design, using e.g. `file-type`).
- `201` → `{ attachments: [{ id, url, mimeType, sizeBytes }] }`
- `400 UNSUPPORTED_MEDIA`, `413 TOO_LARGE`, `400 MAX_ATTACHMENTS`, `403` non-owner.

### DELETE `/tasks/:id/attachments/:attachmentId` — owner
- `204`; removes Cloudinary `public_id` + row.

### GET `/calendar?year=2026&month=8` — **STUDENT**
`200` → `{ "days": [ { "date": "2026-08-10", "tasks": [{ "id","title","dueAt","subject","priority" }] } ] }`
Covers in-scope `OPEN` tasks. `400` on invalid year/month.

---

## 6. Announcements

### GET `/announcements` — scoped by active enrollment (student) / authored (teacher)
`200` paginated → `{ items: [AnnouncementSummary] }`.

### POST `/announcements` — **TEACHER**
Body:
```json
{ "subjectId": "…", "title": "…", "body": "…", "divisionId": null }
```
Validation: `subjectId` required + assigned in current session (`403 INVALID_SCOPE`); `title` 1–100; `body` 1–3 000; `divisionId` nullable (null ⇒ all).
- `201` → full announcement; `side effect` fan-out (`ANNOUNCEMENT`).

### GET `/announcements/:id` — scoped
Student: only if `(subject NULL or in own scope AND sessionId active AND division match)`. Teacher: own or none. `200`/`403`/`404`.

---

## 7. Notifications

### GET `/notifications?unreadOnly=true&page&limit`
- Any authenticated user; `200` `{ items: [NotificationSummary] }`
```json
{ "id": "…", "type": "TASK_ASSIGNED", "title": "…", "body": "…",
  "entityType": "Task", "entityId": "…", "isRead": false, "createdAt": "…" }
```

### PATCH `/notifications/:id/read`
- Owner only. `200` → `{ isRead: true }`; `403` other user's row.

### POST `/notifications/read-all`
- Marks everything for user. `204`.

---

## 8. Devices (push)

### POST `/devices`
Body: `{ "fcmToken": "…", "platform": "ANDROID" }`  (token ≤ 512 chars, platform enum).
- `201`; upsert on token collision (same token → repoint user).

### DELETE `/devices/:tokenId` — **owner**
- `204` (logout, app uninstall). New re-login replaces owner.

---

## 9. Admin — users & students

### GET `/admin/users?role&status&search&page`
`200` `{ items: [User], total }` — id/email/fullName/role/status/lastLoginAt/createdAt.

### POST `/admin/users/students`
Body:
```json
{ "email": "s@b.edu", "fullName": "…", "registrationNumber": "MCA-2026-013",
  "enrollment": { "programId": "…", "semesterId": "…", "divisionId": null,
                  "sessionId": "…" },
  "temporaryPassword": "Temp#12345" }
```
Validation: email valid+unique (`409 DUPLICATE_ENTRY`), registrationNumber unique (`409`), program/semester/division/session exist + division belongs to semester (`400 INVALID_SCOPE`), division null allowed.
- `201` → `{ user }`. Sets `passwordChangedAt=null` → forces first-login change.

### POST `/admin/users/teachers`
Body: `{ "email", "fullName", "staffCode"?, "temporaryPassword": "…", "subjectIds": ["…"] }`
- `201`; creates teacher + `TeacherSubject` rows for current session.

### POST `/admin/students/import` — `multipart/form-data` CSV
Columns: `email, fullName, registrationNumber, programCode, semesterNumber, divisionLabel, sessionName`
- `201` → `{ "created": 120, "failed": 2, "failures": [{ "row": 7, "reason": "duplicate email" }] }`; transactional per-row.

### PATCH `/admin/users/:id/status`
Body: `{ "status": "ACTIVE" | "DEACTIVATED" }` → `200` updated. Guards: cannot deactivate self; cannot deactivate the last ADMIN.

### POST `/admin/users/:id/reset-password`
Body: `{ "temporaryPassword": "Temp#12345" }` → `200` sets `passwordChangedAt=null` + revokes all tokens.

---

## 10. Admin — academic master data

All under ADMIN. Validation mirrors entity constraints. `409` on unique conflicts (`Program.code`/name, `Semester number` per program, `Division label` per semester, `Subject (program, semester, code)`).

### Programs
- `GET /admin/programs` → list (with semester counts).
- `POST /admin/programs` `{ "name": "MCA", "code": "MCA", "departmentId": "…" }` → `201`.
- `PATCH /admin/programs/:id` — name/code.

### Semesters & Divisions
- `GET /admin/programs/:id/semesters`
- `POST /admin/semesters` `{ "programId": "…", "number": 3 }` → `201`.
- `PATCH /admin/semesters/:id` `{ number }`
- `GET /admin/semesters/:id/divisions`
- `POST /admin/divisions` `{ "semesterId": "…", "label": "A" }` → `201`.
- `DELETE /admin/divisions/:id` → `204` (must be unused; else `409`).

### Sessions
- `GET /admin/sessions`
- `POST /admin/sessions` `{ name:"2027-28", startDate, endDate }` → validate range; overlapping/reactivation guarded by the single-current partial index.
- `PATCH /admin/sessions/:id` — name/dates; cannot change dates of `isCurrent` if tasks exist (`409`).
- `POST /admin/sessions/:id/activate` → `200`; marks one current (partial unique index guarantees single active).

### Subjects
- `GET /admin/subjects?programId&semesterId`
- `POST /admin/subjects` `{ name, code, programId, semesterId }` → `201`.
- `PATCH /admin/subjects/:id` name/code.
- `DELETE /admin/subjects/:id` → `204` if no tasks/announcements (`409` otherwise).

### Teacher↔Subject assignment
- `GET /admin/subjects/:id/teachers`
- `POST /admin/teacher-subjects` `{ teacherId, subjectId, sessionId }` → `201` (unique composite → `409`).
- `DELETE /admin/teacher-subjects/:id` → `204` (decline if teacher has OPEN tasks on subject-session → `409`).

### Enrollments
- `GET /admin/enrollments?programId&semesterId&sessionId&divisionId&page` → student rows joined w/ enrollment.
- `POST /admin/enrollments` `{ userId, programId, semesterId, sessionId, divisionId?, isActive }` → `201`, unique `(student,session)` → `409`.
- `PATCH /admin/enrollments/:id` `{ divisionId, programId, semesterId, isActive }` → `200` (historical rows preserved, `isActive=false` for rollover flow).

---

## 11. Admin — analytics

### GET `/admin/analytics?sessionId`
`200`:
```json
{ "session": { "id": "…", "name": "2026-27" },
  "totals": { "students": 640, "teachers": 24, "subjects": 32, "tasks": 187, "announcements": 41 },
  "activeTaskByType": { "ASSIGNMENT": 92, "…": 10 },
  "tasksBySubject": [ { "subject": "DBMS", "open": 8, "closed": 5 } ],
  "completion": { "completed": 1280, "inProgress": 2310, "notStarted": 890 },
  "dueDate": { "overdue": 12, "next7days": 47 } }
```
`ADMIN` only.

---

## 12. Global specs & edge cases

- **Date filters/params:** accept `YYYY-MM-DD` or full ISO. Invalid → `400 INVALID_FORMAT`.
- **Search:** `ILIKE '%term%'` on `title` (+ optional trgm index `tasks.title`).
- **Sort whitelist:** `dueAt`, `priority`, `createdAt`, `title` — anything else → `400`.
- **Envelope note:** single GET of a resource returns `data` = the object; list/count endpoints return `data.items`.
- **JWTs are opaque to the client:** never serialize user info besides `expiresIn`.
- **Notification side effects** (Task create/deadline-change/return) are fire-and-forget; API responses never wait on FCM.
- **Pagination:** `page` ≥ 1, `limit` 1–100, else `400`.

---

## 13. Error examples

`400` validation:
```json
{ "success": false, "message": "Validation failed",
  "errors": [ { "field": "dueAt", "code": "NOT_IN_FUTURE", "message": "dueAt must be in the future" } ] }
```

`401` expired:
```json
{ "success": false, "message": "Unauthorized", "errors": [ { "field": "token", "code": "TOKEN_EXPIRED", "message": "Access token expired" } ] }
```

`403` scope:
```json
{ "success": false, "message": "Forbidden", "errors": [ { "field": "subjectId", "code": "INVALID_SCOPE", "message": "Teacher is not assigned to this subject in the current session" } ] }
```

`409` conflict:
```json
{ "success": false, "message": "Conflict", "errors": [ { "field": "email", "code": "DUPLICATE_ENTRY", "message": "A user with this email already exists" } ] }
```

`429`:
```json
{ "success": false, "message": "Too many requests", "errors": [ { "field": "rate_limit", "code": "TOO_MANY_REQUESTS", "message": "Retry after 30s" } ] }
```

---

## 14. Validation summary (minimal surface)

| Input | Rule |
|---|---|
| email | max 254, RFC-ish regex, lowercase-normalized |
| password | 8–64, at least 1 letter + 1 of {digit, symbol} |
| title | 1–100 chars |
| description | ≤ 10 000 |
| announcementBody | 1–3 000 |
| dueAt | valid ISO, timezone-aware, future on create |
| divisionId | null or belonging to subject's semester |
| fcmToken | ≤ 512 |
| size | ≤ 20 MB, ≤ 5 files |

Per-route validation is applied in explicit **Zod schemas inside controllers**, before any handler logic.