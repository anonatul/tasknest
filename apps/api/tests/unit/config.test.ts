import { describe, expect, it } from 'vitest';

import { buildConfig } from '../../src/config';

describe('buildConfig', () => {
  it('applies defaults when env is empty', () => {
    expect(buildConfig({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      LOG_LEVEL: 'info',
      DATABASE_URL: undefined,
      JWT_SECRET: 'tasknest-dev-insecure-secret-please-change',
      JWT_ACCESS_TTL_SECONDS: 900,
      JWT_REFRESH_TTL_DAYS: 30,
      LOGIN_RATE_LIMIT_PER_IP: 5,
      LOGIN_RATE_LIMIT_PER_EMAIL: 10,
      LOGIN_RATE_LIMIT_WINDOW_SECONDS: 60,
    });
  });

  it('coerces PORT from a string', () => {
    expect(buildConfig({ PORT: '8080' }).PORT).toBe(8080);
  });

  it('throws on an invalid PORT', () => {
    expect(() => buildConfig({ PORT: 'not-a-number' })).toThrow();
  });

  it('throws on an invalid NODE_ENV', () => {
    expect(() => buildConfig({ NODE_ENV: 'staging' })).toThrow();
  });

  it('accepts a valid LOG_LEVEL', () => {
    expect(buildConfig({ LOG_LEVEL: 'debug' }).LOG_LEVEL).toBe('debug');
  });

  it('rejects a production boot without a real JWT_SECRET', () => {
    expect(() => buildConfig({ NODE_ENV: 'production' })).toThrow();
  });

  it('allows an explicit JWT_SECRET in production', () => {
    expect(buildConfig({ NODE_ENV: 'production', JWT_SECRET: 'a'.repeat(32) }).NODE_ENV).toBe(
      'production',
    );
  });
});
