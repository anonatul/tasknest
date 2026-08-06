import { Router } from 'express';

import { authenticate, requireRole } from '../../shared/middleware/authenticate';
import { validate } from '../../shared/middleware/validate';
import {
  closeTaskController,
  createTaskController,
  deleteTaskController,
  getTaskController,
  getTaskProgressController,
  listTasksController,
  updateTaskController,
  updateTaskStatusController,
} from './tasks.controller';
import { createTaskSchema, updateTaskSchema, updateTaskStatusSchema } from './tasks.schemas';

// Mounted under /tasks (all routes require a valid JWT).
export const tasksRouter = Router();

tasksRouter.use(authenticate());

tasksRouter.get('/', listTasksController);
tasksRouter.post('/', requireRole('TEACHER'), validate(createTaskSchema), createTaskController);
tasksRouter.get('/:id', getTaskController);
tasksRouter.patch('/:id', requireRole('TEACHER'), validate(updateTaskSchema), updateTaskController);
tasksRouter.delete('/:id', requireRole('TEACHER'), deleteTaskController);
tasksRouter.post('/:id/close', requireRole('TEACHER'), closeTaskController);
tasksRouter.post(
  '/:id/status',
  requireRole('STUDENT'),
  validate(updateTaskStatusSchema),
  updateTaskStatusController,
);
tasksRouter.get('/:id/progress', requireRole('TEACHER'), getTaskProgressController);
