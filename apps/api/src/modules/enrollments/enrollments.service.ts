import type { EnrollmentListResult, EnrollmentSummary } from '@tasknest/shared';
import { Prisma } from '@prisma/client';

import { writeAudit } from '../../shared/audit';
import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';
import { duplicateEntry, invalidScope, isUniqueViolation } from '../common/errors';
import type {
  CreateEnrollmentInput,
  EnrollmentListQuery,
  UpdateEnrollmentInput,
} from './enrollments.schemas';
import { enrollmentListQuerySchema } from './enrollments.schemas';

type EnrollmentRow = Prisma.EnrollmentGetPayload<{
  include: {
    student: {
      select: {
        registrationNumber: true;
        user: { select: { fullName: true; email: true } };
      };
    };
    program: { select: { id: true; name: true; code: true } };
    semester: { select: { id: true; number: true } };
    session: { select: { id: true; name: true; isCurrent: true } };
    division: { select: { id: true; label: true } };
  };
}>;

function toEnrollmentSummary(row: EnrollmentRow): EnrollmentSummary {
  return {
    id: row.id,
    studentId: row.studentId,
    fullName: row.student.user.fullName,
    email: row.student.user.email,
    registrationNumber: row.student.registrationNumber,
    programId: row.programId,
    program: row.program,
    semesterId: row.semesterId,
    semester: row.semester,
    sessionId: row.sessionId,
    session: row.session,
    divisionId: row.divisionId,
    division: row.division,
    isActive: row.isActive,
  };
}

const enrollmentInclude = {
  student: {
    select: {
      registrationNumber: true,
      user: { select: { fullName: true, email: true } },
    },
  },
  program: { select: { id: true, name: true, code: true } },
  semester: { select: { id: true, number: true } },
  session: { select: { id: true, name: true, isCurrent: true } },
  division: { select: { id: true, label: true } },
} as const;

// programId must match the semester's program; divisionId (when set) must
// belong to the semester; the session must exist.
async function validateScope(input: {
  programId: string;
  semesterId: string;
  sessionId?: string;
  divisionId: string | null | undefined;
}): Promise<void> {
  const semester = await prisma.semester.findUnique({
    where: { id: input.semesterId },
    select: { programId: true },
  });
  if (semester === null) throw HttpError.notFound('Semester not found');
  if (semester.programId !== input.programId) {
    throw invalidScope('semesterId', 'Semester does not belong to the program');
  }

  const divisionId = input.divisionId ?? null;
  if (divisionId !== null) {
    const division = await prisma.division.findUnique({
      where: { id: divisionId },
      select: { semesterId: true },
    });
    if (division === null || division.semesterId !== input.semesterId) {
      throw invalidScope('divisionId', 'Division does not belong to the semester');
    }
  }

  if (input.sessionId !== undefined) {
    const session = await prisma.academicSession.count({ where: { id: input.sessionId } });
    if (session === 0) throw HttpError.notFound('Academic session not found');
  }
}

export const enrollmentsService = {
  async list(query: EnrollmentListQuery): Promise<EnrollmentListResult> {
    const filters = enrollmentListQuerySchema.parse(query);
    const where: Prisma.EnrollmentWhereInput = {};
    if (filters.programId !== undefined) where.programId = filters.programId;
    if (filters.semesterId !== undefined) where.semesterId = filters.semesterId;
    if (filters.sessionId !== undefined) where.sessionId = filters.sessionId;
    if (filters.divisionId !== undefined) where.divisionId = filters.divisionId;

    const [total, rows] = await Promise.all([
      prisma.enrollment.count({ where }),
      prisma.enrollment.findMany({
        where,
        include: enrollmentInclude,
        orderBy: { createdAt: 'desc' },
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
    ]);

    return {
      items: rows.map(toEnrollmentSummary),
      page: filters.page,
      limit: filters.limit,
      total,
    };
  },

  async create(actorId: string, input: CreateEnrollmentInput): Promise<EnrollmentSummary> {
    const user = await prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true },
    });
    if (user === null) throw HttpError.notFound('User not found');

    const student = await prisma.student.findUnique({ where: { userId: input.userId } });
    if (student === null) {
      throw invalidScope('userId', 'User is not a student');
    }

    await validateScope({
      programId: input.programId,
      semesterId: input.semesterId,
      sessionId: input.sessionId,
      divisionId: input.divisionId,
    });

    try {
      const row = await prisma.enrollment.create({
        data: {
          studentId: input.userId,
          programId: input.programId,
          semesterId: input.semesterId,
          sessionId: input.sessionId,
          divisionId: input.divisionId,
          isActive: input.isActive,
        },
        include: enrollmentInclude,
      });
      await writeAudit({
        actorId,
        module: 'enrollments',
        action: 'CREATE',
        entityType: 'Enrollment',
        entityId: row.id,
      });
      return toEnrollmentSummary(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw duplicateEntry('userId', 'Student is already enrolled in this session');
      }
      throw error;
    }
  },

  async update(
    actorId: string,
    id: string,
    input: UpdateEnrollmentInput,
  ): Promise<EnrollmentSummary> {
    const existing = await prisma.enrollment.findUnique({ where: { id } });
    if (existing === null) throw HttpError.notFound('Enrollment not found');

    const programId = input.programId ?? existing.programId;
    const semesterId = input.semesterId ?? existing.semesterId;
    const divisionId = input.divisionId === undefined ? existing.divisionId : input.divisionId;
    await validateScope({ programId, semesterId, divisionId });

    const row = await prisma.enrollment.update({
      where: { id },
      data: {
        ...(input.programId !== undefined && { programId: input.programId }),
        ...(input.semesterId !== undefined && { semesterId: input.semesterId }),
        ...(input.divisionId !== undefined && { divisionId: input.divisionId }),
        ...(input.isActive !== undefined && { isActive: input.isActive }),
      },
      include: enrollmentInclude,
    });
    await writeAudit({
      actorId,
      module: 'enrollments',
      action: 'UPDATE',
      entityType: 'Enrollment',
      entityId: id,
    });
    return toEnrollmentSummary(row);
  },
};
