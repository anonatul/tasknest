import { ApiErrorCode } from '@tasknest/shared';
import type { UserSummary } from '@tasknest/shared';
import { Prisma } from '@prisma/client';

import { writeAudit } from '../../shared/audit';
import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';
import { hashPassword } from '../../shared/utils/password';
import { revokeAllUserTokens } from '../../shared/utils/refresh-token';
import type {
  CreateStudentInput,
  CreateTeacherInput,
  ResetPasswordInput,
  UpdateStatusInput,
  UserListQuery,
} from './users.schemas';
import { userListQuerySchema } from './users.schemas';

export type {
  CreateStudentInput,
  CreateTeacherInput,
  ResetPasswordInput,
  UpdateStatusInput,
  UserListQuery,
} from './users.schemas';

function toUserSummary(user: {
  id: string;
  email: string;
  fullName: string;
  role: UserSummary['role'];
  status: UserSummary['status'];
  lastLoginAt: Date | null;
  createdAt: Date;
}): UserSummary {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    status: user.status,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

function duplicateError(field: string, message: string): HttpError {
  return new HttpError(409, ApiErrorCode.DUPLICATE_ENTRY, message, [
    { field, code: ApiErrorCode.DUPLICATE_ENTRY, message },
  ]);
}

function invalidScope(field: string, message: string): HttpError {
  return new HttpError(403, ApiErrorCode.INVALID_SCOPE, message, [
    { field, code: ApiErrorCode.INVALID_SCOPE, message },
  ]);
}

async function ensureEmailAvailable(email: string): Promise<void> {
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing !== null) {
    throw duplicateError('email', 'A user with this email already exists');
  }
}

// enrollment.programId must equal the semester's program; division must belong
// to the semester; the session must exist.
async function validateEnrollmentScope(input: CreateStudentInput['enrollment']): Promise<void> {
  const semester = await prisma.semester.findUnique({
    where: { id: input.semesterId },
    select: { programId: true },
  });
  if (semester === null || semester.programId !== input.programId) {
    throw invalidScope('semesterId', 'Semester does not belong to the program');
  }
  if (input.divisionId !== null) {
    const division = await prisma.division.findUnique({
      where: { id: input.divisionId },
      select: { semesterId: true },
    });
    if (division === null || division.semesterId !== input.semesterId) {
      throw invalidScope('divisionId', 'Division does not belong to the semester');
    }
  }
  const session = await prisma.academicSession.count({ where: { id: input.sessionId } });
  if (session === 0) {
    throw HttpError.notFound('Academic session not found');
  }
}

