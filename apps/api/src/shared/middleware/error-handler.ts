import { ApiErrorCode } from '@tasknest/shared';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

import { HttpError } from '../utils/http-error';
import { fail } from '../utils/http-response';

function asMalformedBodyError(err: unknown): (SyntaxError & { status?: unknown }) | null {
  return err instanceof SyntaxError && typeof (err as { status?: unknown }).status === 'number'
    ? (err as SyntaxError & { status?: unknown })
    : null;
}

function requestIdOf(req: Request): string | undefined {
  const id = (req as Request & { id?: string | number }).id;
  return id === undefined || id === null ? undefined : String(id);
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = requestIdOf(req);

  if (err instanceof HttpError) {
    fail(res, err.statusCode, err.code, err.message, err.errors, requestId);
    return;
  }

  if (err instanceof ZodError) {
    const errors = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      code: ApiErrorCode.INVALID_FORMAT,
      message: issue.message,
    }));
    fail(res, 400, ApiErrorCode.VALIDATION_FAILED, 'Validation failed', errors, requestId);
    return;
  }

  const malformed = asMalformedBodyError(err);
  if (malformed !== null) {
    fail(
      res,
      400,
      ApiErrorCode.VALIDATION_FAILED,
      'Invalid request body',
      [{ field: 'body', code: ApiErrorCode.INVALID_FORMAT, message: malformed.message }],
      requestId,
    );
    return;
  }

  req.log.error({ err, requestId }, 'Unhandled error');
  fail(res, 500, ApiErrorCode.INTERNAL_ERROR, 'Internal server error', [], requestId);
}
