// M13 — ANNOUNCEMENT fan-out (docs/ROADMAP.md M13, docs/API.md §6).
//
// This mirrors M11's `shared/queues/notifier.ts` seam (read-only; not edited)
// but lives in its OWN module as permitted by the milestone, because the scope
// source is an Announcement row (subjectId nullable) rather than a Task.
//
// Semantics (shared with the student feed in announcements.service.ts):
//   a student is "in scope" of an announcement A when they hold an ACTIVE
//   enrollment E with:
//     1. E.sessionId === A.sessionId
//     2. E.divisionId === A.divisionId  OR  A.divisionId is null  (breadth)
//     3a. subjectId present → subject(A).programId/semesterId match E, or
//     3b. subjectId null      → no program/semester constraint (a broadcast).
//
// Idempotency: rows are re-derived from (type, entityType, entityId) before
// insertion, so a second call for the same announcement creates nothing.

import { NotificationType, type Prisma } from '@prisma/client';
import pino from 'pino';

import { prisma } from '../../shared/db';

export interface AnnouncementFanoutResult {
  announcementId: string;
  recipients: string[];
  inserted: number;
  skipped: number;
}

const logger = pino({ level: 'info' });

async function inScopeStudentIds(announcement: {
  subjectId: string | null;
  sessionId: string;
  divisionId: string | null;
}): Promise<string[]> {
  let subjectScope: { programId: string; semesterId: string } | undefined;
  if (announcement.subjectId !== null) {
    const subject = await prisma.subject.findUnique({
      where: { id: announcement.subjectId },
      select: { programId: true, semesterId: true },
    });
    if (subject === null) {
      return [];
    }
    subjectScope = subject;
  }

  const enrollments = await prisma.enrollment.findMany({
    where: {
      isActive: true,
      sessionId: announcement.sessionId,
      ...(subjectScope !== undefined
        ? { programId: subjectScope.programId, semesterId: subjectScope.semesterId }
        : {}),
      ...(announcement.divisionId === null
        ? {}
        : { OR: [{ divisionId: null }, { divisionId: announcement.divisionId }] }),
    },
    select: { studentId: true },
  });

  return [...new Set(enrollments.map((enrollment) => enrollment.studentId))];
}

// Fan-out one unread ANNOUNCEMENT notification per in-scope student. Idempotent:
// students that already hold a row for (ANNOUNCEMENT, announcementId) are skipped.
export async function fanOutAnnouncement(
  announcementId: string,
): Promise<AnnouncementFanoutResult> {
  const announcement = await prisma.announcement.findUnique({
    where: { id: announcementId },
    select: {
      id: true,
      subjectId: true,
      sessionId: true,
      divisionId: true,
      title: true,
      body: true,
    },
  });
  if (announcement === null) {
    return { announcementId, recipients: [], inserted: 0, skipped: 0 };
  }

  const title = announcement.title;
  const body = announcement.body;
  const entityType = 'Announcement';
  const entityId = announcement.id;

  const recipients = await inScopeStudentIds(announcement);

  const existing = await prisma.notification.findMany({
    where: { type: NotificationType.ANNOUNCEMENT, entityType, entityId },
    select: { userId: true },
  });
  const alreadyNotified = new Set(existing.map((notification) => notification.userId));
  const freshRecipients = recipients.filter((userId) => !alreadyNotified.has(userId));

  if (freshRecipients.length > 0) {
    const rows: Prisma.NotificationCreateManyInput[] = freshRecipients.map((userId) => ({
      userId,
      type: NotificationType.ANNOUNCEMENT,
      title,
      body,
      entityType,
      entityId,
      isRead: false,
    }));
    await prisma.notification.createMany({ data: rows });
  }

  return {
    announcementId,
    recipients,
    inserted: freshRecipients.length,
    skipped: recipients.length - freshRecipients.length,
  };
}

export { logger as announcementsLogger };
