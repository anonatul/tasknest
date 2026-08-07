import { Router } from 'express';
import multer from 'multer';
import type { NextFunction, Request, Response } from 'express';

import { ApiErrorCode } from '@tasknest/shared';

import { authenticate, requireRole } from '../../shared/middleware/authenticate';
import { ATTACHMENT_MAX_BYTES } from '../../shared/validation/mime';
import { HttpError } from '../../shared/utils/http-error';
import {
  deleteAttachmentController,
  listAttachmentsController,
  uploadAttachmentsController,
} from './attachments.controller';

// In-memory multipart handling: multer rejects anything over the 20 MB cap so
// a >20 MB file is stopped early; the exact ≤ 20 MB rule and the magic-byte
// checks run in the validation layer.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: ATTACHMENT_MAX_BYTES },
});

// Parses both the single `file` field and the array `files[]` field.
const uploadFields = upload.fields([
  { name: 'file', maxCount: 5 },
  { name: 'files', maxCount: 5 },
]);

// Multer's middleware calls back with the error (if any) as its sole argument.
// Translate MulterError into a proper envelope; anything else flows through.
function handleMulter(_req: Request, _res: Response, next: NextFunction): (err?: unknown) => void {
  return (err?: unknown): void => {
    if (err === undefined || err === null) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(
          new HttpError(413, ApiErrorCode.TOO_LARGE, 'Attachment exceeds the 20 MB limit', [
            { field: 'file', code: ApiErrorCode.TOO_LARGE, message: 'Attachment must be ≤ 20 MB' },
          ]),
        );
        return;
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FIELD_COUNT') {
        next(
          new HttpError(400, ApiErrorCode.MAX_LENGTH, 'Unexpected or too many files', [
            { field: 'file', code: ApiErrorCode.MAX_LENGTH, message: 'Too many files' },
          ]),
        );
        return;
      }
      next(
        new HttpError(400, ApiErrorCode.VALIDATION_FAILED, 'Upload failed', [
          { field: 'file', code: ApiErrorCode.VALIDATION_FAILED, message: err.message },
        ]),
      );
      return;
    }
    next(err as Error);
  };
}

export const attachmentsRouter = Router();

attachmentsRouter.use(authenticate());

// Mounted at /tasks (see routes.ts: v1Router.use('/tasks', attachmentsRouter)).
// Full paths: POST /tasks/:id/attachments, GET /tasks/:id/attachments,
// DELETE /tasks/:id/attachments/:attachmentId.
attachmentsRouter.post(
  '/:id/attachments',
  requireRole('TEACHER'),
  (req: Request, res: Response, next: NextFunction) =>
    uploadFields(req, res, handleMulter(req, res, next)),
  uploadAttachmentsController,
);
attachmentsRouter.get('/:id/attachments', requireRole('TEACHER'), listAttachmentsController);
attachmentsRouter.delete(
  '/:id/attachments/:attachmentId',
  requireRole('TEACHER'),
  deleteAttachmentController,
);
