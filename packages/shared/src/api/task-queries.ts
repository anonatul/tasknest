// M8 — student task surface: list, filters, search.
// Additive contract additions for GET /tasks (docs/API.md §5).
// These types are the mobile-facing contract; the API module keeps its own
// zod schemas for parsing/validation.

import type { Priority, TaskStatus, TaskType } from './enums';
import type { TaskListResult } from './tasks';

// Whitelisted sort axes + directions (anything else is rejected by the API).
export type TaskSortField = 'dueAt' | 'priority' | 'createdAt';
export type TaskSortDirection = 'asc' | 'desc';
export type TaskSort = `${TaskSortField}_${TaskSortDirection}`;

export const TASK_SORT_VALUES: readonly TaskSort[] = [
  'dueAt_asc',
  'dueAt_desc',
  'priority_asc',
  'priority_desc',
  'createdAt_asc',
  'createdAt_desc',
] as const;

// Every query key the student/teacher surface understands.
export const TASK_FILTER_KEYS = [
  'page',
  'limit',
  'status',
  'type',
  'priority',
  'subjectId',
  'from',
  'to',
  'q',
  'search',
  'sort',
  'sessionId',
] as const;
export type TaskFilterKey = (typeof TASK_FILTER_KEYS)[number];

// Query parameters for GET /tasks (filters + pagination).
export interface TaskListParams {
  page?: number;
  limit?: number;
  status?: TaskStatus;
  type?: TaskType;
  priority?: Priority;
  subjectId?: string;
  // dueAt range (inclusive): from = dueAt >= from, to = dueAt <= to.
  from?: string;
  to?: string;
  // Case-insensitive substring search on title (search aliases q).
  search?: string;
  q?: string;
  sort?: TaskSort;
  // Teacher-only narrowing (kept for M7 backward compatibility).
  sessionId?: string;
}

// The M8 student surface result is the existing paginated task list.
export type TaskListPage = TaskListResult;
