import type { Prisma } from '@prisma/client';

import { prisma } from './db';

export type AuditAction =
  'CREATE' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'RESET_PASSWORD' | 'ACTIVATE' | 'DEACTIVATE';

export interface AuditInput {
  actorId: string | null;
  module: string;
  action: AuditAction;
  entityType: string;
  entityId?: string;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string;
}

export function writeAudit(input: AuditInput): Promise<void> {
  return prisma.auditLog
    .create({
      data: {
        actorId: input.actorId,
        module: input.module,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        metadata: input.metadata,
        ipAddress: input.ipAddress,
      },
    })
    .then(() => undefined);
}
