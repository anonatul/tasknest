# TaskNest — Database Design (PostgreSQL + Prisma)

Companion to `docs/ARCHITECTURE.md`. Authoritative V1 schema. Postgres 16, Prisma ORM, fully normalized.

---

## 1. Design decisions (revisited for the DB layer)

| # | Decision | Rationale |
|---|---|---|
| D1 | **No `roles` table. `users.role` is a Postgres enum.** | Exactly 3 fixed roles with zero attributes. A join table adds a query cost and lock-in with zero offset. If roles ever need permissions fields, migrate `Role` → `user_roles` table. (Amends `ARCHITECTURE.md §entity list`.) |
| D2 | `skills ` → correct: `academic_sessions.is_current` via **partial unique index** (raw SQL in migration). | Postgres can enforce "only one current session" with `CREATE UNIQUE INDEX ... WHERE is_current = true`. Prisma can't model partial indexes + unique at schema level. |
| D3 | Soft-delete over hard-delete for `User`, `Subject`, `Task`. | Referential integrity uses `Restrict` on history-bearing FKs; app should deactivate/close instead of destroying. DB is the backstop. |
| D4 | `notifications.entity_id` is a **polymorphic loose FK** (no relation). | A Notification may point at a Task or an Announcement. Avoid relation, rely on app-level `entity_type` + `entity_id`, index it. |
| D5 | `Task.division_id NULL` = "all divisions of the subject". | Matches D8 of the architecture. `Division` updates cascade via `SetNull` so deleting a division gracefully broadens scope. |
| D6 | `TaskState` rows are created **only when a student acts** (IN_PROGRESS / COMPLETED). | Pending = derived: scope match minus completed state. Avoids materializing ~2k rows per publish. Teacher progress screen coalesces defaults. |
| D7 | All `timestamp(tz)` stored in UTC (`@db.Timestamptz`); client renders local. | Normalized, DST-proof, sort-safe. |
| D8 | Audit logging via `audit_logs`. | Immutable append-only; covers admin actions + record it. |

---

## 2. Enums

```prisma
enum Role {
  STUDENT
  TEACHER
  ADMIN
}

enum UserStatus {
  ACTIVE
  DEACTIVATED
}

enum TaskType {
  ASSIGNMENT
  TUTORIAL
  PRESENTATION
  PRACTICAL
  LAB_WORK
  FORMATIVE_ASSESSMENT
  TERM_WORK
  PROJECT
  VIVA
  OTHER
}

enum Priority {
  LOW
  MEDIUM
  HIGH
  CRITICAL
}

// Teacher-owned task lifecycle (Open ↔ Closed).
enum TaskStatus {
  OPEN
  CLOSED
}

// Student-facing progress track (V1: no submission, see ARCHITECTURE D1).
enum StudentTaskStatus {
  NOT_STARTED
  IN_PROGRESS
  COMPLETED
}

enum NotificationType {
  TASK_ASSIGNED
  DEADLINE_UPDATED
  ANNOUNCEMENT
  REMINDER
}

enum Platform {
  ANDROID
  IOS
}
```

### Notes
- **Two independent status tracks** (PRD §9.3): `TaskStatus` (teacher/lifecycle) and `StudentTaskStatus` (per-student progress). Kept as separate enums — do not conflate.
- V1 intentionally has **no** `SUBMITTED / RETURNED / APPROVED` (no in-app submission). Adds in V2 together with the `submissions` table.

---

## 3. Prisma schema design

