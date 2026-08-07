import { ApiErrorCode } from '@tasknest/shared';
import type { Request, Response } from 'express';

import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';
import { ok } from '../../shared/utils/http-response';

export const meController = (req: Request, res: Response): void => {
  ok(res, req.user);
};

// M18 seam: the teacher's assigned subjects for the current session, used to
// prefill the task-publish form. Returns `{ id, name, code }[]` (empty when no
// current session or no assignment).
export const meSubjectsController = async (req: Request, res: Response): Promise<void> => {
  if (req.user?.role !== 'TEACHER') {
    throw HttpError.forbidden(ApiErrorCode.FORBIDDEN, 'Teacher-only endpoint');
  }

  const rows = await prisma.teacherSubject.findMany({
    where: { teacherId: req.user.id, session: { isCurrent: true } },
    select: {
      subject: { select: { id: true, name: true, code: true } },
    },
    orderBy: { subject: { code: 'asc' } },
  });

  ok(
    res,
    rows.map((row) => row.subject),
  );
};
