// M7 — task management contracts (teacher publish + student state).
// Mirrors docs/API.md §5. Exports are additive only.

import type { Priority, StudentTaskStatus, TaskStatus, TaskType } from './enums';

export interface TaskSubjectInfo {
  id: string;
  name: string;
  code: string;
}

export interface TaskTeacherInfo {
  id: string;
  fullName: string;
}

export interface TaskDivisionInfo {
  id: string;
  label: string;
}

export interface TaskAttachmentSummary {
  id: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface TaskStateRecord {
  status: StudentTaskStatus;
  updatedAt: string;
}

export interface TaskProgressSummary {
  totalSubmissions: number;
}

export interface TaskProgressAggregate extends TaskProgressSummary {
  totalStudents: number;
  notStarted: number;
  inProgress: number;
  completed: number;
}

export interface TaskListItem {
  id: string;
  subjectId: string;
  subject: TaskSubjectInfo;
  title: string;
  description: string;
  type: TaskType;
  priority: Priority;
  dueAt: string;
  divisionId: string | null;
  status: TaskStatus;
  teacher: TaskTeacherInfo;
  attachmentCount: number;
  // Student list: personal track state (derived NOT_STARTED → null).
  myStatus?: StudentTaskStatus | null;
  // Teacher list: aggregation over real TaskState rows.
  progress?: TaskProgressSummary;
}

export interface TaskPayload extends TaskListItem {
  sessionId: string;
  division: TaskDivisionInfo | null;
  attachments: TaskAttachmentSummary[];
  // Student detail: personal TaskState row (null = derived NOT_STARTED).
  taskState?: TaskStateRecord | null;
  // Teacher detail (owner): class-wide aggregation.
  progress?: TaskProgressAggregate;
  createdAt: string;
  updatedAt: string;
}

export interface TaskProgressStudentRow {
  userId: string;
  fullName: string;
  registrationNumber: string;
  division: string | null;
  // null = derived NOT_STARTED (no TaskState row exists).
  taskState: TaskStateRecord | null;
}

export interface TaskProgressMatrix {
  taskId: string;
  title: string;
  dueAt: string;
  totalStudents: number;
  totalSubmissions: number;
  notStarted: number;
  inProgress: number;
  completed: number;
  students: TaskProgressStudentRow[];
}

export interface TaskStatusResult {
  status: StudentTaskStatus;
  updatedAt: string;
}

export interface TaskCloseResult {
  status: TaskStatus;
}

export interface TaskListMeta {
  page: number;
  limit: number;
  total: number;
}

export interface TaskListResult {
  items: TaskListItem[];
  meta: TaskListMeta;
}

// GET /tasks query params (page/limit always; status/sessionId/subjectId optional).
export interface TaskListQuery {
  page?: number;
  limit?: number;
  status?: TaskStatus;
  sessionId?: string;
  subjectId?: string;
}
