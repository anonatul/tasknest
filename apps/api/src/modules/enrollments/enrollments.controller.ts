import type { Request, Response } from 'express';

import { created, ok } from '../../shared/utils/http-response';
import type {
  CreateEnrollmentInput,
  EnrollmentListQuery,
  UpdateEnrollmentInput,
} from './enrollments.schemas';
import { enrollmentsService } from './enrollments.service';

export const listEnrollmentsController = async (req: Request, res: Response): Promise<void> => {
  const data = await enrollmentsService.list(req.query as unknown as EnrollmentListQuery);
  ok(res, data, 'Enrollments listed');
};

export const createEnrollmentController = async (req: Request, res: Response): Promise<void> => {
  const enrollment = await enrollmentsService.create(
    req.user!.id,
    req.body as CreateEnrollmentInput,
  );
  created(res, enrollment, 'Enrollment created');
};

export const updateEnrollmentController = async (req: Request, res: Response): Promise<void> => {
  const enrollment = await enrollmentsService.update(
    req.user!.id,
    String(req.params.id),
    req.body as UpdateEnrollmentInput,
  );
  ok(res, enrollment, 'Enrollment updated');
};
