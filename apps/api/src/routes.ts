import { Router } from 'express';

import { authenticate, requireRole } from './shared/middleware/authenticate';
import { authRouter } from './modules/auth/auth.routes';
import { healthRouter } from './modules/health/health.routes';
import { meRouter } from './modules/me/me.routes';
import { usersRouter } from './modules/users/users.routes';
import { tasksRouter } from './modules/tasks/tasks.routes';
import { sessionsRouter } from './modules/academic/sessions.routes';
import { divisionsRouter } from './modules/divisions/divisions.routes';
import { enrollmentsRouter } from './modules/enrollments/enrollments.routes';
import { programsRouter } from './modules/programs/programs.routes';
import { semestersRouter } from './modules/semesters/semesters.routes';
import { subjectsRouter } from './modules/subjects/subjects.routes';
import { teacherSubjectsRouter } from './modules/teacher-subjects/teacher-subjects.routes';
import { studentsImportRouter } from './modules/students/students.import.routes';
import { notificationsRouter } from './modules/notifications/notifications.routes';
import { devicesRouter } from './modules/devices/devices.routes';
import { dashboardRouter, calendarRouter } from './modules/dashboard/dashboard.routes';
import { announcementsRouter } from './modules/announcements/announcements.routes';
import { attachmentsRouter } from './modules/attachments/attachments.routes';
import { analyticsRouter } from './modules/analytics/analytics.routes';

export const v1Router = Router();

// Public: liveness + auth session endpoints.
v1Router.use(healthRouter);
v1Router.use('/auth', authRouter);

// Everything else requires a valid JWT.
v1Router.use(meRouter);

// Admin-only surface.
v1Router.use('/admin', authenticate(), requireRole('ADMIN'), usersRouter);

// ── M5: Admin — academic master data (docs/API.md §10) ─────────────────────
// Appended block: do not reorder or edit anything above.
const adminMasterDataBase = '/admin';
v1Router.use(adminMasterDataBase, authenticate(), requireRole('ADMIN'), programsRouter);
v1Router.use(adminMasterDataBase, authenticate(), requireRole('ADMIN'), semestersRouter);
v1Router.use(adminMasterDataBase, authenticate(), requireRole('ADMIN'), divisionsRouter);
v1Router.use(adminMasterDataBase, authenticate(), requireRole('ADMIN'), sessionsRouter);
v1Router.use(adminMasterDataBase, authenticate(), requireRole('ADMIN'), subjectsRouter);
v1Router.use(adminMasterDataBase, authenticate(), requireRole('ADMIN'), teacherSubjectsRouter);
v1Router.use(adminMasterDataBase, authenticate(), requireRole('ADMIN'), enrollmentsRouter);

// M7 — task management (teacher publish + student state).
v1Router.use('/tasks', tasksRouter);

// ── M6 — bulk student CSV import (docs/API.md §6) ─────────────────────────
// Appended block: do not reorder or edit anything above.
v1Router.use('/admin', authenticate(), requireRole('ADMIN'), studentsImportRouter);

// ── M11: Notifications feed + device registration (docs/API.md §7–8) ───────
// Already-authenticated routers; each applies `authenticate()` internally.
v1Router.use('/notifications', notificationsRouter);
v1Router.use('/devices', devicesRouter);

// ── M9: Dashboard & calendar — student aggregation (docs/API.md §5) ────────
// Appended block: do not reorder or edit anything above.
v1Router.use('/dashboard', dashboardRouter);
v1Router.use('/calendar', calendarRouter);

// M13 — announcements (docs/API.md §6). Read-only feed for any authenticated
// user (scoped per-role); POST is TEACHER-only and fans out ANNOUNCEMENT rows.
v1Router.use('/announcements', announcementsRouter);

// ── M10: Attachments & file storage (docs/API.md §5) ────────────────────────
// Mounted at /tasks but only matches the `/tasks/:id/attachments[...]` sub-path
// routes (POST/GET) and DELETE; the module applies `authenticate()` internally.
v1Router.use('/tasks', attachmentsRouter);

// ── M14: Admin analytics (docs/ROADMAP.md M14) ──────────────────────────────
// Appended block: do not reorder or edit anything above. ADMIN-only aggregate
// queries; the module applies `authenticate()` + `requireRole('ADMIN')` inside.
v1Router.use('/analytics', analyticsRouter);
