import { Priority, StudentTaskStatus } from '@tasknest/shared';
import type { Tokens } from '@/lib/theme/tokens';

export function studentStatusTone(tokens: Tokens, status: StudentTaskStatus): string {
  switch (status) {
    case StudentTaskStatus.COMPLETED:
      return tokens.colors.success;
    case StudentTaskStatus.IN_PROGRESS:
      return tokens.colors.info;
    default:
      return tokens.colors.onSurfaceVariant;
  }
}

export function priorityTone(tokens: Tokens, priority: Priority): string {
  switch (priority) {
    case Priority.CRITICAL:
    case Priority.HIGH:
      return tokens.colors.error;
    case Priority.MEDIUM:
      return tokens.colors.warning;
    default:
      return tokens.colors.info;
  }
}
