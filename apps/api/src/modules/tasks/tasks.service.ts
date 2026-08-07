import { ApiErrorCode } from '@tasknest/shared';
import type { Role } from '@tasknest/shared';
import type {
  TaskCloseResult,
  TaskListItem,
  TaskListResult,
  TaskPayload,
  TaskProgressAggregate,
  TaskProgressMatrix,
  TaskStateRecord,
  TaskStatusResult,
  StudentTaskStatus,
} from '@tasknest/shared';
import { Prisma } from '@prisma/client';

import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';
import {
  notifyTaskAssigned,
  notifyTaskDeadlineChanged,
  notifierLogger,
} from '../../shared/queues/notifier';
import { attachmentsService } from '../attachments/attachments.service';
import { writeTaskAudit } from './tasks.audit';
import { taskFilterWhere, taskOrderBy } from './tasks.queries';
import type {
  CreateTaskInput,
  TaskListQuery,
  UpdateTaskInput,
  UpdateTaskStatusInput,
} from './tasks.schemas';
import { taskListQuerySchema } from './tasks.schemas';
import {
  assertDivisionInSubject,
  assertStudentInTaskScope,
  assertTaskOwner,
  assertTeacherSubjectAssignment,
  inScopeStudentsOf,
} from './tasks.scope';

export type {
  CreateTaskInput,
  UpdateTaskInput,
  UpdateTaskStatusInput,
  TaskListQuery,
} from './tasks.schemas';

const taskSelect = {
  id: true,
  subjectId: true,
  sessionId: true,
  title: true,
  description: true,
  type: true,
  priority: true,
  dueAt: true,
  divisionId: true,
  status: true,
  teacherId: true,
  createdAt: true,
  updatedAt: true,
  subject: { select: { id: true, name: true, code: true, programId: true, semesterId: true } },
  teacher: { select: { userId: true, user: { select: { fullName: true } } } },
  division: { select: { id: true, label: true } },
  _count: { select: { attachments: true } },
} satisfies Prisma.TaskSelect;

const listTaskSelect = {
  id: true,
  subjectId: true,
  title: true,
  description: true,
  type: true,
  priority: true,
  dueAt: true,
  divisionId: true,
  status: true,
  subject: { select: { id: true, name: true, code: true } },
  teacher: { select: { userId: true, user: { select: { fullName: true } } } },
  _count: { select: { attachments: true } },
} satisfies Prisma.TaskSelect;

type TaskRow = Prisma.TaskGetPayload<{ select: typeof taskSelect }>;
type TaskListRow = Prisma.TaskGetPayload<{ select: typeof listTaskSelect }>;

function notInFutureError(): HttpError {
  return new HttpError(400, ApiErrorCode.NOT_IN_FUTURE, 'dueAt must be in the future', [
    { field: 'dueAt', code: ApiErrorCode.NOT_IN_FUTURE, message: 'dueAt must be in the future' },
  ]);
}

function futureIsoOrThrow(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
    throw notInFutureError();
  }
  return date;
}

function toTaskStateRecord(state: { status: StudentTaskStatus; updatedAt: Date }): TaskStateRecord {
  return {
    status: state.status as TaskStateRecord['status'],
    updatedAt: state.updatedAt.toISOString(),
  };
}

function toTaskListItem(
  task: TaskListRow,
  extras: { myStatus?: StudentTaskStatus | null; totalSubmissions?: number } = {},
): TaskListItem {
  return {
    id: task.id,
    subjectId: task.subjectId,
    subject: { id: task.subject.id, name: task.subject.name, code: task.subject.code },
    title: task.title,
    description: task.description,
    type: task.type,
    priority: task.priority,
    dueAt: task.dueAt.toISOString(),
    divisionId: task.divisionId,
    status: task.status,
    teacher: { id: task.teacher.userId, fullName: task.teacher.user.fullName },
    attachmentCount: task._count.attachments,
    ...(extras.myStatus !== undefined ? { myStatus: extras.myStatus ?? null } : {}),
    ...(extras.totalSubmissions !== undefined
      ? { progress: { totalSubmissions: extras.totalSubmissions } }
      : {}),
  };
}