```prisma
// prisma/schema.prisma — TaskNest V1
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ─────────────────────────── ENUMS ───────────────────────────

enum Role           { STUDENT TEACHER ADMIN }
enum UserStatus     { ACTIVE DEACTIVATED }
enum TaskType       { ASSIGNMENT TUTORIAL PRESENTATION PRACTICAL LAB_WORK FORMATIVE_ASSESSMENT TERM_WORK PROJECT VIVA OTHER }
enum Priority       { LOW MEDIUM HIGH CRITICAL }
enum TaskStatus     { OPEN CLOSED }
enum StudentTaskStatus { NOT_STARTED IN_PROGRESS COMPLETED }
enum NotificationType  { TASK_ASSIGNED DEADLINE_UPDATED ANNOUNCEMENT REMINDER }
enum Platform       { ANDROID IOS }

// ─────────────────────────── ACADEMIC STRUCTURE ───────────────────────────

model Department {
  id        String    @id @default(cuid())
  name      String
  code      String    @unique
  programs  Program[]
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt

  @@map("departments")
}

model Program {
  id           String     @id @default(cuid())
  departmentId String
  department   Department @relation(fields: [departmentId], references: [id], onDelete: Restrict, onUpdate: Cascade)
  name         String                         // "MCA", "BCA"
  code         String    @unique              // "MCA", "BCA"
  semesters    Semester[]
  enrollments  Enrollment[]
  subjects     Subject[]
  createdAt    DateTime   @default(now())

  @@index([departmentId])
  @@map("programs")
}

model Semester {
  id        String     @id @default(cuid())
  programId String
  program   Program    @relation(fields: [programId], references: [id], onDelete: Cascade, onUpdate: Cascade)
  number    Int
  divisions Division[]
  enrollments Enrollment[]
  subjects  Subject[]
  createdAt DateTime   @default(now())

  @@unique([programId, number])
  @@map("semesters")
}

model Division {
  id          String    @id @default(cuid())
  semesterId  String
  semester    Semester  @relation(fields: [semesterId], references: [id], onDelete: Cascade, onUpdate: Cascade)
  label       String    // "A", "B"
  enrollments Enrollment[]
  tasks       Task[]
  announcements Announcement[]
  createdAt   DateTime  @default(now())

  @@unique([semesterId, label])
  @@map("divisions")
}

model AcademicSession {
  id         String   @id @default(cuid())
  name       String                     // "2026-27"
  startDate  DateTime @db.Timestamptz(6)
  endDate    DateTime @db.Timestamptz(6)
  isCurrent  Boolean  @default(false)
  // Partial unique index: only one row may have is_current = true (see D2)
  enrollments     Enrollment[]
  teacherSubjects TeacherSubject[]
  tasks           Task[]
  announcements   Announcement[]
  createdAt       DateTime @default(now())

  @@index([startDate])
  @@index([isCurrent])
  @@map("academic_sessions")
}

// ─────────────────────────── IDENTITY ───────────────────────────

model User {
  id                String     @id @default(cuid())
  email             String     @unique
  passwordHash      String
  fullName          String
  role              Role
  status            UserStatus @default(ACTIVE)
  passwordChangedAt DateTime?
  lastLoginAt       DateTime?
  student           Student?
  teacher           Teacher?
  deviceTokens      DeviceToken[]
  refreshTokens     RefreshToken[]
  notifications     Notification[]
  auditLogs         AuditLog[]
  createdAt         DateTime   @default(now())
  updatedAt         DateTime   @updatedAt

  @@index([role, status])
  @@map("users")
}

model Student {
  userId            String     @id
  user              User       @relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Cascade)
  registrationNumber String    @unique
  enrollments       Enrollment[]
  taskStates        TaskState[]
  createdAt         DateTime   @default(now())

  @@map("students")
}

model Teacher {
  userId         String    @id
  user           User      @relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Cascade)
  staffCode      String?   @unique
  teacherSubjects TeacherSubject[]
  tasks          Task[]
  announcements  Announcement[]
  createdAt      DateTime  @default(now())

  @@map("teachers")
}

model Enrollment {
  id         String          @id @default(cuid())
  studentId  String
  programId  String
  semesterId String
  sessionId  String
  divisionId String?
  isActive   Boolean         @default(true)
  student    Student         @relation(fields: [studentId],      references: [userId], onDelete: Cascade, onUpdate: Cascade)
  program    Program         @relation(fields: [programId],      references: [id],     onDelete: Restrict, onUpdate: Cascade)
  semester   Semester        @relation(fields: [semesterId],     references: [id],     onDelete: Restrict, onUpdate: Cascade)
  division   Division?       @relation(fields: [divisionId],     references: [id],     onDelete: Restrict, onUpdate: Cascade)
  session    AcademicSession @relation(fields: [sessionId],      references: [id],     onDelete: Restrict, onUpdate: Cascade)
  createdAt  DateTime        @default(now())

  @@unique([studentId, sessionId])
  @@index([programId, semesterId, divisionId, sessionId])
  @@index([semesterId, isActive])
  @@map("enrollments")
}

// ─────────────────────────── ACADEMIC COURSE STRUCTURE ───────────────────────────

model Subject {
  id             String   @id @default(cuid())
  name           String
  code           String
  programId      String
  semesterId     String
  program        Program  @relation(fields: [programId],  references: [id], onDelete: Restrict, onUpdate: Cascade)
  semester       Semester @relation(fields: [semesterId], references: [id], onDelete: Restrict, onUpdate: Cascade)
  teacherSubjects TeacherSubject[]
  tasks          Task[]
  announcements  Announcement[]
  createdAt      DateTime @default(now())

  @@unique([programId, semesterId, code])
  @@index([programId, semesterId])
  @@map("subjects")
}

model TeacherSubject {
  id        String          @id @default(cuid())
  teacherId String
  subjectId String
  sessionId String
  teacher   Teacher         @relation(fields: [teacherId], references: [userId], onDelete: Cascade, onUpdate: Cascade)
  subject   Subject         @relation(fields: [subjectId], references: [id],     onDelete: Cascade, onUpdate: Cascade)
  session   AcademicSession @relation(fields: [sessionId], references: [id],     onDelete: Restrict, onUpdate: Cascade)
  createdAt DateTime        @default(now())

  @@unique([teacherId, subjectId, sessionId])
  @@index([subjectId, sessionId])
  @@index([teacherId, sessionId])
  @@map("teacher_subjects")
}

// ─────────────────────────── TASKS ───────────────────────────

model Task {
  id          String                 @id @default(cuid())
  subjectId   String
  teacherId   String                 // creator / owner
  sessionId   String
  title       String
  description String                 // markdown
  type        TaskType
  priority    Priority               @default(MEDIUM)
  dueAt       DateTime               @db.Timestamptz(6)
  divisionId  String?                // NULL => all divisions of the subject
  status      TaskStatus             @default(OPEN)
  subject     Subject                @relation(fields: [subjectId], references: [id],     onDelete: Restrict, onUpdate: Cascade)
  teacher     Teacher                @relation(fields: [teacherId], references: [userId], onDelete: Restrict, onUpdate: Cascade)
  session     AcademicSession        @relation(fields: [sessionId], references: [id],     onDelete: Restrict, onUpdate: Cascade)
  division    Division?              @relation(fields: [divisionId], references: [id],    onDelete: SetNull,   onUpdate: Restrict)
  attachments TaskAttachment[]
  states      TaskState[]
  createdAt   DateTime               @default(now())
  updatedAt   DateTime               @updatedAt

  @@index([subjectId, sessionId])
  @@index([sessionId, status])
  @@index([dueAt])
  @@index([teacherId, sessionId])
  @@index([type])
  @@map("tasks")
}

model TaskAttachment {
  id                 String @id @default(cuid())
  taskId             String
  cloudinaryPublicId String
  url                String
  mimeType           String
  sizeBytes          Int
  task               Task   @relation(fields: [taskId], references: [id], onDelete: Cascade, onUpdate: Cascade)
  createdAt          DateTime @default(now())

  @@index([taskId])
  @@map("task_attachments")
}

model TaskState {
  id        String            @id @default(cuid())
  taskId    String
  studentId String
  status    StudentTaskStatus @default(NOT_STARTED)
  task      Task              @relation(fields: [taskId],    references: [id],    onDelete: Cascade, onUpdate: Cascade)
  student   Student           @relation(fields: [studentId], references: [userId], onDelete: Cascade, onUpdate: Cascade)
  updatedAt DateTime          @updatedAt

  @@unique([taskId, studentId])
  @@index([studentId, status])
  @@map("task_states")
}

// ─────────────────────────── ANNOUNCEMENTS ───────────────────────────

model Announcement {
  id            String          @id @default(cuid())
  teacherId     String
  subjectId     String?
  sessionId     String
  divisionId    String?
  title         String
  body          String
  teacher       Teacher         @relation(fields: [teacherId], references: [userId], onDelete: Restrict, onUpdate: Cascade)
  subject       Subject?        @relation(fields: [subjectId],  references: [id],     onDelete: SetNull,   onUpdate: Restrict)
  session       AcademicSession @relation(fields: [sessionId],  references: [id],     onDelete: Restrict, onUpdate: Cascade)
  division      Division?       @relation(fields: [divisionId], references: [id],     onDelete: SetNull,   onUpdate: Restrict)
  createdAt     DateTime        @default(now())

  @@index([sessionId, createdAt])
  @@index([teacherId, createdAt])
  @@map("announcements")
}

// ─────────────────────────── NOTIFICATIONS / DEVICES ───────────────────────────

model Notification {
  id        String           @id @default(cuid())
  userId    String
  type      NotificationType
  title     String
  body      String?
  entityType String?          // "Task" | "Announcement"
  entityId  String?           // loose FK (D4) — not a relation
  isRead    Boolean          @default(false)
  user      User             @relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Cascade)
  createdAt DateTime         @default(now())

  @@index([userId, isRead, createdAt])
  @@index([userId, createdAt])
  @@index([entityType, entityId])
  @@map("notifications")
}

model DeviceToken {
  id         String   @id @default(cuid())
  userId     String
  fcmToken   String   @unique
  platform   Platform
  lastSeenAt DateTime @default(now())
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Cascade)

  @@index([userId])
  @@map("device_tokens")
}

model RefreshToken {
  id         String   @id @default(cuid())
  userId     String
  tokenHash  String   @unique
  expiresAt  DateTime @db.Timestamptz(6)
  revokedAt  DateTime?
  deviceInfo String?
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Cascade)
  createdAt  DateTime @default(now())

  @@index([userId])
  @@index([expiresAt])
  @@map("refresh_tokens")
}

// ─────────────────────────── AUDIT ───────────────────────────

model AuditLog {
  id         String   @id @default(cuid())
  actorId    String?  // loose FK; preserved on user-delete (SetNull semantics enforced at app layer)
  module     String   // "users", "tasks", "subjects"...
  action     String   // "CREATE", "UPDATE", "DELETE", "LOGIN"
  entityType String
  entityId   String?
  metadata   Json?
  ipAddress  String?
  createdAt  DateTime @default(now())

  @@index([entityType, entityId])
  @@index([module, createdAt])
  @@map("audit_logs")
}
```

