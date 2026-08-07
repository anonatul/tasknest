import { Router } from 'express';

import { authenticate, requireRole } from '../../shared/middleware/authenticate';
import { ok } from '../../shared/utils/http-response';
import * as analyticsService from './analytics.service';

// Mounted under /analytics (all routes require a valid JWT + ADMIN role).
export const analyticsRouter = Router();

analyticsRouter.use(authenticate());
analyticsRouter.use(requireRole('ADMIN'));

// GET /analytics — one-shot combined ops review.
analyticsRouter.get('/', async (_req, res) => {
  ok(res, await analyticsService.summary(), 'Analytics summary loaded');
});

// GET /analytics/summary — entity totals + task lifecycle split.
analyticsRouter.get('/summary', async (_req, res) => {
  ok(res, await analyticsService.totals(), 'Analytics totals loaded');
});

// GET /analytics/tasks/by-type — zero-filled task-type distribution.
analyticsRouter.get('/tasks/by-type', async (_req, res) => {
  ok(res, await analyticsService.tasksByType(), 'Task type breakdown loaded');
});

// GET /analytics/tasks/by-subject — task volume + completion per subject.
analyticsRouter.get('/tasks/by-subject', async (_req, res) => {
  ok(res, await analyticsService.tasksBySubject(), 'Subject breakdown loaded');
});

// GET /analytics/completion — student progress distribution.
analyticsRouter.get('/completion', async (_req, res) => {
  ok(res, await analyticsService.completion(), 'Completion breakdown loaded');
});
