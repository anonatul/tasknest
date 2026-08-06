import type { Request, Response } from 'express';

import { created, noContent, ok } from '../../shared/utils/http-response';
import type { CreateSubjectInput, SubjectListQuery, UpdateSubjectInput } from './subjects.schemas';
import { subjectsService } from './subjects.service';

export const listSubjectsController = async (req: Request, res: Response): Promise<void> => {
  const data = await subjectsService.list(req.query as unknown as SubjectListQuery);
  ok(res, data, 'Subjects listed');
};

export const listSubjectTeachersController = async (req: Request, res: Response): Promise<void> => {
  const data = await subjectsService.listTeachers(String(req.params.id));
  ok(res, data, 'Teachers listed');
};

export const createSubjectController = async (req: Request, res: Response): Promise<void> => {
  const subject = await subjectsService.create(req.user!.id, req.body as CreateSubjectInput);
  created(res, subject, 'Subject created');
};

export const updateSubjectController = async (req: Request, res: Response): Promise<void> => {
  const subject = await subjectsService.update(
    req.user!.id,
    String(req.params.id),
    req.body as UpdateSubjectInput,
  );
  ok(res, subject, 'Subject updated');
};

export const removeSubjectController = async (req: Request, res: Response): Promise<void> => {
  await subjectsService.remove(req.user!.id, String(req.params.id));
  noContent(res);
};
