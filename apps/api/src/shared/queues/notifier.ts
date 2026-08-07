// M11 — task fan-out seam (docs/ROADMAP.md M11, item 1).
//
// The tasks module is owned by the M8 workstream and is NOT touched here. This
// injectable notifier is the integration point the tasks integrator wires in
// AFTER a task is created/updated:
//
//     import { notifyTaskAssigned } from './shared/queues/notifier';
//     // ...create task row...
//     void notifyTaskAssigned(task.id);  // fire-and-forget: response not blocked
//
// Responsibilities:
//   - Resolve the in-scope students for the task using the SAME scope semantics
//     as M5's `scopeOf()` (read-only import contract) — active enrollment in
//     the task's session whose program/semester owns the task's subject, and a
//     division that is null or matches the task's.
//   - Insert exactly one unread Notification row per in-scope student.
//   - Idempotent: a second call for the same task+student creates nothing (the
//     existing rows are re-derived from (type, entityType, entityId)).
//   - Never blocks the publisher: the whole routine is async and designed to be
//     invoked with `void ...` so the HTTP response stays well under 300 ms.
//
// TODO(M12): move the actual dispatch onto a worker/queue for large cohorts;
// the inline insert is fast at fixture scale and kept synchronous for tests.

import { NotificationType, type Prisma } from '@prisma/client';
import pino from 'pino';

import { prisma } from '../db';

export interface NotifyTaskOptions {
  type?: NotificationType;
  title?: string;
  body?: string;
  entityType?: string;
  entityId?: string;
}

export interface NotifyResult {
  taskId: string;
  type: NotificationType;
  // In-scope student ids (before idempotency filtering).
  recipients: string[];
  inserted: number;
  skipped: number;
}

const logger = pino({ level: 'info' });

// Reverse of M5 `scopeOf()`: the set of student ids for whom `taskId` is in
// scope. An unknown task, subject or missing session yields an empty set.
async function inScopeStudentIds(taskId: string): Promise<string[]> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { subjectId: true, sessionId: true, divisionId: true },
  });
  if (task === null) {
    return [];
  }

  const subject = await prisma.subject.findUnique({
    where: { id: task.subjectId },
    select: { programId: true, semesterId: true },
  });
  if (subject === null) {
    return [];
  }

  const enrollments = await prisma.enrollment.findMany({
    where: {
      isActive: true,
      sessionId: task.sessionId,
      programId: subject.programId,
      semesterId: subject.semesterId,
      ...(task.divisionId === null
        ? {}
        : { OR: [{ divisionId: null }, { divisionId: task.divisionId }] }),
    },
    select: { studentId: true },
  });

  return [...new Set(enrollments.map((enrollment) => enrollment.studentId))];
}

async function fanOutTaskNotification(
  taskId: string,
  type: NotificationType,
  opts: NotifyTaskOptions,
): Promise<NotifyResult> {
  const entityType = opts.entityType ?? 'Task';
  const entityId = opts.entityId ?? taskId;

  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { title: true, description: true },
  });
  const title = opts.title ?? (task === null ? 'New task' : `New task: ${task.title}`);
  const body = opts.body ?? task?.description ?? null;

  const recipients = await inScopeStudentIds(taskId);

  // Idempotency: re-derive who already holds a row for this (type, entity).
  const existing = await prisma.notification.findMany({
    where: { type, entityType, entityId },
    select: { userId: true },
  });
  const alreadyNotified = new Set(existing.map((notification) => notification.userId));
  const freshRecipients = recipients.filter((userId) => !alreadyNotified.has(userId));

  if (freshRecipients.length > 0) {
    const rows: Prisma.NotificationCreateManyInput[] = freshRecipients.map((userId) => ({
      userId,
      type,
      title,
      body,
      entityType,
      entityId,
      isRead: false,
    }));
    await prisma.notification.createMany({ data: rows });
  }

  return {
    taskId,
    type,
    recipients,
    inserted: freshRecipients.length,
    skipped: recipients.length - freshRecipients.length,
  };
}

// Fan-out a TASK_ASSIGNED notification to every student in scope of the task.
export function notifyTaskAssigned(
  taskId: string,
  opts: NotifyTaskOptions = {},
): Promise<NotifyResult> {
  return fanOutTaskNotification(taskId, NotificationType.TASK_ASSIGNED, opts);
}

// Fan-out a DEADLINE_UPDATED notification (distinct row per task+student).
export function notifyTaskDeadlineChanged(
  taskId: string,
  opts: NotifyTaskOptions = {},
): Promise<NotifyResult> {
  return fanOutTaskNotification(taskId, NotificationType.DEADLINE_UPDATED, opts);
}

export { logger as notifierLogger };
