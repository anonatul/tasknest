import {
  Priority,
  StudentTaskStatus,
  TASK_SORT_VALUES,
  TaskStatus,
  TaskType,
  type CalendarItem,
  type CalendarQuery,
  type CalendarResult,
  type DashboardSummary,
  type TaskAttachmentSummary,
  type TaskListParams,
  type TaskListResult,
  type TaskPayload,
  type TaskStatusResult,
} from '@tasknest/shared';
import { z } from 'zod';

import { httpClient, parseEnvelopeData } from '@/services/http';

export const taskStatusSchema = z.enum([TaskStatus.OPEN, TaskStatus.CLOSED]);

export const studentTaskStatusSchema = z.enum([
  StudentTaskStatus.NOT_STARTED,
  StudentTaskStatus.IN_PROGRESS,
  StudentTaskStatus.COMPLETED,
]);

export const taskTypeSchema = z.enum([
  TaskType.ASSIGNMENT,
  TaskType.TUTORIAL,
  TaskType.PRESENTATION,
  TaskType.PRACTICAL,
  TaskType.LAB_WORK,
  TaskType.FORMATIVE_ASSESSMENT,
  TaskType.TERM_WORK,
  TaskType.PROJECT,
  TaskType.VIVA,
  TaskType.OTHER,
]);

export const prioritySchema = z.enum([
  Priority.LOW,
  Priority.MEDIUM,
  Priority.HIGH,
  Priority.CRITICAL,
]);

export const taskSortSchema = z.enum([...TASK_SORT_VALUES] as [string, ...string[]]);

export const latestAnnouncementSchema: z.ZodType<DashboardSummary['latestAnnouncement']> = z.object(
  {
    id: z.string(),
    title: z.string(),
    body: z.string().nullable(),
    createdAt: z.string(),
  },
);

export const dashboardSummarySchema: z.ZodType<DashboardSummary> = z.object({
  pending: z.number(),
  dueToday: z.number(),
  overdue: z.number(),
  upcoming: z.number(),
  unread: z.number(),
  latestAnnouncement: latestAnnouncementSchema.nullable(),
});

export const calendarItemSchema: z.ZodType<CalendarItem> = z.object({
  taskId: z.string(),
  title: z.string(),
  dueAt: z.string(),
  status: taskStatusSchema.optional(),
  type: taskTypeSchema.optional(),
  priority: prioritySchema.optional(),
  subject: z
    .object({
      id: z.string(),
      name: z.string(),
      code: z.string(),
    })
    .nullable()
    .optional(),
});

export const calendarResultSchema: z.ZodType<CalendarResult> = z.object({
  month: z.string(),
  items: z.array(calendarItemSchema),
});

const taskIdSchema = z.string();
const taskTitleSchema = z.string();
const taskDescriptionSchema = z.string();
const dueAtSchema = z.string();

const taskSubjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string(),
});

const taskTeacherSchema = z.object({
  id: z.string(),
  fullName: z.string(),
});

const taskDivisionSchema = z.object({
  id: z.string(),
  label: z.string(),
});

export const taskAttachmentSummarySchema: z.ZodType<TaskAttachmentSummary> = z.object({
  id: z.string(),
  url: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number(),
  createdAt: z.string(),
});

export const taskStateRecordSchema = z.object({
  status: studentTaskStatusSchema,
  updatedAt: z.string(),
});

const taskProgressSummarySchema = z.object({
  totalSubmissions: z.number(),
});

const taskListItemSchema: z.ZodType<TaskListResult['items'][number]> = z.object({
  id: taskIdSchema,
  subjectId: z.string(),
  subject: taskSubjectSchema,
  title: taskTitleSchema,
  description: taskDescriptionSchema,
  type: taskTypeSchema,
  priority: prioritySchema,
  dueAt: dueAtSchema,
  divisionId: z.string().nullable(),
  status: taskStatusSchema,
  teacher: taskTeacherSchema,
  attachmentCount: z.number(),
  myStatus: studentTaskStatusSchema.nullable().optional(),
  progress: taskProgressSummarySchema.optional(),
});

const taskListMetaSchema = z.object({
  page: z.number(),
  limit: z.number(),
  total: z.number(),
});

export const taskListResultSchema: z.ZodType<TaskListResult> = z.object({
  items: z.array(taskListItemSchema),
  meta: taskListMetaSchema,
});

export const taskPayloadSchema: z.ZodType<TaskPayload> = z.object({
  id: taskIdSchema,
  subjectId: z.string(),
  subject: taskSubjectSchema,
  title: taskTitleSchema,
  description: taskDescriptionSchema,
  type: taskTypeSchema,
  priority: prioritySchema,
  dueAt: dueAtSchema,
  divisionId: z.string().nullable(),
  status: taskStatusSchema,
  teacher: taskTeacherSchema,
  attachmentCount: z.number(),
  myStatus: studentTaskStatusSchema.nullable().optional(),
  sessionId: z.string(),
  division: taskDivisionSchema.nullable(),
  attachments: z.array(taskAttachmentSummarySchema),
  taskState: taskStateRecordSchema.nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const taskStatusResultSchema: z.ZodType<TaskStatusResult> = z.object({
  status: studentTaskStatusSchema,
  updatedAt: z.string(),
});

const attachmentListResultSchema = z.object({
  attachments: z.array(taskAttachmentSummarySchema),
});

const TASK_PAGE_SIZE = 20;

export async function fetchDashboard(): Promise<DashboardSummary> {
  const response = await httpClient.get('/dashboard');
  return parseEnvelopeData(response.data, dashboardSummarySchema);
}

export async function fetchCalendar(query: CalendarQuery): Promise<CalendarResult> {
  const response = await httpClient.get('/calendar', { params: query });
  return parseEnvelopeData(response.data, calendarResultSchema);
}

export async function fetchTasks(params: TaskListParams): Promise<TaskListResult> {
  const response = await httpClient.get('/tasks', { params });
  return parseEnvelopeData(response.data, taskListResultSchema);
}

export const studentTaskPageSize = TASK_PAGE_SIZE;

export async function fetchTask(id: string): Promise<TaskPayload> {
  const response = await httpClient.get(`/tasks/${encodeURIComponent(id)}`);
  return parseEnvelopeData(response.data, taskPayloadSchema);
}

export async function fetchTaskAttachments(id: string): Promise<TaskAttachmentSummary[]> {
  const response = await httpClient.get(`/tasks/${encodeURIComponent(id)}/attachments`);
  const parsed = parseEnvelopeData(response.data, attachmentListResultSchema);
  return parsed.attachments;
}

export async function updateTaskStatus(
  id: string,
  status: StudentTaskStatus,
): Promise<TaskStatusResult> {
  const response = await httpClient.post(`/tasks/${encodeURIComponent(id)}/status`, { status });
  return parseEnvelopeData(response.data, taskStatusResultSchema);
}
