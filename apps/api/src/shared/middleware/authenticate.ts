import { ApiErrorCode } from '@tasknest/shared';
import type { NextFunction, Request, Response } from 'express';

import { prisma } from '../db';
import { HttpError } from '../utils/http-error';
import { verifyAccessToken } from '../utils/jwt';

export interface AuthenticateOptions {
  // Allow the route to be reached when a first-login password change is pending
  // (POST /auth/change-password, POST /auth/logout).
  allowPasswordChangeRequired?: boolean;
}

// Validates the Bearer JWT, loads the user and enforces account + first-login policies.
export function authenticate(
  options: AuthenticateOptions = {},
): (req: Request, res: Response, next: NextFunction) => void {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const header = req.headers.authorization;
      const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : undefined;
      if (token === undefined) {
        throw HttpError.unauthorized(ApiErrorCode.TOKEN_INVALID, 'Missing access token');
      }

      const payload = verifyAccessToken(token); // throws 401 TOKEN_EXPIRED / TOKEN_INVALID
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          status: true,
          passwordChangedAt: true,
        },
      });
      if (user === null) {
        throw HttpError.unauthorized(ApiErrorCode.TOKEN_INVALID, 'Invalid access token');
      }
      // Tokens capture the password version (epoch-second pwd claim) at issue;
      // a password change deterministically revokes every older token.
      const currentPwd =
        user.passwordChangedAt === null
          ? undefined
          : Math.floor(user.passwordChangedAt.getTime() / 1000);
      if (payload.pwd !== currentPwd) {
        throw HttpError.unauthorized(ApiErrorCode.TOKEN_EXPIRED, 'Access token expired');
      }
      if (user.status === 'DEACTIVATED') {
        throw HttpError.forbidden(ApiErrorCode.ACCOUNT_DEACTIVATED, 'Account is deactivated');
      }
      if (user.passwordChangedAt === null && !options.allowPasswordChangeRequired) {
        throw HttpError.forbidden(
          ApiErrorCode.PASSWORD_CHANGE_REQUIRED,
          'Password change required',
        );
      }

      req.user = {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        status: user.status,
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}

// Coarse role gate, applied after `authenticate`.
export function requireRole(
  ...roles: Array<'STUDENT' | 'TEACHER' | 'ADMIN'>
): (req: Request, res: Response, next: NextFunction) => void {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (req.user === undefined) {
      next(HttpError.unauthorized(ApiErrorCode.TOKEN_INVALID, 'Missing access token'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(HttpError.forbidden(ApiErrorCode.FORBIDDEN, 'Insufficient permissions'));
      return;
    }
    next();
  };
}
