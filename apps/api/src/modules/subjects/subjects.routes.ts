import { Router } from 'express';

import { validate } from '../../shared/middleware/validate';
import {
  createSubjectController,
  listSubjectTeachersController,
  listSubjectsController,
  removeSubjectController,
  updateSubjectController,
} from './subjects.controller';
import { createSubjectSchema, updateSubjectSchema } from './subjects.schemas';

// Mounted under /admin: exposes /subjects (docs/API.md §10).
export const subjectsRouter = Router();

subjectsRouter.get('/subjects', listSubjectsController);
subjectsRouter.post('/subjects', validate(createSubjectSchema), createSubjectController);
subjectsRouter.get('/subjects/:id/teachers', listSubjectTeachersController);
subjectsRouter.patch('/subjects/:id', validate(updateSubjectSchema), updateSubjectController);
subjectsRouter.delete('/subjects/:id', removeSubjectController);
