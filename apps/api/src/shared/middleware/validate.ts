import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';

// Parses req.body against a zod schema; a failed parse throws ZodError, which
// the central error handler turns into a 400 envelope.
export function validate<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    req.body = schema.parse(req.body);
    next();
  };
}
