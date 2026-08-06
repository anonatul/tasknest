import { Router } from 'express';

import { validate } from '../../shared/middleware/validate';
import {
  createSemesterController,
  listSemesterDivisionsController,
  updateSemesterController,
} from './semesters.controller';
import { createSemesterSchema, updateSemesterSchema } from './semesters.schemas';

// Mounted under /admin: exposes /semesters (docs/API.md §10).
export const semestersRouter = Router();

semestersRouter.post('/semesters', validate(createSemesterSchema), createSemesterController);
semestersRouter.patch('/semesters/:id', validate(updateSemesterSchema), updateSemesterController);
semestersRouter.get('/semesters/:id/divisions', listSemesterDivisionsController);
