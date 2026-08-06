import type { Request, Response } from 'express';

import { ok } from '../../shared/utils/http-response';

export const meController = (req: Request, res: Response): void => {
  ok(res, req.user);
};
