import type { ProgramSummary, SemesterSummary } from '@tasknest/shared';
import { Prisma } from '@prisma/client';

import { writeAudit } from '../../shared/audit';
import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';
import { duplicateEntry, isUniqueViolation } from '../common/errors';
import type { CreateProgramInput, UpdateProgramInput } from './programs.schemas';

type ProgramRow = Prisma.ProgramGetPayload<{
  include: {
    department: { select: { id: true; name: true; code: true } };
    _count: { select: { semesters: true } };
  };
}>;

type SemesterRow = Prisma.SemesterGetPayload<{
  include: { _count: { select: { divisions: true } } };
}>;

function toProgramSummary(row: ProgramRow): ProgramSummary {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    departmentId: row.departmentId,
    department: row.department,
    semesterCount: row._count.semesters,
  };
}

function toSemesterSummary(row: SemesterRow): SemesterSummary {
  return {
    id: row.id,
    programId: row.programId,
    number: row.number,
    divisionCount: row._count.divisions,
  };
}

const programInclude = {
  department: { select: { id: true, name: true, code: true } },
  _count: { select: { semesters: true } },
} as const;

const semesterInclude = { _count: { select: { divisions: true } } } as const;

export const programsService = {
  async list(): Promise<{ items: ProgramSummary[]; total: number }> {
    const rows = await prisma.program.findMany({
      include: programInclude,
      orderBy: { createdAt: 'desc' },
    });
    return { items: rows.map(toProgramSummary), total: rows.length };
  },

  async listSemestersByProgram(
    programId: string,
  ): Promise<{ items: SemesterSummary[]; total: number }> {
    const program = await prisma.program.findUnique({
      where: { id: programId },
      select: { id: true },
    });
    if (program === null) throw HttpError.notFound('Program not found');

    const rows = await prisma.semester.findMany({
      where: { programId },
      include: semesterInclude,
      orderBy: { number: 'asc' },
    });
    return { items: rows.map(toSemesterSummary), total: rows.length };
  },

  async create(actorId: string, input: CreateProgramInput): Promise<ProgramSummary> {
    const department = await prisma.department.findUnique({
      where: { id: input.departmentId },
      select: { id: true },
    });
    if (department === null) throw HttpError.notFound('Department not found');

    try {
      const row = await prisma.program.create({
        data: input,
        include: programInclude,
      });
      await writeAudit({
        actorId,
        module: 'programs',
        action: 'CREATE',
        entityType: 'Program',
        entityId: row.id,
      });
      return toProgramSummary(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw duplicateEntry('code', 'A program with this code already exists');
      }
      throw error;
    }
  },

  async update(actorId: string, id: string, input: UpdateProgramInput): Promise<ProgramSummary> {
    const existing = await prisma.program.findUnique({ where: { id }, select: { id: true } });
    if (existing === null) throw HttpError.notFound('Program not found');

    try {
      const row = await prisma.program.update({
        where: { id },
        data: input,
        include: programInclude,
      });
      await writeAudit({
        actorId,
        module: 'programs',
        action: 'UPDATE',
        entityType: 'Program',
        entityId: id,
      });
      return toProgramSummary(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw duplicateEntry('code', 'A program with this code already exists');
      }
      throw error;
    }
  },
};
