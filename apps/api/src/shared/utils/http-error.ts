import { ApiErrorCode } from '@tasknest/shared';
import type { ApiFieldError } from '@tasknest/shared';

export class HttpError extends Error {
  readonly statusCode: number;
  readonly code: ApiErrorCode;
  readonly errors?: ApiFieldError[];

  constructor(statusCode: number, code: ApiErrorCode, message: string, errors?: ApiFieldError[]) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
    this.errors = errors;
  }

  static notFound(message = 'Not found'): HttpError {
    return new HttpError(404, ApiErrorCode.NOT_FOUND, message);
  }

  static unauthorized(code: ApiErrorCode, message: string): HttpError {
    return new HttpError(401, code, message);
  }

  static forbidden(code: ApiErrorCode, message: string): HttpError {
    return new HttpError(403, code, message);
  }

  static tooManyRequests(message = 'Too many requests'): HttpError {
    return new HttpError(429, ApiErrorCode.RATE_LIMITED, message);
  }

  static internal(message = 'Internal server error'): HttpError {
    return new HttpError(500, ApiErrorCode.INTERNAL_ERROR, message);
  }
}
