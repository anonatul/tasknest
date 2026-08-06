import { Router } from 'express';

import { validate } from '../../shared/middleware/validate';
import {
  createEnrollmentController,
  listEnrollmentsController,
  updateEnrollmentController,
} from './enrollments.controller';
import { createEnrollmentSchema, updateEnrollmentSchema } from './enrollments.schemas';

// Mounted under /admin: exposes /enrollments (docs/API.md §10).
export const enrollmentsRouter = Router();

enrollmentsRouter.get('/enrollments', listEnrollmentsController);
enrollmentsRouter.post(
  '/enrollments',
  validate(createEnrollmentSchema),
  createEnrollmentController,
);
enrollmentsRouter.patch(
  '/enrollments/:id',
  validate(updateEnrollmentSchema),
  updateEnrollmentController,
);
