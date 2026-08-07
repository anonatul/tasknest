// M8 — the filter/query layer for GET /tasks (student task surface).
// Owns the mapping from parsed query params to Prisma where/orderBy, so the
// service stays focused on role-scoping + result shaping.

import { Prisma } from '@prisma/client';

import type { TaskListQuery } from './tasks.schemas';

export type TaskOrder = Prisma.TaskOrderByWithRelationInput;

// Sorted by due date range only; from/min is inclusive (dueAt >= from).
export interface TaskDueRange {
  gte?: Date;
  lte?: Date;
}

// Translates parsed filters (already validated by taskListQuerySchema) into a
// Prisma where fragment. Merged by the service with the role-scoped base.
export function taskFilterWhere(filters: TaskListQuery): Prisma.TaskWhereInput {
  const where: Prisma.TaskWhereInput = {};

  if (filters.status !== undefined) {
    where.status = filters.status;
  }
  if (filters.type !== undefined) {
    where.type = filters.type;
  }
  if (filters.priority !== undefined) {
    where.priority = filters.priority;
  }
  if (filters.subjectId !== undefined) {
    where.subjectId = filters.subjectId;
  }

  const range: TaskDueRange = {};
  if (filters.from !== undefined) {
    range.gte = new Date(filters.from);
  }
  if (filters.to !== undefined) {
    range.lte = new Date(filters.to);
  }
  if (range.gte !== undefined || range.lte !== undefined) {
    where.dueAt = range;
  }

  // search aliases to q; both end up as a case-insensitive ILIKE on title.
  const term = filters.search ?? filters.q;
  if (term !== undefined) {
    where.title = { contains: term, mode: 'insensitive' };
  }

  return where;
}

// Sort is already whitelisted by the schema; a missing value keeps the M7
// default (most recently created first).
export function taskOrderBy(sort: TaskListQuery['sort']): TaskOrder[] {
  if (sort === undefined) {
    return [{ createdAt: 'desc' }];
  }
  const [field, direction] = sort.split('_') as [keyof TaskOrder, 'asc' | 'desc'];
  return [{ [field]: direction } as TaskOrder];
}
