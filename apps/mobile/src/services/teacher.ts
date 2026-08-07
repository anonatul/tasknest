import {
  Priority,
  StudentTaskStatus,
  TaskStatus,
  TaskType,
  type MeSubjectSummary,
  type TaskAttachmentSummary,
  type TaskCloseResult,
  type TaskListParams,
  type TaskListResult,
  type TaskPayload,
  type TaskProgressMatrix,
  type TaskProgressStudentRow,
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

export const meSubjectSummarySchema: z.ZodType<MeSubjectSummary> = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string(),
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

export const taskProgressAggregateSchema = z.object({
  totalSubmissions: z.number(),
  totalStudents: z.number(),
  notStarted: z.number(),
  inProgress: z.number(),
  completed: z.number(),
});

const taskListItemSchema: z.ZodType<TaskListResult['items'][number]> = z.object({
  id: z.string(),
  subjectId: z.string(),
  subject: taskSubjectSchema,
  title: z.string(),
  description: z.string(),
  type: taskTypeSchema,
  priority: prioritySchema,
  dueAt: z.string(),
  divisionId: z.string().nullable(),
  status: taskStatusSchema,
  teacher: taskTeacherSchema,
  attachmentCount: z.number(),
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
  id: z.string(),
  subjectId: z.string(),
  subject: taskSubjectSchema,
  title: z.string(),
  description: z.string(),
  type: taskTypeSchema,
  priority: prioritySchema,
  dueAt: z.string(),
  divisionId: z.string().nullable(),
  status: taskStatusSchema,
  teacher: taskTeacherSchema,
  attachmentCount: z.number(),
  sessionId: z.string(),
  division: taskDivisionSchema.nullable(),
  attachments: z.array(taskAttachmentSummarySchema),
  progress: taskProgressAggregateSchema.optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const taskCloseResultSchema: z.ZodType<TaskCloseResult> = z.object({
  status: taskStatusSchema,
});

const taskProgressStudentRowSchema: z.ZodType<TaskProgressStudentRow> = z.object({
  userId: z.string(),
  fullName: z.string(),
  registrationNumber: z.string(),
  division: z.string().nullable(),
  taskState: taskStateRecordSchema.nullable(),
});

export const taskProgressMatrixSchema: z.ZodType<TaskProgressMatrix> = z.object({
  taskId: z.string(),
  title: z.string(),
  dueAt: z.string(),
  totalStudents: z.number(),
  totalSubmissions: z.number(),
  notStarted: z.number(),
  inProgress: z.number(),
  completed: z.number(),
  students: z.array(taskProgressStudentRowSchema),
});

const attachmentListResultSchema = z.object({
  attachments: z.array(taskAttachmentSummarySchema),
});

const TEACHER_PAGE_SIZE = 20;

export interface CreateTaskBody {
  subjectId: string;
  title: string;
  description: string;
  type: TaskType;
  priority: Priority;
  dueAt: string;
  divisionId: string | null;
}

export async function fetchMeSubjects(): Promise<MeSubjectSummary[]> {
  const response = await httpClient.get('/me/subjects');
  return parseEnvelopeData(response.data, z.array(meSubjectSummarySchema));
}

export async function fetchTeacherTasks(params: TaskListParams): Promise<TaskListResult> {
  const response = await httpClient.get('/tasks', { params });
  return parseEnvelopeData(response.data, taskListResultSchema);
}

export async function fetchTeacherTask(id: string): Promise<TaskPayload> {
  const response = await httpClient.get(`/tasks/${encodeURIComponent(id)}`);
  return parseEnvelopeData(response.data, taskPayloadSchema);
}

export async function createTeacherTask(body: CreateTaskBody): Promise<TaskPayload> {
  const response = await httpClient.post('/tasks', body);
  return parseEnvelopeData(response.data, taskPayloadSchema);
}

export async function closeTeacherTask(id: string): Promise<TaskCloseResult> {
  const response = await httpClient.post(`/tasks/${encodeURIComponent(id)}/close`);
  return parseEnvelopeData(response.data, taskCloseResultSchema);
}

export async function deleteTeacherTask(id: string): Promise<void> {
  await httpClient.delete(`/tasks/${encodeURIComponent(id)}`);
}

export async function fetchTaskProgress(id: string): Promise<TaskProgressMatrix> {
  const response = await httpClient.get(`/tasks/${encodeURIComponent(id)}/progress`);
  return parseEnvelopeData(response.data, taskProgressMatrixSchema);
}

export interface UploadableFile {
  uri: string;
  name: string;
  type: string;
}

export async function uploadTaskAttachment(
  id: string,
  file: UploadableFile,
): Promise<TaskAttachmentSummary> {
  const form = new FormData();
  form.append('file', file as unknown as Blob);
  const response = await httpClient.post(`/tasks/${encodeURIComponent(id)}/attachments`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60_000,
  });
  const parsed = parseEnvelopeData(response.data, attachmentListResultSchema);
  const uploaded = parsed.attachments[0];
  if (!uploaded) {
    throw new Error('The server did not return an uploaded attachment.');
  }
  return uploaded;
}

export const teacherTaskPageSize = TEACHER_PAGE_SIZE;
