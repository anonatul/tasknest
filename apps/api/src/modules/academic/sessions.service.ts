import { ApiErrorCode } from '@tasknest/shared';
import type { AcademicSessionSummary } from '@tasknest/shared';

import { writeAudit } from '../../shared/audit';
import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';
import { conflict, isUniqueViolation } from '../common/errors';
import type { CreateSessionInput, UpdateSessionInput } from './sessions.schemas';

function toSessionSummary(row: {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date;
  isCurrent: boolean;
}): AcademicSessionSummary {
  return {
    id: row.id,
    name: row.name,
    startDate: row.startDate.toISOString(),
    endDate: row.endDate.toISOString(),
    isCurrent: row.isCurrent,
  };
}

function invalidDates(): HttpError {
  return new HttpError(400, ApiErrorCode.INVALID_DATE, 'startDate must be before endDate', [
    {
      field: 'startDate',
      code: ApiErrorCode.INVALID_DATE,
      message: 'startDate must be before endDate',
    },
  ]);
}

function rangesOverlapping(
  start: Date,
  end: Date,
  other: { startDate: Date; endDate: Date },
): boolean {
  return start < other.endDate && end > other.startDate;
}

export const sessionsService = {
  async list(): Promise<{ items: AcademicSessionSummary[]; total: number }> {
    const rows = await prisma.academicSession.findMany({
      orderBy: { startDate: 'desc' },
    });
    return { items: rows.map(toSessionSummary), total: rows.length };
  },

  async create(actorId: string, input: CreateSessionInput): Promise<AcademicSessionSummary> {
    const existingSessions = await prisma.academicSession.findMany({
      select: { startDate: true, endDate: true, isCurrent: true },
    });

    for (const other of existingSessions) {
      if (rangesOverlapping(input.startDate, input.endDate, other)) {
        throw conflict('startDate', 'Session dates overlap an existing session');
      }
    }

    const anotherCurrent = existingSessions.some((session) => session.isCurrent);
    if (input.isCurrent === true && anotherCurrent) {
      throw conflict('isCurrent', 'Another session is already current');
    }
    // A fresh session becomes current automatically only when none is current
    // yet (first setup) — otherwise it starts deactivated.
    const isCurrent = input.isCurrent === true || !anotherCurrent;

    try {
      const row = await prisma.academicSession.create({
        data: {
          name: input.name,
          startDate: input.startDate,
          endDate: input.endDate,
          isCurrent,
        },
      });
      await writeAudit({
        actorId,
        module: 'sessions',
        action: 'CREATE',
        entityType: 'AcademicSession',
        entityId: row.id,
      });
      return toSessionSummary(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict('isCurrent', 'Another session is already current');
      }
      throw error;
    }
  },

  async update(
    actorId: string,
    id: string,
    input: UpdateSessionInput,
  ): Promise<AcademicSessionSummary> {
    const existing = await prisma.academicSession.findUnique({ where: { id } });
    if (existing === null) throw HttpError.notFound('Academic session not found');

    const datesChanged = input.startDate !== undefined || input.endDate !== undefined;
    const startDate = input.startDate ?? existing.startDate;
    const endDate = input.endDate ?? existing.endDate;

    if (datesChanged) {
      if (startDate >= endDate) {
        throw invalidDates();
      }
      const others = await prisma.academicSession.findMany({
        where: { id: { not: id } },
        select: { startDate: true, endDate: true },
      });
      for (const other of others) {
        if (rangesOverlapping(startDate, endDate, other)) {
          throw conflict('startDate', 'Session dates overlap an existing session');
        }
      }
      if (existing.isCurrent) {
        const taskCount = await prisma.task.count({ where: { sessionId: id } });
        if (taskCount > 0) {
          throw conflict(
            'startDate',
            'Cannot change dates of the current session while tasks exist',
          );
        }
      }
    }

    const row = await prisma.academicSession.update({
      where: { id },
      data: { ...(input.name !== undefined && { name: input.name }), startDate, endDate },
    });
    await writeAudit({
      actorId,
      module: 'sessions',
      action: 'UPDATE',
      entityType: 'AcademicSession',
      entityId: id,
    });
    return toSessionSummary(row);
  },

  // Rollover: clears every current flag, then marks the target current. The
  // DB partial unique index is the final backstop for concurrent activates.
  async activate(actorId: string, id: string): Promise<AcademicSessionSummary> {
    const existing = await prisma.academicSession.findUnique({ where: { id } });
    if (existing === null) throw HttpError.notFound('Academic session not found');

    try {
      const [, row] = await prisma.$transaction([
        prisma.academicSession.updateMany({ data: { isCurrent: false } }),
        prisma.academicSession.update({ where: { id }, data: { isCurrent: true } }),
      ]);
      await writeAudit({
        actorId,
        module: 'sessions',
        action: 'ACTIVATE',
        entityType: 'AcademicSession',
        entityId: id,
      });
      return toSessionSummary(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict('isCurrent', 'Another session is already current');
      }
      throw error;
    }
  },
};
