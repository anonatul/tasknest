import { Router } from 'express';

import { validate } from '../../shared/middleware/validate';
import { authenticate } from '../../shared/middleware/authenticate';
import {
  loginRateLimiterPerEmail,
  loginRateLimiterPerIp,
} from '../../shared/middleware/rate-limiter';
import {
  changePasswordController,
  loginController,
  logoutController,
  refreshController,
} from './auth.controller';
import { changePasswordSchema, loginSchema, logoutSchema, refreshSchema } from './auth.schemas';

export const authRouter = Router();

authRouter.post(
  '/login',
  loginRateLimiterPerIp,
  loginRateLimiterPerEmail,
  validate(loginSchema),
  loginController,
);
authRouter.post('/refresh', validate(refreshSchema), refreshController);
authRouter.post(
  '/logout',
  authenticate({ allowPasswordChangeRequired: true }),
  validate(logoutSchema),
  logoutController,
);
authRouter.post(
  '/change-password',
  authenticate({ allowPasswordChangeRequired: true }),
  validate(changePasswordSchema),
  changePasswordController,
);
