import type { Request, Response } from 'express';

import { created, noContent } from '../../shared/utils/http-response';
import type { CreateDivisionInput } from './divisions.schemas';
import { divisionsService } from './divisions.service';

export const createDivisionController = async (req: Request, res: Response): Promise<void> => {
  const division = await divisionsService.create(req.user!.id, req.body as CreateDivisionInput);
  created(res, division, 'Division created');
};

export const removeDivisionController = async (req: Request, res: Response): Promise<void> => {
  await divisionsService.remove(req.user!.id, String(req.params.id));
  noContent(res);
};
