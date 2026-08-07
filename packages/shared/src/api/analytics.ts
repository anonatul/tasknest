// M14 — Admin analytics contracts (docs/ROADMAP.md M14).
// Operations-visibility aggregate queries for ADMIN roles. All counts are
// computed by Prisma `count`/`groupBy` in the analytics service (never by
// loading rows into JS) so responses stay well under budget. Exports are
// additive only.

import type { StudentTaskStatus, TaskType } from './enums';

// Task lifecycle distribution across task rows (OPEN vs CLOSED), not states.
export interface AnalyticsTaskStatusBreakdown {
  open: number;
  closed: number;
}

// GET /analytics/summary — entity totals plus the task lifecycle split.
export interface AnalyticsTotals {
  students: number;
  teachers: number;
  subjects: number;
  tasks: number;
  announcements: number;
  tasksByStatus: AnalyticsTaskStatusBreakdown;
}

// GET /analytics/tasks/by-type — one item per task type (zero-filled so every
// legal TaskType, including OTHER, is always present).
export interface TaskTypeBreakdownItem {
  type: TaskType;
  count: number;
}

// GET /analytics/tasks/by-subject — per-subject task volume plus the student
// completion drill-down over its task_state rows.
export interface SubjectBreakdownItem {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  tasks: number;
  completed: number;
  inProgress: number;
  notStarted: number;
}

// GET /analytics/completion — student progress distribution across real
// task_state rows (not derived NOT_STARTED placeholders).
export interface CompletionBreakdownItem {
  status: StudentTaskStatus;
  count: number;
}

// GET /analytics — one-shot combined ops review for the admin dashboard.
export interface AnalyticsSummary {
  totals: AnalyticsTotals;
  byType: TaskTypeBreakdownItem[];
  bySubject: SubjectBreakdownItem[];
  completion: CompletionBreakdownItem[];
}
