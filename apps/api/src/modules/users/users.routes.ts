import { Router } from 'express';

import { validate } from '../../shared/middleware/validate';
import {
  createStudentController,
  createTeacherController,
  listUsersController,
  resetPasswordController,
  updateStatusController,
} from './users.controller';
import {
  createStudentSchema,
  createTeacherSchema,
  resetPasswordSchema,
  updateStatusSchema,
} from './users.schemas';

// Mounted under /admin: exposes /users, /users/students, ....
export const usersRouter = Router();

usersRouter.get('/users', listUsersController);
usersRouter.post('/users/students', validate(createStudentSchema), createStudentController);
usersRouter.post('/users/teachers', validate(createTeacherSchema), createTeacherController);
usersRouter.patch('/users/:id/status', validate(updateStatusSchema), updateStatusController);
usersRouter.post(
  '/users/:id/reset-password',
  validate(resetPasswordSchema),
  resetPasswordController,
);
