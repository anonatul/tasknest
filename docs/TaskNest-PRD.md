# Product Requirements Document (PRD)
## TaskNest — Academic Task Management Platform

| | |
|---|---|
| **Document Owner** | Product / Engineering |
| **Status** | Draft v1.0 |
| **Target Release** | MVP (Version 1) |
| **Department Scope** | Computer Applications Department (MCA & BCA) |
| **Last Updated** | August 2026 |

---

## 1. Executive Summary

TaskNest is a mobile-first academic task management platform built for the Computer Applications Department to solve a real, everyday problem: academic work (assignments, tutorials, practicals, presentations, etc.) is currently scattered across WhatsApp groups, verbal instructions, PDFs, and Google Drive links, forcing students to constantly search for deadlines and details.

TaskNest centralizes this by making **teachers the single source of truth**. When a teacher creates or updates a task, every relevant student is automatically notified and the task appears on their dashboard — eliminating the need to scroll through chat history or ask classmates what was assigned.

The MVP targets one department (MCA & BCA) but is architected so additional departments can be added later without a redesign.

---

## 2. Problem Statement

### 2.1 Current State
Professors assign work through inconsistent, fragmented channels:
- WhatsApp groups
- Classroom verbal announcements
- Shared PDFs
- Google Drive links

Work types include assignments, tutorials, presentations, formative assessments, practicals, lab work, projects, viva, and term work.

### 2.2 Resulting Pain Points
| Pain Point | Impact |
|---|---|
| Forgotten deadlines | Missed submissions, grade impact |
| Lost assignment PDFs | Students redo work or ask around |
| Unclear ownership (which professor assigned what) | Confusion, wasted time |
| No visibility into returned/graded work | Students unaware corrections are needed |
| Missed announcements | Students miss logistics changes |
| Manual cross-referencing across WhatsApp groups | High cognitive load, unreliable |
| Dependency on classmates for information | Inconsistent, error-prone |

### 2.3 Root Cause
There is no single, structured, authoritative source that both teachers and students can rely on for academic task information.

---

## 3. Vision & Goals

### 3.1 Vision
A centralized platform where **teachers are the single source of truth** for academic tasks. Any create/update action by a teacher automatically and instantly reaches the correct students via push notification and dashboard sync.

### 3.2 Product Goals — Students
- Instantly know what is pending, due today, and upcoming
- Track completed and returned work
- Access attachments without hunting through chats
- Receive proactive reminders
- Have one organized, structured place for all academic work

### 3.3 Product Goals — Teachers
- Publish tasks in under 30 seconds
- Attach documents easily
- Update deadlines with automatic re-notification
- Send announcements
- Track student progress at a glance
- Return tasks for correction

### 3.4 Success Metrics
| Metric | Target |
|---|---|
| Time for a teacher to create & publish a task | < 30 seconds |
| Notification delivery latency after publish | Near real-time (seconds) |
| Student self-reported "I always know what's due" | Primary qualitative success signal |
| Reduction in WhatsApp-based task queries | Directional goal (post-launch survey) |

---

## 4. Scope

### 4.1 In Scope (MVP — Version 1)
- Single department: **Computer Applications** (MCA + BCA programs)
- Role-based system: Department Admin, Teacher, Student
- Generic Task model covering all academic work types
- Push notifications scoped by Program → Semester → Division
- Dashboard, Calendar, Search, Filters
- File attachments (view/download)
- Announcements

### 4.2 Out of Scope (Explicitly Non-Goals for V1)
| Feature | Reason |
|---|---|
| Attendance | Separate domain; future scope |
| Internal Marks | Separate domain; future scope |
| Timetable | Not core to task-tracking problem |
| Parent Portal | Not required for MVP audience |
| Placement Cell | Unrelated to academic task workflow |
| Library Management | Unrelated |
| Hostel Management | Unrelated |
| Fee Management | Unrelated |
| AI Chatbot | Feature creep for MVP |
| Assignment Auto-Grading | Complex, not core problem |
| Video Meetings | Not core to async task tracking |
| Multi-Department Support | Architecture supports it later; not built now |
| Student Submission Upload | Explicitly deferred — see Task Model note below |

> **Note:** The student workflow diagram references "Submit Work (Future Version)" — actual file submission by students is **not** part of the V1 MVP. V1 focuses on task visibility, tracking, and status awareness, not submission handling.

---

## 5. User Roles & Permissions

