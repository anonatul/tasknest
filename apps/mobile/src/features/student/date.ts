import type { Priority, StudentTaskStatus, TaskStatus, TaskType } from '@tasknest/shared';

export type StudentTaskStatusLabel = Record<StudentTaskStatus, string>;
export type TaskTypeLabel = Record<TaskType, string>;
export type PriorityLabel = Record<Priority, string>;
export type TaskStatusLabel = Record<TaskStatus, string>;

export const STUDENT_STATUS_LABEL: StudentTaskStatusLabel = {
  NOT_STARTED: 'Not started',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
};

export const TASK_TYPE_LABEL: TaskTypeLabel = {
  ASSIGNMENT: 'Assignment',
  TUTORIAL: 'Tutorial',
  PRESENTATION: 'Presentation',
  PRACTICAL: 'Practical',
  LAB_WORK: 'Lab work',
  FORMATIVE_ASSESSMENT: 'Formative assessment',
  TERM_WORK: 'Term work',
  PROJECT: 'Project',
  VIVA: 'Viva',
  OTHER: 'Other',
};

export const PRIORITY_LABEL: PriorityLabel = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
};

export const TASK_STATUS_LABEL: TaskStatusLabel = {
  OPEN: 'Open',
  CLOSED: 'Closed',
};

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function formatDateTime(iso: string): string {
  const time = formatTime(iso);
  return time ? `${formatDate(iso)} · ${time}` : formatDate(iso);
}

export function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function relativeDueLabel(iso: string): string | null {
  const due = new Date(iso);
  if (Number.isNaN(due.getTime())) return null;
  const today = startOfToday();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  if (due < today) return 'Overdue';
  if (due < tomorrow) return 'Due today';
  const in7 = new Date(today);
  in7.setDate(today.getDate() + 7);
  if (due < in7) return 'Due soon';
  return null;
}

// Calendar grid helpers -------------------------------------------------------

export interface CalendarCell {
  date: Date;
  inMonth: boolean;
  key: string;
}

export const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function buildCalendarGrid(year: number, month: number): CalendarCell[] {
  const first = new Date(year, month, 1);
  const firstWeekday = first.getDay();

  const cells: CalendarCell[] = [];
  let cell = new Date(year, month, 1 - firstWeekday);
  for (let i = 0; i < 42; i += 1) {
    cells.push({
      date: new Date(cell),
      inMonth: cell.getMonth() === month,
      key: `${cell.getFullYear()}-${cell.getMonth()}-${cell.getDate()}`,
    });
    cell = new Date(cell.getFullYear(), cell.getMonth(), cell.getDate() + 1);
  }
  return cells;
}

export function monthKeyOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthTitle(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

export function fileExtension(name: string): string {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i + 1).toUpperCase() : 'FILE';
}

export function fileNameFromUrl(url: string): string {
  try {
    const path = new URL(url).pathname;
    const segment = path.split('/').filter(Boolean).pop();
    if (segment) return decodeURIComponent(segment);
  } catch {
    // fall through to raw url
  }
  const cleaned = url.split('?')[0]?.split('/').filter(Boolean).pop() ?? url;
  return cleaned;
}
