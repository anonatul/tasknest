import { describe, expect, it } from 'vitest';

import { hashPassword, verifyPassword } from '../../src/shared/utils/password';
import { generateRefreshToken, hashRefreshToken } from '../../src/shared/utils/refresh-token';

describe('password (argon2id)', () => {
  it('hashes with the argon2id format and verifies the plaintext', async () => {
    const hash = await hashPassword('S3curePass!1');

    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'S3curePass!1')).toBe(true);
    expect(await verifyPassword(hash, 'WrongPass!1')).toBe(false);
  });

  it('rejects a malformed legacy/plain hash gracefully', async () => {
    expect(await verifyPassword('not-a-valid-argon2-hash', 'whatever')).toBe(false);
  });
});

describe('refresh token util', () => {
  it('produces distinct tokens and stable hashes', () => {
    const a = generateRefreshToken();
    expect(a).toBeTruthy();
    expect(a).not.toBe(generateRefreshToken());
    expect(hashRefreshToken(a)).toBe(hashRefreshToken(a));
    expect(hashRefreshToken(a)).not.toBe(hashRefreshToken(generateRefreshToken()));
  });
});
