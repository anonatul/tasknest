import type { DivisionSummary, SemesterSummary } from '@tasknest/shared';
import { Prisma } from '@prisma/client';

import { writeAudit } from '../../shared/audit';
import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';
import { duplicateEntry, isUniqueViolation } from '../common/errors';
import type { CreateSemesterInput, UpdateSemesterInput } from './semesters.schemas';

type SemesterRow = Prisma.SemesterGetPayload<{
  include: { _count: { select: { divisions: true } } };
}>;

function toSemesterSummary(row: SemesterRow): SemesterSummary {
  return {
    id: row.id,
    programId: row.programId,
    number: row.number,
    divisionCount: row._count.divisions,
  };
}

const semesterInclude = { _count: { select: { divisions: true } } } as const;

export const semestersService = {
  async create(actorId: string, input: CreateSemesterInput): Promise<SemesterSummary> {
    const program = await prisma.program.findUnique({
      where: { id: input.programId },
      select: { id: true },
    });
    if (program === null) throw HttpError.notFound('Program not found');

    try {
      const row = await prisma.semester.create({
        data: { programId: input.programId, number: input.number },
        include: semesterInclude,
      });
      await writeAudit({
        actorId,
        module: 'semesters',
        action: 'CREATE',
        entityType: 'Semester',
        entityId: row.id,
      });
      return toSemesterSummary(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw duplicateEntry(
          'number',
          'A semester with this number already exists for this program',
        );
      }
      throw error;
    }
  },

  async update(actorId: string, id: string, input: UpdateSemesterInput): Promise<SemesterSummary> {
    const existing = await prisma.semester.findUnique({ where: { id }, select: { id: true } });
    if (existing === null) throw HttpError.notFound('Semester not found');

    try {
      const row = await prisma.semester.update({
        where: { id },
        data: input,
        include: semesterInclude,
      });
      await writeAudit({
        actorId,
        module: 'semesters',
        action: 'UPDATE',
        entityType: 'Semester',
        entityId: id,
      });
      return toSemesterSummary(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw duplicateEntry(
          'number',
          'A semester with this number already exists for this program',
        );
      }
      throw error;
    }
  },

  async listDivisionsBySemester(
    semesterId: string,
  ): Promise<{ items: DivisionSummary[]; total: number }> {
    const semester = await prisma.semester.findUnique({
      where: { id: semesterId },
      select: { id: true },
    });
    if (semester === null) throw HttpError.notFound('Semester not found');

    const rows = await prisma.division.findMany({
      where: { semesterId },
      orderBy: { label: 'asc' },
    });
    return {
      items: rows.map((row) => ({ id: row.id, semesterId: row.semesterId, label: row.label })),
      total: rows.length,
    };
  },
};