function toTaskPayload(
  task: TaskRow,
  extras: { taskState?: TaskStateRecord | null; progress?: TaskProgressAggregate } = {},
): TaskPayload {
  return {
    id: task.id,
    subjectId: task.subjectId,
    subject: { id: task.subject.id, name: task.subject.name, code: task.subject.code },
    title: task.title,
    description: task.description,
    type: task.type,
    priority: task.priority,
    dueAt: task.dueAt.toISOString(),
    divisionId: task.divisionId,
    status: task.status,
    teacher: { id: task.teacher.userId, fullName: task.teacher.user.fullName },
    attachmentCount: task._count.attachments,
    sessionId: task.sessionId,
    division: task.division === null ? null : { id: task.division.id, label: task.division.label },
    attachments: [],
    ...(extras.taskState !== undefined ? { taskState: extras.taskState } : {}),
    ...(extras.progress !== undefined ? { progress: extras.progress } : {}),
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

async function loadTask(taskId: string): Promise<TaskRow> {
  const task = await prisma.task.findUnique({ where: { id: taskId }, select: taskSelect });
  if (task === null) {
    throw HttpError.notFound('Task not found');
  }
  return task;
}

async function classProgress(task: TaskRow): Promise<TaskProgressAggregate> {
  const [students, states] = await Promise.all([
    inScopeStudentsOf(task),
    prisma.taskState.findMany({ where: { taskId: task.id }, select: { status: true } }),
  ]);
  const real = states.filter((state) => state.status !== 'NOT_STARTED');
  const completed = real.filter((state) => state.status === 'COMPLETED').length;
  const inProgress = real.length - completed;
  return {
    totalStudents: students.length,
    totalSubmissions: real.length,
    notStarted: students.length - real.length,
    inProgress,
    completed,
  };
}

async function submissionCountsByTask(taskIds: string[]): Promise<Map<string, number>> {
  if (taskIds.length === 0) return new Map();
  const groups = await prisma.taskState.groupBy({
    by: ['taskId'],
    where: { taskId: { in: taskIds }, status: { not: 'NOT_STARTED' } },
    _count: { _all: true },
  });
  return new Map(groups.map((group) => [group.taskId, group._count._all]));
}

async function studentStatusesByTask(
  taskIds: string[],
  studentId: string,
): Promise<Map<string, StudentTaskStatus>> {
  if (taskIds.length === 0) return new Map();
  const rows = await prisma.taskState.findMany({
    where: { taskId: { in: taskIds }, studentId },
    select: { taskId: true, status: true },
  });
  return new Map(rows.map((row) => [row.taskId, row.status]));
}

export const tasksService = {
  // Role-scoped: teacher sees authored tasks; student sees OPEN tasks within
  // their enrollment scope (session + program/semester + division-null breadth).
  async list(user: { id: string; role: Role }, query: TaskListQuery): Promise<TaskListResult> {
    const filters = taskListQuerySchema.parse(query);
    const page = filters.page;
    const limit = filters.limit;

    // Role-scoped base: teacher sees authored tasks; student sees OPEN tasks
    // within their enrollment scope (session + program/semester + division-null).
    let base: Prisma.TaskWhereInput;
    if (user.role === 'TEACHER') {
      base = { teacherId: user.id };
      if (filters.sessionId !== undefined) base.sessionId = filters.sessionId;
    } else {
      const enrollment = await prisma.enrollment.findFirst({
        where: { studentId: user.id, isActive: true },
        select: { programId: true, semesterId: true, divisionId: true, sessionId: true },
        orderBy: { createdAt: 'desc' },
      });
      if (enrollment === null) {
        return { items: [], meta: { page, limit, total: 0 } };
      }
      base = {
        status: 'OPEN',
        sessionId: enrollment.sessionId,
        subject: { programId: enrollment.programId, semesterId: enrollment.semesterId },
        OR:
          enrollment.divisionId === null
            ? [{ divisionId: null }]
            : [{ divisionId: null }, { divisionId: enrollment.divisionId }],
      };
    }

    // M8: apply validated filters (status/type/priority/subjectId/from/to/search)
    // as an intersection with the role-scoped base. This preserves the
    // student's OPEN-only reachable set: a request for CLOSED yields nothing.
    const where: Prisma.TaskWhereInput = { AND: [base, taskFilterWhere(filters)] };

    const [total, tasks] = await Promise.all([
      prisma.task.count({ where }),
      prisma.task.findMany({
        where,
        orderBy: taskOrderBy(filters.sort),
        skip: (page - 1) * limit,
        take: limit,
        select: listTaskSelect,
      }),
    ]);

    if (tasks.length === 0) {
      return { items: [], meta: { page, limit, total } };
    }

    const ids = tasks.map((task) => task.id);
    if (user.role === 'TEACHER') {
      const submissions = await submissionCountsByTask(ids);
      return {
        items: tasks.map((task) =>
          toTaskListItem(task, { totalSubmissions: submissions.get(task.id) ?? 0 }),
        ),
        meta: { page, limit, total },
      };
    }

    const statuses = await studentStatusesByTask(ids, user.id);
    return {
      items: tasks.map((task) => toTaskListItem(task, { myStatus: statuses.get(task.id) ?? null })),
      meta: { page, limit, total },
    };
  },

  // POST /tasks — teacher publish, teacher must be assigned for the current session.
  async create(teacherId: string, input: CreateTaskInput): Promise<TaskPayload> {
    const { subject, sessionId } = await assertTeacherSubjectAssignment(teacherId, input.subjectId);
    await assertDivisionInSubject(input.divisionId, subject.semesterId);
    const dueAt = futureIsoOrThrow(input.dueAt);

    const task = await prisma.task.create({
      data: {
        subjectId: subject.id,
        teacherId,
        sessionId,
        title: input.title,
        description: input.description,
        type: input.type,
        priority: input.priority,
        dueAt,
        divisionId: input.divisionId,
      },
      select: taskSelect,
    });

    await writeTaskAudit({ actorId: teacherId, action: 'CREATE', entityId: task.id });

    // M11 seam: fan out TASK_ASSIGNED to in-scope students (fire-and-forget).
    // A notifier failure must never fail the publish itself.
    void notifyTaskAssigned(task.id).catch((error: unknown) => {
      notifierLogger.error({ taskId: task.id, error }, 'task fan-out failed');
    });
    return toTaskPayload(task);
  },

  // GET /tasks/:id — teacher owner sees class progress; student sees their
  // personal TaskState (out of scope → 403).
  async getById(user: { id: string; role: Role }, taskId: string): Promise<TaskPayload> {
    const task = await loadTask(taskId);
    if (user.role === 'TEACHER') {
      assertTaskOwner(task, user.id);
      return toTaskPayload(task, { progress: await classProgress(task) });
    }

    await assertStudentInTaskScope(user.id, task, { forbidden: true });
    const state = await prisma.taskState.findUnique({
      where: { taskId_studentId: { taskId: task.id, studentId: user.id } },
      select: { status: true, updatedAt: true },
    });
    return toTaskPayload(task, {
      taskState: state === null ? null : toTaskStateRecord(state),
    });
  },

  // PATCH /tasks/:id — owner only.
  async update(teacherId: string, taskId: string, input: UpdateTaskInput): Promise<TaskPayload> {
    const task = await loadTask(taskId);
    assertTaskOwner(task, teacherId);

    if (input.dueAt !== undefined) {
      futureIsoOrThrow(input.dueAt);
    }
    if (input.divisionId !== undefined) {
      await assertDivisionInSubject(input.divisionId, task.subject.semesterId);
    }

    const updated = await prisma.task.update({
      where: { id: taskId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.dueAt !== undefined ? { dueAt: new Date(input.dueAt) } : {}),
        ...(input.divisionId !== undefined ? { divisionId: input.divisionId } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
      select: taskSelect,
    });

    await writeTaskAudit({ actorId: teacherId, action: 'UPDATE', entityId: taskId });

    // M11 seam: notify the affected cohort when the deadline moves.
    if (input.dueAt !== undefined) {
      void notifyTaskDeadlineChanged(taskId).catch((error: unknown) => {
        notifierLogger.error({ taskId, error }, 'deadline fan-out failed');
      });
    }
    return toTaskPayload(updated);
  },

  // DELETE /tasks/:id — owner only; cascades states/attachments in the DB.
  async remove(teacherId: string, taskId: string): Promise<void> {
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: { id: true, teacherId: true },
    });
    if (task === null) {
      throw HttpError.notFound('Task not found');
    }
    assertTaskOwner(task, teacherId);

    // M10 seam: purge remote objects + attachment rows before the cascade
    // removes the rows (best-effort — a storage failure must not block delete).
    await attachmentsService.purgeTaskAttachments(taskId).catch((error: unknown) => {
      notifierLogger.error({ taskId, error }, 'attachment purge failed');
    });

    await prisma.task.delete({ where: { id: taskId } });
    await writeTaskAudit({ actorId: teacherId, action: 'DELETE', entityId: taskId });
  },

  // POST /tasks/:id/close — owner only; idempotent (single audit row).
  async close(teacherId: string, taskId: string): Promise<TaskCloseResult> {
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: { id: true, teacherId: true, status: true },
    });
    if (task === null) {
      throw HttpError.notFound('Task not found');
    }
    assertTaskOwner(task, teacherId);
    if (task.status !== 'CLOSED') {
      await prisma.task.update({ where: { id: taskId }, data: { status: 'CLOSED' } });
      await writeTaskAudit({ actorId: teacherId, action: 'CLOSE', entityId: taskId });
    }
    return { status: 'CLOSED' };
  },

  // POST /tasks/:id/status — student in scope; lazy TaskState row (D6).
  async updateStatus(
    studentId: string,
    taskId: string,
    input: UpdateTaskStatusInput,
  ): Promise<TaskStatusResult> {
    const task = await loadTask(taskId);
    if (task.status === 'CLOSED') {
      throw HttpError.forbidden(ApiErrorCode.FORBIDDEN, 'Task is closed');
    }
    await assertStudentInTaskScope(studentId, task);

    const existing = await prisma.taskState.findUnique({
      where: { taskId_studentId: { taskId, studentId } },
      select: { id: true, status: true },
    });
    if (existing !== null && existing.status === 'COMPLETED' && input.status !== 'COMPLETED') {
      throw new HttpError(409, ApiErrorCode.CONFLICT, 'Cannot downgrade a completed task', [
        {
          field: 'status',
          code: ApiErrorCode.CONFLICT,
          message: 'A COMPLETED task cannot be moved back to IN_PROGRESS',
        },
      ]);
    }

    const state =
      existing === null
        ? await prisma.taskState.create({
            data: { taskId, studentId, status: input.status },
            select: { status: true, updatedAt: true },
          })
        : await prisma.taskState.update({
            where: { id: existing.id },
            data: { status: input.status },
            select: { status: true, updatedAt: true },
          });

    await writeTaskAudit({
      actorId: studentId,
      action: 'STATUS',
      entityId: taskId,
      metadata: { status: input.status },
    });
    return toTaskStateRecord(state);
  },

  // GET /tasks/:id/progress — owner only; matrix of real states vs derived
  // NOT_STARTED (null rows).
  async progress(teacherId: string, taskId: string): Promise<TaskProgressMatrix> {
    const task = await loadTask(taskId);
    assertTaskOwner(task, teacherId);

    const [students, states] = await Promise.all([
      inScopeStudentsOf(task),
      prisma.taskState.findMany({
        where: { taskId },
        select: { studentId: true, status: true, updatedAt: true },
      }),
    ]);

    const byStudent = new Map(states.map((state) => [state.studentId, state]));
    const real = states.filter((state) => state.status !== 'NOT_STARTED');
    const completed = real.filter((state) => state.status === 'COMPLETED').length;
    const inProgress = real.length - completed;

    return {
      taskId: task.id,
      title: task.title,
      dueAt: task.dueAt.toISOString(),
      totalStudents: students.length,
      totalSubmissions: real.length,
      notStarted: students.length - real.length,
      inProgress,
      completed,
      students: students.map((student) => {
        const state = byStudent.get(student.studentId);
        return {
          userId: student.studentId,
          fullName: student.fullName,
          registrationNumber: student.registrationNumber,
          division: student.divisionLabel,
          taskState: state === undefined ? null : toTaskStateRecord(state),
        };
      }),
    };
  },
};
