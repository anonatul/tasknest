import { Router } from 'express';

import { validate } from '../../shared/middleware/validate';
import {
  createTeacherSubjectController,
  removeTeacherSubjectController,
} from './teacher-subjects.controller';
import { createTeacherSubjectSchema } from './teacher-subjects.schemas';

// Mounted under /admin: exposes /teacher-subjects (docs/API.md §10).
export const teacherSubjectsRouter = Router();

teacherSubjectsRouter.post(
  '/teacher-subjects',
  validate(createTeacherSubjectSchema),
  createTeacherSubjectController,
);
teacherSubjectsRouter.delete('/teacher-subjects/:id', removeTeacherSubjectController);
