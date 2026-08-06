import type { DivisionSummary } from '@tasknest/shared';

import { writeAudit } from '../../shared/audit';
import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';
import { conflict, duplicateEntry, isUniqueViolation } from '../common/errors';
import type { CreateDivisionInput } from './divisions.schemas';

function toDivisionSummary(row: {
  id: string;
  semesterId: string;
  label: string;
}): DivisionSummary {
  return { id: row.id, semesterId: row.semesterId, label: row.label };
}

export const divisionsService = {
  // A division is "used" when an enrollment references it. Tasks/announcements
  // reference it via SetNull (D5), so deleting gracefully broadens scope.
  async create(actorId: string, input: CreateDivisionInput): Promise<DivisionSummary> {
    const semester = await prisma.semester.findUnique({
      where: { id: input.semesterId },
      select: { id: true },
    });
    if (semester === null) throw HttpError.notFound('Semester not found');

    try {
      const row = await prisma.division.create({
        data: { semesterId: input.semesterId, label: input.label },
      });
      await writeAudit({
        actorId,
        module: 'divisions',
        action: 'CREATE',
        entityType: 'Division',
        entityId: row.id,
      });
      return toDivisionSummary(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw duplicateEntry(
          'label',
          'A division with this label already exists for this semester',
        );
      }
      throw error;
    }
  },

  async remove(actorId: string, id: string): Promise<void> {
    const existing = await prisma.division.findUnique({ where: { id }, select: { id: true } });
    if (existing === null) throw HttpError.notFound('Division not found');

    const referencingEnrollments = await prisma.enrollment.count({ where: { divisionId: id } });
    if (referencingEnrollments > 0) {
      throw conflict('divisionId', 'Division is referenced by enrollments');
    }

    await prisma.division.delete({ where: { id } });
    await writeAudit({
      actorId,
      module: 'divisions',
      action: 'DELETE',
      entityType: 'Division',
      entityId: id,
    });
  },
};