### 5.1 Role Hierarchy
```
Department Admin
      │
      ├── manages ──▶ Teachers
      ├── manages ──▶ Students
      └── manages ──▶ Subjects / Programs / Semesters
                          │
                          ▼
                       Teacher
                    (assigned to Subjects)
                          │
                          ▼
                     creates Tasks
                          │
                          ▼
                       Student
                (receives relevant Tasks)
```

### 5.2 Department Admin
**Purpose:** Owns and maintains department master data.

| Permission | Description |
|---|---|
| Manage Teachers | Create/edit/deactivate teacher accounts |
| Manage Students | Create/edit/deactivate student accounts |
| Manage Subjects | CRUD subjects |
| Manage Programs | CRUD programs (MCA, BCA) |
| Manage Semesters | CRUD semesters per program |
| Assign Teachers to Subjects | Link teacher ↔ subject (TeacherSubjects) |
| Reset Passwords | Admin-initiated password reset |
| Manage Academic Sessions | Define academic year/term boundaries |
| View Department Analytics | Aggregate usage/engagement views |

### 5.3 Teacher
**Purpose:** Publishes and manages tasks for assigned subjects only.

| Permission | Description |
|---|---|
| Login | Standard authenticated access |
| View Assigned Subjects | Scoped to `TeacherSubjects` |
| Create Tasks | New task for an assigned subject |
| Edit Tasks | Modify existing tasks (title, description, due date, etc.) |
| Delete Tasks | Remove a task |
| Upload Attachments | PDF, images, DOCX, PPTX |
| Change Deadlines | Triggers "Deadline Updated" notification |
| View Student Progress | See per-student status for a task |
| Return Tasks | Mark task as returned to student(s) |
| Approve Tasks | Mark as completed/approved |
| Publish Announcements | Subject- or class-scoped announcements |

**Constraint:** A teacher may only act on subjects explicitly assigned to them via `TeacherSubjects`.

### 5.4 Student
**Purpose:** Consumes tasks relevant to their academic scope.

Every student is scoped by:
```
Computer Applications Department
        │
        ▼
     Program (MCA / BCA)
        │
        ▼
     Semester
        │
        ▼
   Division (optional)
```

| Permission | Description |
|---|---|
| View Dashboard | Personalized summary view |
| View Tasks | All tasks scoped to their Program/Semester/Division |
| View Calendar | Deadlines visualized by date |
| Search Tasks | By name, subject, teacher, type |
| Filter Tasks | By subject, semester, status, priority, teacher, due date, type |
| Track Progress | Status transitions per task |
| Receive Push Notifications | Real-time alerts |
| View Announcements | Read-only |
| View Completed Tasks | Historical record |
| View Returned Tasks | Tasks sent back for correction |

---

## 6. Academic Structure

```
Computer Applications Department
│
├── MCA
│   ├── Semester 1
│   ├── Semester 2
│   ├── Semester 3
│   └── Semester 4
│
└── BCA
    ├── Semester 1
    ├── Semester 2
    ├── Semester 3
    ├── Semester 4
    ├── Semester 5
    └── Semester 6
```

Division is an **optional** sub-scope beneath Semester, used to further narrow task/notification targeting when a semester has multiple divisions (e.g., Division A / B).

---

## 7. Core Product Philosophy

All academic work is modeled as a single generic **Task** entity rather than separate modules per work type. This keeps the schema, API, and UI simple and lets new task types be added without structural changes.

**Task Types:**
- Assignment
- Tutorial
- Presentation
- Practical
- Lab Work
- Formative Assessment
- Term Work
- Project
- Viva
- Other

---

## 8. User Workflows

### 8.1 Teacher Workflow
```
Login → Select Subject → Create Task → Choose Task Type →
Enter Title → Enter Description → Attach Files →
Set Due Date → Publish → Relevant Students Notified
```

### 8.2 Student Workflow
```
Login → Dashboard → View Pending Tasks → Open Task →
Read Instructions → Download Attachment → Track Progress →
(Future: Submit Work) → Receive Feedback
```

---

## 9. Functional Requirements

### 9.1 Dashboard
**Guiding question:** *"What should I work on right now?"*

Required widgets:
| Widget | Description |
|---|---|
| Pending Tasks | All tasks not yet completed |
| Due Today | Tasks with due date = today |
| Upcoming Deadlines | Next N days, sorted |
| Calendar Preview | Mini calendar with deadline markers |
| Recent Notifications | Latest alerts |
| Returned Tasks | Tasks sent back for correction |
| Completed Tasks | Recently completed |
| Latest Announcements | Most recent announcements |

