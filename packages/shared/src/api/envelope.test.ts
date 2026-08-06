import { describe, it, expect } from 'vitest';
import { isApiSuccess, isApiFailure } from './envelope';
import { isApiErrorCode, ApiErrorCode } from './errors';
import { API_VERSION, API_BASE_PATH } from './constants';

describe('isApiSuccess', () => {
  it('returns true for a success envelope', () => {
    expect(isApiSuccess({ success: true, message: 'ok' })).toBe(true);
  });

  it('returns false for a failure envelope', () => {
    expect(isApiSuccess({ success: false, message: 'nope' })).toBe(false);
  });
});

describe('isApiFailure', () => {
  it('returns true for a failure envelope', () => {
    expect(
      isApiFailure({
        success: false,
        message: 'nope',
        errors: [{ field: 'name', code: 'REQUIRED', message: 'Name is required' }],
      }),
    ).toBe(true);
  });

  it('returns false for a success envelope', () => {
    expect(isApiFailure({ success: true, message: 'ok', data: { id: 1 } })).toBe(false);
  });
});

describe('isApiErrorCode', () => {
  it('returns true for a known code', () => {
    expect(isApiErrorCode(ApiErrorCode.REQUIRED)).toBe(true);
  });

  it('returns false for an unknown code', () => {
    expect(isApiErrorCode('UNKNOWN_CODE')).toBe(false);
  });
});

describe('API constants', () => {
  it('exposes v1 as the API version', () => {
    expect(API_VERSION).toBe('v1');
  });

  it('builds the base path from the API version', () => {
    expect(API_BASE_PATH).toBe('/api/v1');
  });
});
