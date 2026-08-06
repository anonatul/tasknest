import { createHash, randomBytes } from 'node:crypto';

import { config } from '../../config';
import { prisma } from '../db';
import { HttpError } from '../utils/http-error';
import { ApiErrorCode } from '@tasknest/shared';

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function generateRefreshToken(): string {
  return randomBytes(48).toString('base64url');
}

export function hashRefreshToken(token: string): string {
  return sha256(token);
}

export interface RefreshSession {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  deviceInfo?: string;
}

export async function persistRefreshToken(session: RefreshSession): Promise<void> {
  await prisma.refreshToken.create({
    data: {
      userId: session.userId,
      tokenHash: session.tokenHash,
      expiresAt: session.expiresAt,
      deviceInfo: session.deviceInfo,
    },
  });
}

// Verifies a raw refresh token and returns its userId. On reuse of a revoked,
// expired or orphaned token the user's entire session chain is revoked.
export async function consumeRefreshToken(token: string): Promise<string> {
  const tokenHash = hashRefreshToken(token);
  const record = await prisma.refreshToken.findUnique({ where: { tokenHash } });

  if (record === null) {
    throw HttpError.unauthorized(ApiErrorCode.INVALID_REFRESH_TOKEN, 'Invalid refresh token');
  }
  if (record.revokedAt !== null) {
    // Reuse of a rotated/revoked key — likely theft; kill the whole chain.
    await prisma.refreshToken.updateMany({
      where: { userId: record.userId },
      data: { revokedAt: new Date() },
    });
    throw HttpError.unauthorized(ApiErrorCode.INVALID_REFRESH_TOKEN, 'Invalid refresh token');
  }
  if (record.expiresAt.getTime() < Date.now()) {
    throw HttpError.unauthorized(ApiErrorCode.INVALID_REFRESH_TOKEN, 'Invalid refresh token');
  }

  await prisma.refreshToken.update({ where: { id: record.id }, data: { revokedAt: new Date() } });
  return record.userId;
}

export async function revokeAllUserTokens(userId: string): Promise<void> {
  await prisma.refreshToken.updateMany({ where: { userId }, data: { revokedAt: new Date() } });
}

export function refreshTokenExpiry(): Date {
  return new Date(Date.now() + config.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);
}
