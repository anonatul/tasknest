// M9 — dashboard & calendar aggregation contracts (docs/API.md §5).
// Exports are additive only.

import type { Priority, TaskStatus, TaskType } from './enums';

// Announcement digest surfaced on the dashboard (title/createdAt). Distinct
// from the full `AnnouncementSummary` (M13/announcements.ts) to keep the
// shared barrel unambiguous.
export interface LatestAnnouncementSummary {
  id: string;
  title: string;
  body: string | null;
  createdAt: string;
}

// GET /dashboard — the "what do I work on now?" widget payload for the calling
// student. All task counts are computed over the student's in-scope OPEN tasks
// (M5 scope: session + subject program/semester + division reach),
// classified by dueAt relative to the server's local "today":
//   - overdue:  dueAt < startOfToday
//   - dueToday: startOfToday <= dueAt < startOfTomorrow
//   - upcoming: startOfTomorrow <= dueAt < startOfToday + 7 days
//   - pending:  dueAt >= startOfToday (not yet overdue) — the union of the work
//               still ahead incl. anything past the 7-day upcoming window.
export interface DashboardSummary {
  pending: number;
  dueToday: number;
  overdue: number;
  upcoming: number;
  unread: number;
  latestAnnouncement: LatestAnnouncementSummary | null;
}

// GET /calendar — a single in-scope OPEN task that falls within the requested
// month (dueAt in [firstOfMonth, firstOfNextMonth)).
export interface CalendarItem {
  taskId: string;
  title: string;
  dueAt: string;
  status?: TaskStatus;
  type?: TaskType;
  priority?: Priority;
  subject?: { id: string; name: string; code: string } | null;
}

export interface CalendarResult {
  // ISO "YYYY-MM" for the requested month.
  month: string;
  items: CalendarItem[];
}

// GET /calendar query params (both required; invalid → 400 VALIDATION_FAILED).
export interface CalendarQuery {
  year: number;
  month: number;
}
