import { ApiErrorCode } from '@tasknest/shared';
import type { NextFunction, Request, Response } from 'express';

import { HttpError } from '../utils/http-error';

export function notFound(_req: Request, _res: Response, next: NextFunction): void {
  next(new HttpError(404, ApiErrorCode.NOT_FOUND, 'Route not found'));
}
