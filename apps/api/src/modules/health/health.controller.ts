import type { Request, Response } from 'express';

import { ok } from '../../shared/utils/http-response';
import { healthService } from './health.service';

export const healthController = async (_req: Request, res: Response): Promise<void> => {
  ok(res, healthService.getHealth());
};
