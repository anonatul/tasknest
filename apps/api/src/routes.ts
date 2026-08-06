import { Router } from 'express';

import { authRouter } from './modules/auth/auth.routes';
import { healthRouter } from './modules/health/health.routes';
import { meRouter } from './modules/me/me.routes';

export const v1Router = Router();

// Public: liveness + auth session endpoints.
v1Router.use(healthRouter);
v1Router.use('/auth', authRouter);

// Everything else requires a valid JWT.
v1Router.use(meRouter);
