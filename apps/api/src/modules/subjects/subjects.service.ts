import type { SubjectSummary, TeacherAssignmentSummary } from '@tasknest/shared';
import { Prisma } from '@prisma/client';

import { writeAudit } from '../../shared/audit';
import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';
import { conflict, duplicateEntry, invalidScope, isUniqueViolation } from '../common/errors';
import type { CreateSubjectInput, SubjectListQuery, UpdateSubjectInput } from './subjects.schemas';
import { subjectListQuerySchema } from './subjects.schemas';

type SubjectRow = Prisma.SubjectGetPayload<{
  include: {
    program: { select: { id: true; name: true; code: true } };
    semester: { select: { id: true; number: true } };
    _count: { select: { teacherSubjects: true } };
  };
}>;

function toSubjectSummary(row: SubjectRow): SubjectSummary {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    programId: row.programId,
    semesterId: row.semesterId,
    program: row.program,
    semester: row.semester,
    teacherCount: row._count.teacherSubjects,
  };
}

const subjectInclude = {
  program: { select: { id: true, name: true, code: true } },
  semester: { select: { id: true, number: true } },
  _count: { select: { teacherSubjects: true } },
} as const;

export const subjectsService = {
  async list(query: SubjectListQuery): Promise<{ items: SubjectSummary[]; total: number }> {
    const filters = subjectListQuerySchema.parse(query);
    const where: Prisma.SubjectWhereInput = {};
    if (filters.programId !== undefined) where.programId = filters.programId;
    if (filters.semesterId !== undefined) where.semesterId = filters.semesterId;

    const rows = await prisma.subject.findMany({
      where,
      include: subjectInclude,
      orderBy: { code: 'asc' },
    });
    return { items: rows.map(toSubjectSummary), total: rows.length };
  },

  async listTeachers(subjectId: string): Promise<{
    items: TeacherAssignmentSummary[];
    total: number;
  }> {
    const subject = await prisma.subject.findUnique({
      where: { id: subjectId },
      select: { id: true },
    });
    if (subject === null) throw HttpError.notFound('Subject not found');

    const rows = await prisma.teacherSubject.findMany({
      where: { subjectId },
      include: {
        teacher: {
          include: {
            user: { select: { id: true, fullName: true, email: true } },
          },
        },
        session: { select: { id: true, name: true, isCurrent: true } },
      },
    });
    return {
      items: rows.map((row) => ({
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
      })),
      total: rows.length,
    };
  },

  async create(actorId: string, input: CreateSubjectInput): Promise<SubjectSummary> {
    const program = await prisma.program.findUnique({
      where: { id: input.programId },
      select: { id: true },
    });
    if (program === null) throw HttpError.notFound('Program not found');

    const semester = await prisma.semester.findUnique({
      where: { id: input.semesterId },
      select: { programId: true },
    });
    if (semester === null) throw HttpError.notFound('Semester not found');
    if (semester.programId !== input.programId) {
      throw invalidScope('semesterId', 'Semester does not belong to the program');
    }

    try {
      const row = await prisma.subject.create({
        data: {
          name: input.name,
          code: input.code,
          programId: input.programId,
          semesterId: input.semesterId,
        },
        include: subjectInclude,
      });
      await writeAudit({
        actorId,
        module: 'subjects',
        action: 'CREATE',
        entityType: 'Subject',
        entityId: row.id,
      });
      return toSubjectSummary(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw duplicateEntry(
          'code',
          'A subject with this code already exists for this program and semester',
        );
      }
      throw error;
    }
  },

  async update(actorId: string, id: string, input: UpdateSubjectInput): Promise<SubjectSummary> {
    const existing = await prisma.subject.findUnique({ where: { id }, select: { id: true } });
    if (existing === null) throw HttpError.notFound('Subject not found');

    try {
      const row = await prisma.subject.update({
        where: { id },
        data: input,
        include: subjectInclude,
      });
      await writeAudit({
        actorId,
        module: 'subjects',
        action: 'UPDATE',
        entityType: 'Subject',
        entityId: id,
      });
      return toSubjectSummary(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw duplicateEntry(
          'code',
          'A subject with this code already exists for this program and semester',
        );
      }
      throw error;
    }
  },

  // Soft-delete is used elsewhere; here a hard delete is allowed ONLY when the
  // subject carries no task/announcement history (Tasks Restrict, Announcements
  // SetNull — a 409 keeps the course archive intact).
  async remove(actorId: string, id: string): Promise<void> {
    const existing = await prisma.subject.findUnique({ where: { id }, select: { id: true } });
    if (existing === null) throw HttpError.notFound('Subject not found');

    const [taskCount, announcementCount] = await Promise.all([
      prisma.task.count({ where: { subjectId: id } }),
      prisma.announcement.count({ where: { subjectId: id } }),
    ]);
    if (taskCount > 0) {
      throw conflict('subjectId', 'Subject has tasks and cannot be deleted');
    }
    if (announcementCount > 0) {
      throw conflict('subjectId', 'Subject has announcements and cannot be deleted');
    }

    await prisma.subject.delete({ where: { id } });
    await writeAudit({
      actorId,
      module: 'subjects',
      action: 'DELETE',
      entityType: 'Subject',
      entityId: id,
    });
  },
};