export const usersService = {
  async list(
    query: UserListQuery,
  ): Promise<{ items: UserSummary[]; total: number; page: number; pageSize: number }> {
    const filters = userListQuerySchema.parse(query);
    const where: Prisma.UserWhereInput = {};
    if (filters.role !== undefined) where.role = filters.role;
    if (filters.status !== undefined) where.status = filters.status;
    if (filters.search !== undefined) {
      where.OR = [
        { email: { contains: filters.search, mode: 'insensitive' } },
        { fullName: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filters.page - 1) * filters.pageSize,
        take: filters.pageSize,
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
        },
      }),
    ]);

    const items = users.map((u) =>
      toUserSummary({
        ...u,
        role: u.role as UserSummary['role'],
        status: u.status as UserSummary['status'],
      }),
    );
    return { items, total, page: filters.page, pageSize: filters.pageSize };
  },

  // Creates a STUDENT user + profile row + active enrollment (first-login
  // change forced via passwordChangedAt = null).
  async createStudent(actorId: string, input: CreateStudentInput): Promise<UserSummary> {
    await ensureEmailAvailable(input.email);
    const regTaken = await prisma.student.findUnique({
      where: { registrationNumber: input.registrationNumber },
    });
    if (regTaken !== null) {
      throw duplicateError('registrationNumber', 'A student with this registration number exists');
    }
    await validateEnrollmentScope(input.enrollment);

    const passwordHash = await hashPassword(input.temporaryPassword);
    const user = await prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        fullName: input.fullName,
        role: 'STUDENT',
        passwordChangedAt: null,
        student: { create: { registrationNumber: input.registrationNumber } },
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
    const enrollment = await prisma.enrollment.create({
      data: { ...input.enrollment, studentId: user.id, isActive: true },
    });

    await writeAudit({
      actorId,
      module: 'users',
      action: 'CREATE',
      entityType: 'User',
      entityId: user.id,
    });
    await writeAudit({
      actorId,
      module: 'enrollments',
      action: 'CREATE',
      entityType: 'Enrollment',
      entityId: enrollment.id,
    });
    return toUserSummary(user);
  },

  // Creates a TEACHER user + profile + TeacherSubject rows for the current
  // session (duplicate assignment silently skipped).
  async createTeacher(actorId: string, input: CreateTeacherInput): Promise<UserSummary> {
    await ensureEmailAvailable(input.email);
    if (input.staffCode !== undefined) {
      const taken = await prisma.teacher.findUnique({ where: { staffCode: input.staffCode } });
      if (taken !== null) {
        throw duplicateError('staffCode', 'A teacher with this staff code exists');
      }
    }

    const passwordHash = await hashPassword(input.temporaryPassword);
    const user = await prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        fullName: input.fullName,
        role: 'TEACHER',
        passwordChangedAt: null,
        teacher: { create: { staffCode: input.staffCode } },
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    if (input.subjectIds.length > 0) {
      const session = await prisma.academicSession.findFirst({
        where: { isCurrent: true },
        select: { id: true },
      });
      if (session !== null) {
        await prisma.teacherSubject.createMany({
          data: input.subjectIds.map((subjectId) => ({
            teacherId: user.id,
            subjectId,
            sessionId: session.id,
          })),
          skipDuplicates: true,
        });
      }
    }

    await writeAudit({
      actorId,
      module: 'users',
      action: 'CREATE',
      entityType: 'User',
      entityId: user.id,
    });
    return toUserSummary(user);
  },

  // Guards: cannot deactivate self; cannot deactivate the last ADMIN.
  async updateStatus(
    actorId: string,
    userId: string,
    input: UpdateStatusInput,
  ): Promise<UserSummary> {
    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, status: true },
    });
    if (target === null) throw HttpError.notFound('User not found');

    if (input.status === 'DEACTIVATED') {
      if (target.id === actorId) {
        throw HttpError.forbidden(ApiErrorCode.FORBIDDEN, 'You cannot deactivate your own account');
      }
      if (target.role === 'ADMIN') {
        const otherAdmins = await prisma.user.count({
          where: { role: 'ADMIN', status: 'ACTIVE', id: { not: target.id } },
        });
        if (otherAdmins === 0) {
          throw new HttpError(
            409,
            ApiErrorCode.CONFLICT,
            'Cannot deactivate the last active ADMIN',
            [
              {
                field: 'status',
                code: ApiErrorCode.CONFLICT,
                message: 'Cannot deactivate the last ADMIN',
              },
            ],
          );
        }
      }
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { status: input.status },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    await writeAudit({
      actorId,
      module: 'users',
      action: input.status === 'DEACTIVATED' ? 'DEACTIVATE' : 'ACTIVATE',
      entityType: 'User',
      entityId: userId,
    });
    return toUserSummary(updated);
  },

  // Sets a fresh hash, forces first-login change, revokes every refresh token.
  async resetPassword(
    actorId: string,
    userId: string,
    input: ResetPasswordInput,
  ): Promise<{ message: string }> {
    const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (target === null) throw HttpError.notFound('User not found');

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await hashPassword(input.temporaryPassword), passwordChangedAt: null },
    });
    await revokeAllUserTokens(userId);
    await writeAudit({
      actorId,
      module: 'users',
      action: 'RESET_PASSWORD',
      entityType: 'User',
      entityId: userId,
    });
    return { message: 'Password reset; user must change it on next login' };
  },
};
