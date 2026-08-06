import { Router } from 'express';

import { authenticate } from '../../shared/middleware/authenticate';
import { meController } from './me.controller';

export const meRouter = Router();

meRouter.get('/me', authenticate(), meController);
