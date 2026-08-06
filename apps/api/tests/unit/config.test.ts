import { describe, expect, it } from 'vitest';

import { buildConfig } from '../../src/config';

describe('buildConfig', () => {
  it('applies defaults when env is empty', () => {
    expect(buildConfig({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      LOG_LEVEL: 'info',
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
});
