import { Router } from 'express';

import { authenticate, requireRole } from '../../shared/middleware/authenticate';
import { calendarController, dashboardController } from './dashboard.controller';

// Mounted under /dashboard (all routes require a valid JWT + STUDENT role).
export const dashboardRouter = Router();
export const calendarRouter = Router();

dashboardRouter.use(authenticate());
calendarRouter.use(authenticate());

dashboardRouter.get('/', requireRole('STUDENT'), dashboardController);
calendarRouter.get('/', requireRole('STUDENT'), calendarController);
