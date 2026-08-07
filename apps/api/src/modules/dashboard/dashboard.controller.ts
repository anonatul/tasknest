import type { Request, Response } from 'express';

import { ok } from '../../shared/utils/http-response';
import { calendarQuerySchema } from './dashboard.schemas';
import { dashboardService } from './dashboard.service';

// GET /dashboard — STUDENT (route-gated).
export const dashboardController = async (req: Request, res: Response): Promise<void> => {
  const data = await dashboardService.summary(req.user!.id);
  ok(res, data, 'Dashboard loaded');
};

// GET /calendar?year&month — STUDENT (route-gated). Invalid/absent params throw
// a ZodError handled as 400 VALIDATION_FAILED.
export const calendarController = async (req: Request, res: Response): Promise<void> => {
  const { year, month } = calendarQuerySchema.parse(req.query);
  const data = await dashboardService.calendar(req.user!.id, year, month);
  ok(res, data, 'Calendar fetched');
};