### Supporting migration SQL (non-Prisma-backed)

```sql
-- Postgres enums won't care; add the "only one current session" guard.
-- Column is camelCase because the authoritative Prisma schema does not
-- apply per-field @map (tables only). Keep in sync with the migration.
CREATE UNIQUE INDEX uq_academic_sessions_one_current
  ON academic_sessions ("isCurrent")
  WHERE "isCurrent" = true;

-- Optional: text search over task titles (enabled by pg_trgm)
CREATE INDEX trgm_tasks_title ON tasks USING gin (title gin_trgm_ops);
```

---

## 4. ER Diagram

```
departments ───1:N──▶ programs ───1:N──▶ semesters ───1:N──▶ divisions
    ▲                    │  │                                   │ │
    │                    │  │                                   │ │
    │   programs 1:N subjects (program_id, semester_id)         │ │
    │                    ▲                                     │ │
    │                    │                                     │ │
users ───1:1──▶ teachers ──1:N── teacher_subjects ──N:1──── subjects
   ▲                    │              │
   │                    │  tasks (teacher_id, subject_id, session_id)
   │                    ├─N──▶ announcements
   │                    │
   │  students ──1:N──▶ enrollments ──N:1── academic_sessions
   │      │                 │                    ▲
   │      │                 │                    │
   │      │                 └──N:1── semesters/divisions/programs
   │      task_states(N:1) ◀──N:1── tasks ───1:N── task_attachments
   │
   ├─1:N── device_tokens
   ├─1:N── refresh_tokens
   └─1:N── notifications (loose entity FK)
```

