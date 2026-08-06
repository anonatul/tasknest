import type { Prisma } from '@prisma/client';

import { prisma } from '../../shared/db';

// Task audit rows. The shared writeAudit() type only serializes identity/user
// actions, so the tasks module writes its own rows with the SAME shape and
// module name 'tasks' (actions CREATE / UPDATE / DELETE / STATUS / CLOSE).
export type TaskAuditAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'STATUS' | 'CLOSE';

export interface TaskAuditInput {
  actorId: string;
  action: TaskAuditAction;
  entityId: string;
  metadata?: Prisma.InputJsonValue;
}

export function writeTaskAudit(input: TaskAuditInput): Promise<void> {
  return prisma.auditLog
    .create({
      data: {
        actorId: input.actorId,
        module: 'tasks',
        action: input.action,
        entityType: 'Task',
        entityId: input.entityId,
        metadata: input.metadata,
      },
    })
    .then(() => undefined);
}
