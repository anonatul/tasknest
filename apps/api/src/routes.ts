import { Router } from 'express';

import { authenticate, requireRole } from './shared/middleware/authenticate';
import { authRouter } from './modules/auth/auth.routes';
import { healthRouter } from './modules/health/health.routes';
import { meRouter } from './modules/me/me.routes';
import { usersRouter } from './modules/users/users.routes';
import { tasksRouter } from './modules/tasks/tasks.routes';

export const v1Router = Router();

// Public: liveness + auth session endpoints.
v1Router.use(healthRouter);
v1Router.use('/auth', authRouter);

// Everything else requires a valid JWT.
v1Router.use(meRouter);

// Admin-only surface.
v1Router.use('/admin', authenticate(), requireRole('ADMIN'), usersRouter);

// M7 — task management (teacher publish + student state).
v1Router.use('/tasks', tasksRouter);