**Relation semantics (important):**
- `Teacher ≡ User` (1:1 table-per-role extension; PK = `users.id`).
- `Student` scope is resolved via **active `Enrollment`** per session, never from a column on the user.
- Task reachability for a student =
  ```
  task.subject ∈ (subjects of the student's active enrollment)
    AND task.session_id = enrollment.session_id
    AND (task.division_id IS NULL OR task.division_id = enrollment.division_id)
  ```
- Division lives on **Semester**, not on the subject; subjects are taught to the full class (Program-Semester). When division-level targeting is needed it's the explicit `Task.division` / `Announcement.division`.

---

## 5. Index recommendations

Hot reads in order of importance:
1. `users(email)` — unique; login lookup.
2. `tasks (session_id, status)` — student dashboard "pending in scope".
3. `tasks (due_at)` — calendar + reminders + due-today.
4. `task_states (student_id, status)` — dashboard "my progress".
5. `notifications (user_id, is_read, created_at)` — feed + unread badge.
6. `enrollments (program_id, semester_id, division_id, session_id)` — fan-out recipient resolution.
7. `teacher_subjects (subject_id, session_id)` + `(teacher_id, session_id)` — teacher scope check.
8. `tasks (teacher_id, session_id)` — teacher "my tasks".
9. `teachers_subjects` PK composite already serves (teacher ↔ subject).
10. `audit_logs (entity_type, entity_id)` — traceability.
11. `academic_sessions` partial unique → single current.
12. Composite `tasks (subject_id, session_id)` for subject-page query.

