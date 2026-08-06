import type { Request, Response } from 'express';

import { created, ok } from '../../shared/utils/http-response';
import type { CreateSemesterInput, UpdateSemesterInput } from './semesters.schemas';
import { semestersService } from './semesters.service';

export const createSemesterController = async (req: Request, res: Response): Promise<void> => {
  const semester = await semestersService.create(req.user!.id, req.body as CreateSemesterInput);
  created(res, semester, 'Semester created');
};

export const updateSemesterController = async (req: Request, res: Response): Promise<void> => {
  const semester = await semestersService.update(
    req.user!.id,
    String(req.params.id),
    req.body as UpdateSemesterInput,
  );
  ok(res, semester, 'Semester updated');
};

export const listSemesterDivisionsController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const data = await semestersService.listDivisionsBySemester(String(req.params.id));
  ok(res, data, 'Divisions listed');
};
