import type { Request, Response } from 'express';

import { created, noContent, ok } from '../../shared/utils/http-response';
import type { AttachmentLike } from '../../shared/validation/mime';
import { attachmentsService } from './attachments.service';

// Multer "fields" produces req.files = { [fieldname]: File[] }. We accept both
// the single `file` field and the array `files[]`, flattened in order.
function filesOf(req: Request): AttachmentLike[] {
  const bag = req.files as Record<string, AttachmentLike[]> | undefined;
  if (bag === undefined) return [];
  const single = bag['file'] ?? [];
  const many = bag['files'] ?? [];
  return [...single, ...many];
}

export const uploadAttachmentsController = async (req: Request, res: Response): Promise<void> => {
  const result = await attachmentsService.upload(req.user!.id, String(req.params.id), filesOf(req));
  created(res, result, 'Attachment uploaded');
};

export const listAttachmentsController = async (req: Request, res: Response): Promise<void> => {
  const result = await attachmentsService.list(req.user!.id, String(req.params.id));
  ok(res, result, 'Attachments listed');
};

export const deleteAttachmentController = async (req: Request, res: Response): Promise<void> => {
  await attachmentsService.remove(
    req.user!.id,
    String(req.params.id),
    String(req.params.attachmentId),
  );
  noContent(res);
};
