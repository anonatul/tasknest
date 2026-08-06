import { ApiErrorCode } from '@tasknest/shared';
import { describe, expect, it } from 'vitest';

import { HttpError } from '../../src/shared/utils/http-error';

describe('HttpError', () => {
  it('notFound() sets status 404 with the NOT_FOUND code', () => {
    const error = HttpError.notFound();

    expect(error).toBeInstanceOf(Error);
    expect(error.statusCode).toBe(404);
    expect(error.code).toBe(ApiErrorCode.NOT_FOUND);
  });

  it('internal() sets status 500 with the INTERNAL_ERROR code', () => {
    const error = HttpError.internal();

    expect(error.statusCode).toBe(500);
    expect(error.code).toBe(ApiErrorCode.INTERNAL_ERROR);
  });
});

describe('ApiErrorCode enum', () => {
  it('values round-trip regardless how the shared package backings them', () => {
    expect(Object.values(ApiErrorCode)).toContain(ApiErrorCode.NOT_FOUND);
    expect(ApiErrorCode.NOT_FOUND).toBe('NOT_FOUND');
    expect(ApiErrorCode.INTERNAL_ERROR).toBe('INTERNAL_ERROR');
  });
});
