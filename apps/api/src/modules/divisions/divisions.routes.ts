import { Router } from 'express';

import { validate } from '../../shared/middleware/validate';
import { createDivisionController, removeDivisionController } from './divisions.controller';
import { createDivisionSchema } from './divisions.schemas';

// Mounted under /admin: exposes /divisions (docs/API.md §10).
export const divisionsRouter = Router();

divisionsRouter.post('/divisions', validate(createDivisionSchema), createDivisionController);
divisionsRouter.delete('/divisions/:id', removeDivisionController);
