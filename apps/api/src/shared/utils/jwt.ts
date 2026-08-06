import jwt from 'jsonwebtoken';

import { config } from '../../config';
import { HttpError } from '../utils/http-error';
import { ApiErrorCode } from '@tasknest/shared';

export interface AccessTokenPayload {
  sub: string;
  iat: number;
  // Epoch seconds of passwordChangedAt captured at issue; verify compares it to
  // the DB so a password change deterministically revokes older tokens.
  pwd?: number;
}

export function signAccessToken(userId: string, passwordChangedAt: Date | null): string {
  return jwt.sign(
    {
      pwd: passwordChangedAt === null ? undefined : Math.floor(passwordChangedAt.getTime() / 1000),
    },
    config.JWT_SECRET,
    {
      subject: userId,
      expiresIn: config.JWT_ACCESS_TTL_SECONDS,
      algorithm: 'HS256',
    },
  );
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const payload = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] });
    if (typeof payload === 'string' || typeof payload.sub !== 'string') {
      throw HttpError.unauthorized(ApiErrorCode.TOKEN_INVALID, 'Invalid access token');
    }
    const pwd = typeof payload.pwd === 'number' ? payload.pwd : undefined;
    return { sub: payload.sub, iat: payload.iat ?? Math.floor(Date.now() / 1000), pwd };
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw HttpError.unauthorized(ApiErrorCode.TOKEN_EXPIRED, 'Access token expired');
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw HttpError.unauthorized(ApiErrorCode.TOKEN_INVALID, 'Invalid access token');
    }
    throw error;
  }
}
