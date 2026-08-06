import type { Request, Response } from 'express';

import { created, ok } from '../../shared/utils/http-response';
import { programsService } from './programs.service';
import type { CreateProgramInput, UpdateProgramInput } from './programs.schemas';

export const listProgramsController = async (_req: Request, res: Response): Promise<void> => {
  const data = await programsService.list();
  ok(res, data, 'Programs listed');
};

export const listProgramSemestersController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const data = await programsService.listSemestersByProgram(String(req.params.id));
  ok(res, data, 'Semesters listed');
};

export const createProgramController = async (req: Request, res: Response): Promise<void> => {
  const program = await programsService.create(req.user!.id, req.body as CreateProgramInput);
  created(res, program, 'Program created');
};

export const updateProgramController = async (req: Request, res: Response): Promise<void> => {
  const program = await programsService.update(
    req.user!.id,
    String(req.params.id),
    req.body as UpdateProgramInput,
  );
  ok(res, program, 'Program updated');
};
