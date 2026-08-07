import { StudentTaskStatus, TaskType } from '@tasknest/shared';
import type {
  AnalyticsSummary,
  AnalyticsTotals,
  CompletionBreakdownItem,
  SubjectBreakdownItem,
  TaskTypeBreakdownItem,
} from '@tasknest/shared';

import { prisma } from '../../shared/db';

const TASK_TYPES = Object.values(TaskType) as TaskType[];
const STUDENT_STATUSES = Object.values(StudentTaskStatus) as StudentTaskStatus[];

// GET /analytics/summary — entity totals + task lifecycle split.
export async function totals(): Promise<AnalyticsTotals> {
  const [students, teachers, subjects, tasks, announcements, statusGroups] = await Promise.all([
    prisma.student.count(),
    prisma.teacher.count(),
    prisma.subject.count(),
    prisma.task.count(),
    prisma.announcement.count(),
    prisma.task.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);

  const byStatus = new Map(statusGroups.map((group) => [group.status, group._count._all]));
  return {
    students,
    teachers,
    subjects,
    tasks,
    announcements,
    tasksByStatus: {
      open: byStatus.get('OPEN') ?? 0,
      closed: byStatus.get('CLOSED') ?? 0,
    },
  };
}

// GET /analytics/tasks/by-type — zero-filled per-task-type distribution.
export async function tasksByType(): Promise<TaskTypeBreakdownItem[]> {
  const groups = await prisma.task.groupBy({ by: ['type'], _count: { _all: true } });
  const byType = new Map(groups.map((group) => [group.type, group._count._all]));
  return TASK_TYPES.map((type) => ({ type, count: byType.get(type) ?? 0 }));
}

// GET /analytics/tasks/by-subject — task volume + completion drill-down per
// subject that owns at least one task.
export async function tasksBySubject(): Promise<SubjectBreakdownItem[]> {
  const [subjects, taskGroups] = await Promise.all([
    prisma.subject.findMany({
      where: { tasks: { some: {} } },
      select: { id: true, name: true, code: true },
    }),
    prisma.task.groupBy({ by: ['subjectId'], _count: { _all: true } }),
  ]);

  const taskCount = new Map(taskGroups.map((group) => [group.subjectId, group._count._all]));

  return Promise.all(
    subjects.map(async (subject) => {
      const stateGroups = await prisma.taskState.groupBy({
        by: ['status'],
        where: { task: { subjectId: subject.id } },
        _count: { _all: true },
      });
      const byStatus = new Map(stateGroups.map((group) => [group.status, group._count._all]));
      return {
        subjectId: subject.id,
        subjectName: subject.name,
        subjectCode: subject.code,
        tasks: taskCount.get(subject.id) ?? 0,
        completed: byStatus.get('COMPLETED') ?? 0,
        inProgress: byStatus.get('IN_PROGRESS') ?? 0,
        notStarted: byStatus.get('NOT_STARTED') ?? 0,
      };
    }),
  );
}

// GET /analytics/completion — distribution across real task_state rows.
export async function completion(): Promise<CompletionBreakdownItem[]> {
  const groups = await prisma.taskState.groupBy({ by: ['status'], _count: { _all: true } });
  const byStatus = new Map(groups.map((group) => [group.status, group._count._all]));
  return STUDENT_STATUSES.map((status) => ({ status, count: byStatus.get(status) ?? 0 }));
}

// GET /analytics — one-shot combined ops review.
export async function summary(): Promise<AnalyticsSummary> {
  const [total, typeBreakdown, subjectBreakdown, completionDrilldown] = await Promise.all([
    totals(),
    tasksByType(),
    tasksBySubject(),
    completion(),
  ]);
  return {
    totals: total,
    byType: typeBreakdown,
    bySubject: subjectBreakdown,
    completion: completionDrilldown,
  };
}
