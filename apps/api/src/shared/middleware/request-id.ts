import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

// pino-http assigns `req.id` for logged requests, but requests that fail in the
// body parser run before it. This middleware gives every request an id so
// failure envelopes and error logs are always traceable.
export function requestId(req: Request, _res: Response, next: NextFunction): void {
  req.id = String((req as Request & { id?: string | number }).id ?? randomUUID());
  next();
}
