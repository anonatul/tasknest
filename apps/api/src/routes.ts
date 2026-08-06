import { Router } from 'express';

import { healthRouter } from './modules/health/health.routes';

export const v1Router = Router();

v1Router.use(healthRouter);
