import { ApiErrorCode } from '@tasknest/shared';
import type {
  AttachmentListResult,
  AttachmentSummary,
  DeleteResult,
  UploadedAttachmentResult,
} from '@tasknest/shared';
import type { Prisma } from '@prisma/client';

import { prisma } from '../../shared/db';
import { getStorage } from '../../shared/storage/cloud';
import { HttpError } from '../../shared/utils/http-error';
import {
  ATTACHMENT_MAX_PER_REQUEST,
  ATTACHMENT_MAX_PER_TASK,
  assertAllowedFile,
  type AttachmentLike,
} from '../../shared/validation/mime';
import { writeAttachmentAudit } from './attachments.audit';

const storage = () => getStorage();

const attachmentSummarySelect = {
  id: true,
  cloudinaryPublicId: true,
  url: true,
  mimeType: true,
  sizeBytes: true,
  createdAt: true,
} satisfies Prisma.TaskAttachmentSelect;

type AttachmentRow = Prisma.TaskAttachmentGetPayload<{
  select: typeof attachmentSummarySelect;
}>;

function toSummary(row: AttachmentRow): AttachmentSummary {
  return {
    id: row.id,
    url: row.url,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt.toISOString(),
  };
}

// Team ownership guard for the task; publicly 404 for unknown, 403 for owner
// mismatched (the upload surface distinguishes the two on purpose).
async function assertOwnedTask(teacherId: string, taskId: string): Promise<void> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { id: true, teacherId: true },
  });
  if (task === null) {
    throw HttpError.notFound('Task not found');
  }
  if (task.teacherId !== teacherId) {
    throw HttpError.forbidden(ApiErrorCode.FORBIDDEN, 'You are not the owner of this task');
  }
}

// Opacity helper for DELETE: resolves an attachment under `taskId`. Foreign
// owners, foreign tasks, and unknown ids all collapse to 404 — nothing leaks.
async function loadOwnedAttachment(
  teacherId: string,
  taskId: string,
  attachmentId: string,
): Promise<AttachmentRow> {
  const attachment = await prisma.taskAttachment.findFirst({
    where: { id: attachmentId, taskId },
    select: { ...attachmentSummarySelect, task: { select: { teacherId: true } } },
  });
  if (attachment === null || attachment.task.teacherId !== teacherId) {
    throw HttpError.notFound('Attachment not found');
  }
  const { task: _task, ...row } = attachment;
  return row as AttachmentRow;
}

async function destroyQuietly(publicId: string): Promise<void> {
  try {
    await storage().destroy(publicId);
  } catch {
    // Remote-object removal is best-effort; a failed remote purge must never
    // fail the attachment lifecycle (the row is already gone).
  }
}

export const attachmentsService = {
  // POST /tasks/:id/attachments — TEACHER owner only.
  // Accepts a single `file` field or an array `files[]`; combined count must
  // stay ≤ 5 per request AND the task may never exceed 5 total.
  async upload(
    teacherId: string,
    taskId: string,
    files: AttachmentLike[],
  ): Promise<UploadedAttachmentResult> {
    if (files.length === 0) {
      throw new HttpError(400, ApiErrorCode.REQUIRED, 'A multipart "file" field is required', [
        {
          field: 'file',
          code: ApiErrorCode.REQUIRED,
          message: 'A multipart "file" field is required',
        },
      ]);
    }
    if (files.length > ATTACHMENT_MAX_PER_REQUEST) {
      throw tooMany(`${ATTACHMENT_MAX_PER_REQUEST} files per request is the limit`);
    }

    await assertOwnedTask(teacherId, taskId);

    const existing = await prisma.taskAttachment.count({ where: { taskId } });
    if (existing + files.length > ATTACHMENT_MAX_PER_TASK) {
      throw tooMany(`A task may have at most ${ATTACHMENT_MAX_PER_TASK} attachments`);
    }

    // Validate every file fully BEFORE any side effect, so a mixed batch leaves
    // the task untouched on failure.
    const validated: Array<{ file: AttachmentLike; mime: string }> = files.map((file) => ({
      file,
      mime: assertAllowedFile(file),
    }));

    const rows: AttachmentRow[] = [];
    for (const { file, mime } of validated) {
      const uploaded = await storage().upload({
        buffer: file.buffer,
        fileName: `${taskId}-${file.originalname}`,
        mimeType: mime,
      });
      const row = await prisma.taskAttachment.create({
        data: {
          taskId,
          cloudinaryPublicId: uploaded.publicId,
          url: uploaded.url,
          mimeType: mime,
          sizeBytes: file.buffer.length,
        },
        select: attachmentSummarySelect,
      });
      rows.push(row);
      await writeAttachmentAudit({
        actorId: teacherId,
        action: 'CREATE',
        entityId: row.id,
        metadata: { taskId, sizeBytes: row.sizeBytes, mimeType: row.mimeType },
      });
    }

    const summaries = rows.map(toSummary);
    if (summaries.length === 1) {
      return { attachment: summaries[0]! };
    }
    return { attachments: summaries };
  },

  // GET /tasks/:id/attachments — owner only.
  async list(teacherId: string, taskId: string): Promise<AttachmentListResult> {
    await assertOwnedTask(teacherId, taskId);
    const rows = await prisma.taskAttachment.findMany({
      where: { taskId },
      select: attachmentSummarySelect,
      orderBy: { createdAt: 'asc' },
    });
    return { attachments: rows.map(toSummary) };
  },

  // DELETE /tasks/:id/attachments/:attachmentId — owner only (foreign/unknown →
  // 404). Removes the row, audits, then purges the remote object; the remote
  // purge is best-effort and never fails the 204.
  async remove(teacherId: string, taskId: string, attachmentId: string): Promise<DeleteResult> {
    const existing = await loadOwnedAttachment(teacherId, taskId, attachmentId);
    await prisma.taskAttachment.delete({ where: { id: existing.id } });
    await writeAttachmentAudit({
      actorId: teacherId,
      action: 'DELETE',
      entityId: existing.id,
      metadata: { taskId, publicId: existing.cloudinaryPublicId },
    });
    await destroyQuietly(existing.cloudinaryPublicId);
    return { success: true, deleted: 1 };
  },

  // Integrator seam (hard-delete): destroys every remote file for `taskId`,
  // then removes the attachment rows. Exported for the tasks integrator to call
  // when a task is hard-deleted. NOT wired into the tasks service here (the
  // tasks module is co-owned / read-only).
  async purgeTaskAttachments(taskId: string): Promise<{ deleted: number }> {
    const rows = await prisma.taskAttachment.findMany({
      where: { taskId },
      select: { id: true, cloudinaryPublicId: true },
    });
    await Promise.all(rows.map((row) => destroyQuietly(row.cloudinaryPublicId)));
    const deleted = await prisma.taskAttachment.deleteMany({ where: { taskId } });
    return { deleted: deleted.count };
  },
};

function tooMany(message: string): HttpError {
  return new HttpError(400, ApiErrorCode.MAX_LENGTH, message, [
    { field: 'file', code: ApiErrorCode.MAX_LENGTH, message },
  ]);
}