**Not indexed: `TaskState.taskId,`** — derivative at class-sized volume; two needed query uses the (task,student) unique. etc.

**Cardinality-typical:** `TaskState` peaks at `students_per_class × tasks` (~100 × 400); trivial.

---

## 6. Cascade rules (with Prisma `onDelete`)

| Parent → Child | Rule | Why |
|---|---|---|
| `Program → Semester` | `Cascade` | Semesters live/die with the program. |
| `Semester → Division` | `Cascade` | Parents teach children: no orphans. |
| `Semester → Subject` | `Restrict` | Do not silently delete course history; archive via app. |
| `Program → Subject` | `Restrict` | Same. |
| `Subject → TeacherSubject` | `Cascade` | Join row dies with the subject. |
| `Subject → Task` | `Restrict` | Prevent accidental data loss of assigned work. |
| `Subject → Announcement` | `SetNull` | Keep announcement, drop subject scoping. |
| `Teacher → TeacherSubject` | `Cascade` | De-provisioning removes assignments (but `Teacher → Task` below blocks hard delete when tasks exist). |
| `Teacher → Task` | `Restrict` | A teacher with created tasks cannot be hard-deleted; deactivate instead. |
| `Task → TaskAttachment` | `Cascade` | Remove files with the task (app must also purge Cloudinary). |
| `Task → TaskState` | `Cascade` | Status rows die with the task. |
| `Task → Division(optional)` | `SetNull` | Deleting a division "all divisions" safely. |
| `Student → Enrollment` | `Cascade` | Remove the student → remove their class memberships. |
| `Enrollment → Program/Semester/Division/Session` | `Restrict` | Preserve historical rows; block destructive master-data deletes. |
| `User → Student/Teacher` | `Cascade` | Profile extension dies with the user (blocked in practice by `Teacher→Task` restrict). |
| `User → Notification/DeviceToken/RefreshToken` | `Cascade` | Ephemeral, private — clean up. |
| `AuditLog.actor_id` | SetNull-like at app | Keep the audit trail after a user is gone. |

**Deletion policy at the API layer:** expose only **deactivate** (`users.status = DEACTIVATED`), **close** (`tasks.status = CLOSED`), and **archive session**. The `Restrict` FKs are the database's last line of defense against an accidental cascade.

---

## 7. Enum definitions (summary)

- `Role`: STUDENT | TEACHER | ADMIN
- `UserStatus`: ACTIVE | DEACTIVATED
- `TaskType`: ASSIGNMENT | TUTORIAL | PRESENTATION | PRACTICAL | LAB_WORK | FORMATIVE_ASSESSMENT | TERM_WORK | PROJECT | VIVA | OTHER
- `Priority`: LOW | MEDIUM | HIGH | CRITICAL
- `TaskStatus` (teacher lifecycle): OPEN | CLOSED
- `StudentTaskStatus` (student track): NOT_STARTED | IN_PROGRESS | COMPLETED
- `NotificationType`: TASK_ASSIGNED | DEADLINE_UPDATED | ANNOUNCEMENT | REMINDER
- `Platform`: ANDROID | IOS

---

## 8. Post-approval checklist

- [ ] Scaffold `prisma/` + initial migration
- [ ] `CREATE UNIQUE INDEX` for single current session (D2)
- [ ] App-level guard in every delete/delete path
- [ ] Snapshot `pg_trgm` before enabling on `tasks.title`
- [ ] Confirm FCM topic key derivation matches scope tuple `(program, semester, division)`