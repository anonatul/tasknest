import type { StudentTaskStatus, TaskStatus, TaskType, Priority } from '@tasknest/shared';

import { TASK_STATUS_LABEL, TASK_TYPE_LABEL, PRIORITY_LABEL } from '@/features/student/date';

export const STUDENT_STATUS_LABEL: Record<StudentTaskStatus, string> = {
  NOT_STARTED: 'Not started',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
};

export { TASK_STATUS_LABEL, TASK_TYPE_LABEL, PRIORITY_LABEL };

export type { TaskType, Priority, TaskStatus };