### 9.2 Task Model
| Field | Notes |
|---|---|
| Title | Required |
| Description | Required, supports rich text or markdown |
| Subject | FK, required |
| Teacher | FK, required (creator/owner) |
| Program | Required, derived from Subject scope |
| Semester | Required |
| Division | Optional |
| Task Type | Enum (see §7) |
| Priority | Enum: Low / Medium / High / Critical |
| Due Date | Required, datetime |
| Attachment | Optional, one or more files |
| Status | See §9.3 |
| Notes | Optional free text |
| Created Date | System-generated |
| Updated Date | System-generated |

### 9.3 Task Status

**Student-facing status (per student, per task):**
- Pending
- In Progress
- Submitted
- Returned
- Completed
- Missed

**Teacher-facing status (task lifecycle):**
- Open
- Closed

> These are two independent status tracks: the teacher's Open/Closed governs whether the task is still active/editable; the student status tracks that individual student's progress against it.

### 9.4 Priority Levels
Low → Medium → High → Critical (single-select enum on Task).

### 9.5 Notifications

**Triggering events:**
- New Task Assigned
- Deadline Updated
- Submission Returned
- New Announcement
- Reminder Before Deadline

**Reminder schedule (automated):**
- 3 days before due date
- 1 day before due date
- Due today

**Targeting rule:** Notifications are only sent to students matching the task's exact `Program + Semester + Division (if set)` scope.

**Example:**
```
Task created for: MCA → Semester 3 → Division A
Result: Only MCA / Sem 3 / Div A students are notified.
```

### 9.6 Search
Students can search tasks by:
- Task Name
- Subject
- Teacher
- Task Type

### 9.7 Filters
Tasks can be filtered by:
- Subject
- Semester
- Status
- Priority
- Teacher
- Due Date
- Task Type

### 9.8 Calendar
- All task due dates automatically populate a calendar view.
- Students should be able to visually identify high-load weeks at a glance.

### 9.9 Attachments
- **Supported formats:** PDF, Images, DOCX, PPTX
- Students can preview or download files in-app.
- Storage: Cloudinary (per tech stack).
- Upload handling: Multer (backend).

### 9.10 Announcements
- Teachers can publish announcements scoped similarly to tasks (Program/Semester/Division).
- Students view announcements in a dedicated feed and on the dashboard.

---

## 10. UI/UX Requirements

**Design inspiration:** Notion, Linear, Todoist, Google Classroom

**Design principles:**
- Minimal interface, fast navigation
- Optimized for one-handed mobile usage
- Maximum of 3 primary actions per screen
- Rounded cards, generous white space
- Smooth, purposeful animations
- Material Design system
- **Dark mode first** (dark is the default/primary theme)
- Accessibility support (contrast, screen reader labels, tap target sizes)
- Consistent typography scale
- Avoid unnecessary popups/modals or visual clutter

---

## 11. Technical Architecture

### 11.1 Technology Stack

**Mobile**
- React Native + Expo SDK
- TypeScript
- Expo Router
- NativeWind
- React Native Paper
- Zustand (state)
- TanStack Query (server state/caching)
- Axios (HTTP)
- React Hook Form + Zod (forms/validation)
- Expo Secure Store (secure token storage)
- Expo Notifications (push)
- Expo Document Picker (attachments)
- MMKV (fast local storage)

**Backend**
- Node.js + Express.js
- TypeScript
- PostgreSQL
- Prisma ORM
- JWT Authentication
- REST API (`/api/v1`)
- Multer (file upload handling)
- Cloudinary (file storage/CDN)
- Firebase Cloud Messaging (push delivery)

**Development Environment**
- Linux, VS Code, pnpm, Docker (PostgreSQL only), Git, GitHub

### 11.2 Architecture Pattern
**Clean Architecture** with strict separation of concerns:
- **Controllers** — thin, handle HTTP only
- **Services** — business logic
- **Repositories** — database access
- UI components never contain business logic (mobile side)

**Backend structure:**
```
src/
  modules/
    auth/
    users/
    subjects/
    tasks/
    notifications/
    announcements/
  shared/
    middleware/
    config/
    utils/
  prisma/
```

