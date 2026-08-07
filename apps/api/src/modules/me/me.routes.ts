import { Router } from 'express';

import { authenticate, requireRole } from '../../shared/middleware/authenticate';
import { meController, meSubjectsController } from './me.controller';

export const meRouter = Router();

meRouter.get('/me', authenticate(), meController);
meRouter.get('/me/subjects', authenticate(), requireRole('TEACHER'), meSubjectsController);
