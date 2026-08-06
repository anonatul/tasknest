import { Router } from 'express';

import { validate } from '../../shared/middleware/validate';
import {
  createProgramController,
  listProgramSemestersController,
  listProgramsController,
  updateProgramController,
} from './programs.controller';
import { createProgramSchema, updateProgramSchema } from './programs.schemas';

// Mounted under /admin: exposes /programs (docs/API.md §10).
export const programsRouter = Router();

programsRouter.get('/programs', listProgramsController);
programsRouter.post('/programs', validate(createProgramSchema), createProgramController);
programsRouter.get('/programs/:id/semesters', listProgramSemestersController);
programsRouter.patch('/programs/:id', validate(updateProgramSchema), updateProgramController);
