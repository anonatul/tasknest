import type { Request, Response } from 'express';

import { created, noContent } from '../../shared/utils/http-response';
import type { CreateTeacherSubjectInput } from './teacher-subjects.schemas';
import { teacherSubjectsService } from './teacher-subjects.service';

export const createTeacherSubjectController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const assignment = await teacherSubjectsService.create(
    req.user!.id,
    req.body as CreateTeacherSubjectInput,
  );
  created(res, assignment, 'Teacher-subject assignment created');
};

export const removeTeacherSubjectController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  await teacherSubjectsService.remove(req.user!.id, String(req.params.id));
  noContent(res);
};
