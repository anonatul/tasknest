import { Priority, TaskStatus, TaskType, TASK_SORT_VALUES, type TaskSort } from '@tasknest/shared';

export interface TaskFilters {
  q: string;
  status?: TaskStatus;
  type?: TaskType;
  priority?: Priority;
  sort: TaskSort;
}

export const DEFAULT_SORT: TaskSort = 'dueAt_asc';

export function createDefaultFilters(): TaskFilters {
  return {
    q: '',
    status: undefined,
    type: undefined,
    priority: undefined,
    sort: DEFAULT_SORT,
  };
}

export function filtersToParams(filters: TaskFilters): {
  status?: TaskStatus;
  type?: TaskType;
  priority?: Priority;
  sort: TaskSort;
  search?: string;
} {
  const params: {
    status?: TaskStatus;
    type?: TaskType;
    priority?: Priority;
    sort: TaskSort;
    search?: string;
  } = { sort: filters.sort };
  if (filters.status) params.status = filters.status;
  if (filters.type) params.type = filters.type;
  if (filters.priority) params.priority = filters.priority;
  const q = filters.q.trim();
  if (q) params.search = q;
  return params;
}

export type { TaskSort };

export const TASK_STATUS_OPTIONS: readonly TaskStatus[] = [TaskStatus.OPEN, TaskStatus.CLOSED];

export const TASK_TYPE_OPTIONS: readonly TaskType[] = [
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
];

export const PRIORITY_OPTIONS: readonly Priority[] = [
  Priority.LOW,
  Priority.MEDIUM,
  Priority.HIGH,
  Priority.CRITICAL,
];

export const SORT_OPTIONS: readonly TaskSort[] = TASK_SORT_VALUES;
