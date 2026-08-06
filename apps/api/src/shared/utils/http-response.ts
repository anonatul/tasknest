import type { Response } from 'express';
import type { ApiErrorCode, ApiFieldError, ApiFailure, ApiResponse } from '@tasknest/shared';

export function ok<T>(res: Response, data?: T, message = 'ok'): void {
  res.status(200).json({ success: true, message, data } satisfies ApiResponse<T>);
}

export function created<T>(res: Response, data?: T, message = 'Created'): void {
  res.status(201).json({ success: true, message, data } satisfies ApiResponse<T>);
}

export function noContent(res: Response): void {
  res.status(204).end();
}

export function fail(
  res: Response,
  statusCode: number,
  code: ApiErrorCode,
  message: string,
  errors: ApiFieldError[] = [],
  requestId?: string,
): void {
  const body: ApiFailure = { success: false, message, code, errors };
  if (requestId !== undefined) {
    body.requestId = requestId;
  }
  res.status(statusCode).json(body satisfies ApiFailure);
}
