import type { Request, Response } from 'express';

import { created, noContent, ok } from '../../shared/utils/http-response';
import type {
  CreateTaskInput,
  TaskListQuery,
  UpdateTaskInput,
  UpdateTaskStatusInput,
} from './tasks.schemas';
import { tasksService } from './tasks.service';

export const listTasksController = async (req: Request, res: Response): Promise<void> => {
  const data = await tasksService.list(req.user!, req.query as unknown as TaskListQuery);
  ok(res, data, 'Tasks listed');
};

export const createTaskController = async (req: Request, res: Response): Promise<void> => {
  const task = await tasksService.create(req.user!.id, req.body as CreateTaskInput);
  created(res, task, 'Task published');
};

export const getTaskController = async (req: Request, res: Response): Promise<void> => {
  const task = await tasksService.getById(req.user!, String(req.params.id));
  ok(res, task, 'Task fetched');
};

export const updateTaskController = async (req: Request, res: Response): Promise<void> => {
  const task = await tasksService.update(
    req.user!.id,
    String(req.params.id),
    req.body as UpdateTaskInput,
  );
  ok(res, task, 'Task updated');
};

export const deleteTaskController = async (req: Request, res: Response): Promise<void> => {
  await tasksService.remove(req.user!.id, String(req.params.id));
  noContent(res);
};

export const closeTaskController = async (req: Request, res: Response): Promise<void> => {
  const result = await tasksService.close(req.user!.id, String(req.params.id));
  ok(res, result, 'Task closed');
};

export const updateTaskStatusController = async (req: Request, res: Response): Promise<void> => {
  const result = await tasksService.updateStatus(
    req.user!.id,
    String(req.params.id),
    req.body as UpdateTaskStatusInput,
  );
  ok(res, result, 'Status updated');
};

export const getTaskProgressController = async (req: Request, res: Response): Promise<void> => {
  const matrix = await tasksService.progress(req.user!.id, String(req.params.id));
  ok(res, matrix, 'Progress fetched');
};