**Mobile structure:**
```
app/
  (auth)/
  (app)/
components/
features/
  dashboard/
  tasks/
  notifications/
  profile/
hooks/
services/
store/
lib/
types/
constants/
assets/
```

### 11.3 Data Relationships
- One User → one Role
- One Teacher → many Subjects (via TeacherSubjects)
- One Subject → one Program, one Semester
- One Student → one Program, one Semester
- One Task → one Subject, one Teacher
- One Notification → one User
- One Submission → one Student, one Task

Database must be normalized; no duplicate/denormalized data.

### 11.4 Suggested Database Entities
- Users
- Roles
- Programs
- Semesters
- Subjects
- TeacherSubjects
- Students
- Tasks
- Submissions
- Notifications
- Announcements
- AcademicSessions

### 11.5 API Standards

**Base URL:** `/api/v1`

**Success response:**
```json
{
  "success": true,
  "message": "Operation successful",
  "data": {}
}
```

**Error response:**
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": []
}
```

- Use correct HTTP status codes.
- Validate all requests **before** controller execution (middleware-level validation).

---

## 12. Security Requirements

- JWT-based authentication
- Role-Based Access Control (RBAC) enforced server-side, not just UI-side
- Password hashing (e.g., bcrypt/argon2 — implementation detail for engineering)
- Secure file upload handling (type/size validation, virus-safe handling considerations)
- Input validation on every endpoint
- Rate limiting on public/auth endpoints
- Secrets managed via environment variables; never hardcoded or exposed to clients

---

## 13. Coding & Engineering Standards

- TypeScript strict mode across mobile and backend
- ESLint + Prettier enforced
- Husky pre-commit hooks
- Conventional Commits for git history

**Naming conventions:**
| Element | Convention |
|---|---|
| Variables & Functions | camelCase |
| Components & Classes | PascalCase |
| Folders | kebab-case |
| Enums | UPPER_SNAKE_CASE |

**Avoid:** magic strings, hardcoded values, duplicate logic, oversized files.

---

## 14. Development Roadmap

| Phase | Deliverables |
|---|---|
| **Phase 1** | Project setup, Authentication, Database schema, User management |
| **Phase 2** | Subject management, Semester management, Teacher management |
| **Phase 3** | Task management, Dashboard, Notifications |
| **Phase 4** | Calendar, Search, Filters |
| **Phase 5** | File uploads, Settings, Performance optimization |
| **Phase 6** | Testing, Production deployment |

---

## 15. Success Criteria

**For students**, TaskNest succeeds if they never have to ask:
- What assignments are pending?
- When is the deadline?
- Which professor assigned this?
- Did I submit this?
- Was my work returned?
- What is due this week?

**For teachers**, TaskNest succeeds if:
- A new task can be created and published in **under 30 seconds**
- All relevant students are notified **instantly** upon publish

---

## 16. Assumptions & Open Questions

| Area | Assumption / Open Question |
|---|---|
| Student submissions | V1 does not support in-app file submission by students (see §4.2). Should this be prioritized for a fast-follow release? |
| Division data | Is Division mandatory data quality (i.e., will all students always have a division on record), or should the system gracefully handle "no division" as its own broadcast group? |
| Academic Sessions | How are session/year rollovers handled — does historical task data carry over or archive? |
| Offline support | Mobile app behavior when offline — is local caching (MMKV) expected to support read-only offline viewing of already-synced tasks? |
| Notification opt-out | Can students control notification granularity (e.g., mute a subject), or is it all-or-nothing? |
| Multi-teacher subjects | Can more than one teacher be assigned to the same subject, and if so, do both have equal task permissions on it? |

---

## 17. Future Enhancements (Post-MVP)

- Student task submission with file upload
- Attendance module
- Internal marks module
- Timetable integration
- Multi-department support
- Parent portal
- AI-assisted task summarization/chatbot
- Assignment auto-grading
- Video meeting integration
- Placement cell, library, hostel, and fee modules

---

## 18. Appendix: Glossary

| Term | Definition |
|---|---|
| **Task** | Generic entity representing any academic work item (assignment, practical, viva, etc.) |
| **TeacherSubjects** | Join entity linking a Teacher to the Subjects they are authorized to manage |
| **Division** | Optional sub-group within a Semester (e.g., Division A/B) used for finer-grained targeting |
| **Academic Session** | A defined academic year/term boundary used to scope data |
| **RBAC** | Role-Based Access Control |
