import type { TeacherAssignmentSummary } from '@tasknest/shared';

import { writeAudit } from '../../shared/audit';
import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';
import { conflict, duplicateEntry, isUniqueViolation } from '../common/errors';
import type { CreateTeacherSubjectInput } from './teacher-subjects.schemas';

export const teacherSubjectsService = {
  async create(
    actorId: string,
    input: CreateTeacherSubjectInput,
  ): Promise<TeacherAssignmentSummary> {
    const teacher = await prisma.teacher.findUnique({
      where: { userId: input.teacherId },
      select: {
        userId: true,
        staffCode: true,
        user: { select: { fullName: true, email: true } },
      },
    });
    if (teacher === null) throw HttpError.notFound('Teacher not found');

    const subject = await prisma.subject.findUnique({
      where: { id: input.subjectId },
      select: { id: true },
    });
    if (subject === null) throw HttpError.notFound('Subject not found');

    const session = await prisma.academicSession.findUnique({
      where: { id: input.sessionId },
      select: { id: true, name: true, isCurrent: true },
    });
    if (session === null) throw HttpError.notFound('Academic session not found');

    try {
      const row = await prisma.teacherSubject.create({
        data: {
          teacherId: input.teacherId,
          subjectId: input.subjectId,
          sessionId: input.sessionId,
        },
        include: {
          teacher: {
            include: { user: { select: { id: true, fullName: true, email: true } } },
          },
          session: { select: { id: true, name: true, isCurrent: true } },
        },
      });
      await writeAudit({
        actorId,
        module: 'teacher-subjects',
        action: 'CREATE',
        entityType: 'TeacherSubject',
        entityId: row.id,
      });
      return {
        id: row.id,
        teacherId: row.teacherId,
        subjectId: row.subjectId,
        sessionId: row.sessionId,
        teacher: {
          id: row.teacher.userId,
          fullName: row.teacher.user.fullName,
          email: row.teacher.user.email,
          staffCode: row.teacher.staffCode,
        },
        session: row.session,
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw duplicateEntry(
          'teacherId',
          'Teacher is already assigned to this subject for this session',
        );
      }
      throw error;
    }
  },

  // Decline when the teacher still owns OPEN tasks on the subject-session —
  // rescinding an assignment must not strand live work.
  async remove(actorId: string, id: string): Promise<void> {
    const existing = await prisma.teacherSubject.findUnique({ where: { id } });
    if (existing === null) throw HttpError.notFound('Teacher-subject assignment not found');

    const openTasks = await prisma.task.count({
      where: {
        teacherId: existing.teacherId,
        subjectId: existing.subjectId,
        sessionId: existing.sessionId,
        status: 'OPEN',
      },
    });
    if (openTasks > 0) {
      throw conflict('teacherId', 'Teacher has OPEN tasks on this subject for the session');
    }

    await prisma.teacherSubject.delete({ where: { id } });
    await writeAudit({
      actorId,
      module: 'teacher-subjects',
      action: 'DELETE',
      entityType: 'TeacherSubject',
      entityId: id,
    });
  },
};
