import { ApiErrorCode } from '@tasknest/shared';
import { Prisma } from '@prisma/client';

import { HttpError } from '../../shared/utils/http-error';

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

export function duplicateEntry(field: string, message: string): HttpError {
  return new HttpError(409, ApiErrorCode.DUPLICATE_ENTRY, message, [
    { field, code: ApiErrorCode.DUPLICATE_ENTRY, message },
  ]);
}

export function conflict(field: string, message: string): HttpError {
  return new HttpError(409, ApiErrorCode.CONFLICT, message, [
    { field, code: ApiErrorCode.CONFLICT, message },
  ]);
}

export function invalidScope(field: string, message: string): HttpError {
  return new HttpError(403, ApiErrorCode.INVALID_SCOPE, message, [
    { field, code: ApiErrorCode.INVALID_SCOPE, message },
  ]);
}
