import { Priority, TaskStatus, TaskType } from '@tasknest/shared';
import { z } from 'zod';

const taskTypeValues = Object.values(TaskType) as [TaskType, ...TaskType[]];
const priorityValues = Object.values(Priority) as [Priority, ...Priority[]];
const taskStatusValues = Object.values(TaskStatus) as [TaskStatus, ...TaskStatus[]];
const studentStatusValues = ['IN_PROGRESS', 'COMPLETED'] as const;

const isoDateTime = z.string().datetime({ offset: true });
const term = z.string().trim().min(1).max(200);

const sortValues = [
  'dueAt_asc',
  'dueAt_desc',
  'priority_asc',
  'priority_desc',
  'createdAt_asc',
  'createdAt_desc',
] as const;

export const createTaskSchema = z.object({
  subjectId: z.string().min(1),
  title: z.string().min(3).max(100),
  description: z.string().min(1).max(10_000),
  type: z.enum(taskTypeValues),
  priority: z.enum(priorityValues).default(Priority.MEDIUM),
  dueAt: isoDateTime,
  divisionId: z.string().min(1).nullable().default(null),
});

export const updateTaskSchema = z
  .object({
    title: z.string().min(3).max(100).optional(),
    description: z.string().min(1).max(10_000).optional(),
    priority: z.enum(priorityValues).optional(),
    dueAt: isoDateTime.optional(),
    divisionId: z.string().min(1).nullable().optional(),
    status: z.enum(taskStatusValues).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one updatable field is required',
  });

export const updateTaskStatusSchema = z.object({
  status: z.enum(studentStatusValues),
});

export const taskListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(taskStatusValues).optional(),
  type: z.enum(taskTypeValues).optional(),
  priority: z.enum(priorityValues).optional(),
  subjectId: z.string().min(1).optional(),
  from: isoDateTime.optional(),
  to: isoDateTime.optional(),
  search: term.optional(),
  q: term.optional(),
  sort: z.enum(sortValues).optional(),
  sessionId: z.string().min(1).optional(),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type UpdateTaskStatusInput = z.infer<typeof updateTaskStatusSchema>;
export type TaskListQuery = z.infer<typeof taskListQuerySchema>;
