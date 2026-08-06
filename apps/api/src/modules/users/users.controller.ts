import type { Request, Response } from 'express';

import { created, ok } from '../../shared/utils/http-response';
import { usersService } from './users.service';
import type {
  CreateStudentInput,
  CreateTeacherInput,
  ResetPasswordInput,
  UpdateStatusInput,
  UserListQuery,
} from './users.schemas';

export const listUsersController = async (req: Request, res: Response): Promise<void> => {
  const data = await usersService.list(req.query as unknown as UserListQuery);
  ok(res, data, 'Users listed');
};

export const createStudentController = async (req: Request, res: Response): Promise<void> => {
  const user = await usersService.createStudent(req.user!.id, req.body as CreateStudentInput);
  created(res, user, 'Student created');
};

export const createTeacherController = async (req: Request, res: Response): Promise<void> => {
  const user = await usersService.createTeacher(req.user!.id, req.body as CreateTeacherInput);
  created(res, user, 'Teacher created');
};

export const updateStatusController = async (req: Request, res: Response): Promise<void> => {
  const user = await usersService.updateStatus(
    req.user!.id,
    String(req.params.id),
    req.body as UpdateStatusInput,
  );
  ok(res, user, 'Status updated');
};

export const resetPasswordController = async (req: Request, res: Response): Promise<void> => {
  const result = await usersService.resetPassword(
    req.user!.id,
    String(req.params.id),
    req.body as ResetPasswordInput,
  );
  ok(res, undefined, result.message);
};
