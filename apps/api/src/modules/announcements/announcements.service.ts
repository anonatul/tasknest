import type { Role } from '@tasknest/shared';
import type {
  AnnouncementListQuery,
  AnnouncementListResult,
  AnnouncementSummary,
} from '@tasknest/shared';
import { NotificationType, type Prisma } from '@prisma/client';

import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';
import { fanOutAnnouncement } from './announcements.fanout';
import type { CreateAnnouncementInput } from './announcements.schemas';

const announcementSelect = {
  id: true,
  teacherId: true,
  subjectId: true,
  sessionId: true,
  divisionId: true,
  title: true,
  body: true,
  createdAt: true,
  subject: { select: { id: true, name: true, code: true } },
  teacher: { select: { userId: true, user: { select: { fullName: true } } } },
} satisfies Prisma.AnnouncementSelect;

type AnnouncementRow = Prisma.AnnouncementGetPayload<{ select: typeof announcementSelect }>;

// Invalid-format guard for a malformed division reference on publish (mirrors
// tasks' 400 INVALID_SCOPE for a division not belonging to the subject).
function invalidScopeBadRequest(field: string, message: string): HttpError {
  return new HttpError(400, 'INVALID_SCOPE', message, [{ field, code: 'INVALID_SCOPE', message }]);
}

function invalidScope403(field: string, message: string): HttpError {
  return new HttpError(403, 'INVALID_SCOPE', message, [{ field, code: 'INVALID_SCOPE', message }]);
}

async function currentSessionId(): Promise<string> {
  const session = await prisma.academicSession.findFirst({
    where: { isCurrent: true },
    select: { id: true },
  });
  if (session === null) {
    throw HttpError.notFound('No current academic session');
  }
  return session.id;
}

function toSummary(announcement: AnnouncementRow): AnnouncementSummary {
  return {
    id: announcement.id,
    teacherId: announcement.teacherId,
    subjectId: announcement.subjectId,
    sessionId: announcement.sessionId,
    divisionId: announcement.divisionId,
    title: announcement.title,
    body: announcement.body,
    subject:
      announcement.subject === null
        ? null
        : {
            id: announcement.subject.id,
            name: announcement.subject.name,
            code: announcement.subject.code,
          },
    teacher: {
      id: announcement.teacher.userId,
      fullName: announcement.teacher.user.fullName,
    },
    createdAt: announcement.createdAt.toISOString(),
  };
}

// Builds the in-scope announcement filter for a student, mirroring the task
// scope rules (M5) and the reverse fan-out of M11's notifier: an active
// enrollment must match the session and (when the announcement is subject-bound)
// the subject's program/semester; a null-division enrollment spans every
// division, otherwise broadcasts + own-division announcements are visible.
async function studentScopeWhere(studentId: string): Promise<Prisma.AnnouncementWhereInput> {
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId, isActive: true },
    select: { sessionId: true, programId: true, semesterId: true, divisionId: true },
  });
  if (enrollments.length === 0) {
    return { id: { in: [] } };
  }

  return {
    OR: enrollments.map((enrollment) => ({
      AND: [
        { sessionId: enrollment.sessionId },
        {
          OR: [
            // Broadcast: no subject bound → any subject-less announcement in session.
            { subjectId: null },
            // Subject-bound: the announcement's subject must belong to the
            // enrolled program + semester.
            {
              subjectId: { not: null },
              subject: {
                programId: enrollment.programId,
                semesterId: enrollment.semesterId,
              },
            },
          ],
        },
        // Division breadth (mirrors M11 notifier): a null-division enrollment
        // is reached by every announcement in the session; a divisioned one
        // sees broadcasts + its own division.
        ...(enrollment.divisionId === null
          ? []
          : [{ OR: [{ divisionId: null }, { divisionId: enrollment.divisionId }] }]),
      ],
    })),
  };
}

export const announcementsService = {
  // Role-scoped feed. Student: announcements in their enrollment scope.
  // TEACHER: only authored. ADMIN: all announcements (read-only oversight).
  async list(
    user: { id: string; role: Role },
    query: AnnouncementListQuery,
  ): Promise<AnnouncementListResult> {
    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 20);

    let base: Prisma.AnnouncementWhereInput;
    if (user.role === 'TEACHER') {
      base = { teacherId: user.id };
    } else if (user.role === 'ADMIN') {
      base = {};
    } else {
      base = await studentScopeWhere(user.id);
    }

    const [total, announcements, unread] = await Promise.all([
      prisma.announcement.count({ where: base }),
      prisma.announcement.findMany({
        where: base,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: announcementSelect,
      }),
      user.role === 'STUDENT'
        ? prisma.notification.count({
            where: {
              userId: user.id,
              type: NotificationType.ANNOUNCEMENT,
              isRead: false,
            },
          })
        : Promise.resolve(0),
    ]);

    return {
      items: announcements.map((announcement) => toSummary(announcement)),
      meta: { page, limit, total, unread },
    };
  },

  // POST /announcements — TEACHER only. Guards the teacher's subject assignment
  // in the current session, then fans out an ANNOUNCEMENT Notification to every
  // in-scope student.
  async create(teacherId: string, input: CreateAnnouncementInput): Promise<AnnouncementSummary> {
    const sessionId = await currentSessionId();
    const subjectId: string | null = input.subjectId ?? null;

    if (subjectId !== null) {
      const link = await prisma.teacherSubject.findUnique({
        where: {
          teacherId_subjectId_sessionId: { teacherId, subjectId, sessionId },
        },
        select: { id: true },
      });
      if (link === null) {
        throw invalidScope403(
          'subjectId',
          'Teacher is not assigned to this subject in the current session',
        );
      }
      const subject = await prisma.subject.findUnique({ where: { id: subjectId } });
      if (subject === null) {
        throw invalidScope403('subjectId', 'Subject not found');
      }
      if (input.divisionId !== undefined && input.divisionId !== null) {
        const division = await prisma.division.findUnique({ where: { id: input.divisionId } });
        if (division === null || division.semesterId !== subject.semesterId) {
          throw invalidScopeBadRequest(
            'divisionId',
            "Division does not belong to the subject's semester",
          );
        }
      }
    } else {
      // Broadcast without a subject: the teacher must hold at least one
      // assignment in the current session.
      const anyAssignment = await prisma.teacherSubject.count({
        where: { teacherId, sessionId },
      });
      if (anyAssignment === 0) {
        throw invalidScope403(
          'subjectId',
          'Teacher is not assigned to any subject in the current session',
        );
      }
      if (input.divisionId !== undefined && input.divisionId !== null) {
        const division = await prisma.division.findUnique({ where: { id: input.divisionId } });
        if (division === null) {
          throw invalidScopeBadRequest('divisionId', 'Unknown division');
        }
      }
    }

    const announcement = await prisma.announcement.create({
      data: {
        teacherId,
        subjectId,
        sessionId,
        divisionId: input.divisionId ?? null,
        title: input.title,
        body: input.body,
      },
      select: announcementSelect,
    });

    // Synchronous fan-out (awaited): the acceptance guarantee "201 + a
    // Notification row per in-scope student" must hold exactly when the publish
    // completes. At fixture scale the awaited insert keeps the publish budget
    // (<300 ms) — see REPORT. The idempotency pre-check makes replays a no-op.
    await fanOutAnnouncement(announcement.id);

    return toSummary(announcement);
  },
};
