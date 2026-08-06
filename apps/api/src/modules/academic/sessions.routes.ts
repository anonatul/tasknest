import { Router } from 'express';

import { validate } from '../../shared/middleware/validate';
import {
  activateSessionController,
  createSessionController,
  listSessionsController,
  updateSessionController,
} from './sessions.controller';
import { createSessionSchema, updateSessionSchema } from './sessions.schemas';

// Mounted under /admin: exposes /sessions (docs/API.md §10).
export const sessionsRouter = Router();

sessionsRouter.get('/sessions', listSessionsController);
sessionsRouter.post('/sessions', validate(createSessionSchema), createSessionController);
sessionsRouter.patch('/sessions/:id', validate(updateSessionSchema), updateSessionController);
sessionsRouter.post('/sessions/:id/activate', activateSessionController);
