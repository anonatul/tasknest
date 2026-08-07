// M9 — dashboard & calendar aggregation for the calling student (STUDENT-only;
// the routes gate with requireRole('STUDENT'), teachers get 403).
//
// Scope decision: task reachability reuses the M5 scope engine (scopeOf) from
// shared/prisma/extensions.ts as a read-only import — the exact in-scope task
// id set for the student's active enrollment(s). The dashboard then classifies
// those ids' OPEN tasks by dueAt in a single query (no per-task loop).
//
// Query budget (no N+1):
//   1. scopeOf                → enrollments (1) + subjects (1) + task ids (1)
//   2. in-scope OPEN dueAt    → 1 findMany (id IN scope, status OPEN)
//   3. unread count           → 1 notification.count
//   4. active enrollment      → 1 findFirst (announcement scope)
//   5. latest announcement    → 1 findFirst
// Total: a fixed 7 queries regardless of task count.

import type { CalendarResult, DashboardSummary, LatestAnnouncementSummary } from '@tasknest/shared';

import { prisma } from '../../shared/db';
import { scopeOf } from '../../shared/prisma/extensions';

const DAY_MS = 86_400_000;

// Local calendar-day boundaries (server timezone): [start, end) as the split
// points for overdue / dueToday / upcoming classification.
function todayBoundaries(): { start: Date; end: Date; next7End: Date } {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + DAY_MS);
  const next7End = new Date(end.getTime() + 7 * DAY_MS);
  return { start, end, next7End };
}

// Latest announcement visible to the student: same session as their active
// enrollment, either broadcast (division/subject null) or matching their
// division and enrolled program+semester subject.
async function latestAnnouncementOf(studentId: string): Promise<LatestAnnouncementSummary | null> {
  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId, isActive: true },
    select: { sessionId: true, programId: true, semesterId: true, divisionId: true },
    orderBy: { createdAt: 'desc' },
  });
  if (enrollment === null) {
    return null;
  }
  const row = await prisma.announcement.findFirst({
    where: {
      sessionId: enrollment.sessionId,
      AND: [
        {
          OR: [{ divisionId: null }, { divisionId: enrollment.divisionId ?? undefined }],
        },
        {
          OR: [
            { subjectId: null },
            {
              subject: {
                programId: enrollment.programId,
                semesterId: enrollment.semesterId,
              },
            },
          ],
        },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: { id: true, title: true, body: true, createdAt: true },
  });
  if (row === null) {
    return null;
  }
  return { id: row.id, title: row.title, body: row.body, createdAt: row.createdAt.toISOString() };
}

export const dashboardService = {
  // GET /dashboard — aggregate counts + unread badge + latest announcement.
  async summary(studentId: string): Promise<DashboardSummary> {
    const taskIds = await scopeOf(studentId);
    const { start, end, next7End } = todayBoundaries();

    const [openTasks, unread, latestAnnouncement] = await Promise.all([
      taskIds.length > 0
        ? prisma.task.findMany({
            where: { id: { in: taskIds }, status: 'OPEN' },
            select: { dueAt: true },
          })
        : [],
      prisma.notification.count({ where: { userId: studentId, isRead: false } }),
      latestAnnouncementOf(studentId),
    ]);

    let pending = 0;
    let dueToday = 0;
    let overdue = 0;
    let upcoming = 0;
    for (const task of openTasks) {
      if (task.dueAt < start) {
        overdue += 1;
        continue;
      }
      pending += 1;
      if (task.dueAt < end) {
        dueToday += 1;
      } else if (task.dueAt < next7End) {
        upcoming += 1;
      }
    }

    return { pending, dueToday, overdue, upcoming, unread, latestAnnouncement };
  },

  // GET /calendar?year&month — in-scope OPEN tasks whose dueAt falls within the
  // requested month ([firstOfMonth, firstOfNextMonth), both boundaries via the
  // inclusive/exclusive range so month boundaries are exact).
  async calendar(studentId: string, year: number, month: number): Promise<CalendarResult> {
    const taskIds = await scopeOf(studentId);
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));

    const tasks =
      taskIds.length > 0
        ? await prisma.task.findMany({
            where: {
              id: { in: taskIds },
              status: 'OPEN',
              dueAt: { gte: start, lt: end },
            },
            select: {
              id: true,
              title: true,
              dueAt: true,
              status: true,
              type: true,
              priority: true,
              subject: { select: { id: true, name: true, code: true } },
            },
            orderBy: { dueAt: 'asc' },
          })
        : [];

    return {
      month: `${year}-${String(month).padStart(2, '0')}`,
      items: tasks.map((task) => ({
        taskId: task.id,
        title: task.title,
        dueAt: task.dueAt.toISOString(),
        status: task.status,
        type: task.type,
        priority: task.priority,
        subject: task.subject,
      })),
    };
  },
};
