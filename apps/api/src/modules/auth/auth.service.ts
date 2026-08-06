import { ApiErrorCode } from '@tasknest/shared';
import type { AuthUser, LoginResponse } from '@tasknest/shared';

import { config } from '../../config';
import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';
import { signAccessToken } from '../../shared/utils/jwt';
import { hashPassword, verifyPassword } from '../../shared/utils/password';
import {
  consumeRefreshToken,
  generateRefreshToken,
  hashRefreshToken,
  persistRefreshToken,
  refreshTokenExpiry,
  revokeAllUserTokens,
} from '../../shared/utils/refresh-token';
import type { ChangePasswordInput, LoginInput } from './auth.schemas';

function toAuthUser(user: {
  id: string;
  email: string;
  fullName: string;
  role: AuthUser['role'];
  status: AuthUser['status'];
}): AuthUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    status: user.status,
  };
}

export async function issueTokenPair(userId: string, deviceInfo?: string): Promise<LoginResponse> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      status: true,
      passwordChangedAt: true,
    },
  });

  const refreshToken = generateRefreshToken();
  await persistRefreshToken({
    userId,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt: refreshTokenExpiry(),
    deviceInfo,
  });

  return {
    accessToken: signAccessToken(userId, user.passwordChangedAt),
    refreshToken,
    expiresIn: config.JWT_ACCESS_TTL_SECONDS,
    user: toAuthUser(user),
  };
}

export const authService = {
  async login(input: LoginInput, deviceInfo?: string): Promise<LoginResponse> {
    const user = await prisma.user.findUnique({
      where: { email: input.email },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        passwordHash: true,
        passwordChangedAt: true,
      },
    });

    // Same error for unknown email and wrong password — no account enumeration.
    if (user === null || !(await verifyPassword(user.passwordHash, input.password))) {
      throw HttpError.unauthorized(ApiErrorCode.INVALID_CREDENTIALS, 'Invalid credentials');
    }

    if (user.status === 'DEACTIVATED') {
      throw HttpError.forbidden(ApiErrorCode.ACCOUNT_DEACTIVATED, 'Account is deactivated');
    }
    if (user.passwordChangedAt === null) {
      throw HttpError.forbidden(ApiErrorCode.PASSWORD_CHANGE_REQUIRED, 'Password change required');
    }

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return issueTokenPair(user.id, deviceInfo);
  },

  async refresh(refreshToken: string): Promise<LoginResponse> {
    const userId = await consumeRefreshToken(refreshToken);
    return issueTokenPair(userId);
  },

  async logout(refreshToken: string): Promise<void> {
    const record = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashRefreshToken(refreshToken) },
    });
    if (record !== null && record.revokedAt === null) {
      await prisma.refreshToken.update({
        where: { id: record.id },
        data: { revokedAt: new Date() },
      });
    }
  },

  async changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true, passwordChangedAt: true },
    });
    if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
      throw HttpError.unauthorized(
        ApiErrorCode.INVALID_CREDENTIALS,
        'Current password is incorrect',
      );
    }

    // The access-token pwd claim is second-granular; bump to a distinct second
    // so even a same-second reset revokes all prior tokens.
    const prevSecond =
      user.passwordChangedAt === null ? 0 : Math.floor(user.passwordChangedAt.getTime() / 1000);
    const now = Date.now();
    const changedAt = new Date(Math.max(now, (prevSecond + 1) * 1000));

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await hashPassword(input.newPassword), passwordChangedAt: changedAt },
    });
    await revokeAllUserTokens(userId);
  },
};
