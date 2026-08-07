import type { Prisma } from '@prisma/client';

import { prisma } from '../../shared/db';

type AttachmentAuditAction = 'CREATE' | 'DELETE';

interface AttachmentAuditInput {
  actorId: string;
  action: AttachmentAuditAction;
  entityId: string;
  metadata?: Prisma.InputJsonValue;
}

// Module-local audit rows, same shape as tasks/students audit rows but scoped
// under the 'attachments' module so the origin is clear.
export function writeAttachmentAudit(input: AttachmentAuditInput): Promise<void> {
  return prisma.auditLog
    .create({
      data: {
        actorId: input.actorId,
        module: 'attachments',
        action: input.action,
        entityType: 'Attachment',
        entityId: input.entityId,
        metadata: input.metadata,
      },
    })
    .then(() => undefined);
}
