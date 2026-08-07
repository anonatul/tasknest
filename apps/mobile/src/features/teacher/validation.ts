import { Priority, TaskType } from '@tasknest/shared';
import { z } from 'zod';

import type { PendingFile } from '@/features/teacher/attachments';
import type { CreateTaskBody } from '@/services/teacher';

export interface PublishDraft {
  subjectId: string;
  type: TaskType;
  priority: Priority;
  title: string;
  description: string;
  dueAt: string;
  wholeClass: boolean;
  files: PendingFile[];
}

export const TASK_TITLE_MAX = 100;
export const TASK_DESCRIPTION_MAX = 10_000;

const isoDatetime = z.string().datetime({ offset: true });

export const publishDraftSchema = z
  .object({
    subjectId: z.string().min(1, 'Select a subject'),
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(TASK_TITLE_MAX),
    description: z.string().trim().min(1, 'Add a short description').max(TASK_DESCRIPTION_MAX),
    type: z.enum(Object.values(TaskType) as [TaskType, ...TaskType[]], {
      errorMap: () => ({ message: 'Choose a type' }),
    }),
    priority: z.enum(Object.values(Priority) as [Priority, ...Priority[]]),
    dueAt: isoDatetime.refine((value) => new Date(value).getTime() > Date.now(), {
      message: 'Due date must be in the future',
    }),
  })
  .strip();

export type PublishDraftValues = z.infer<typeof publishDraftSchema>;

export function validatePublishDraft(draft: PublishDraft):
  | {
      success: true;
      data: Omit<CreateTaskBody, 'divisionId'>;
    }
  | { success: false; errors: Partial<Record<keyof PublishDraft, string>> } {
  const result = publishDraftSchema.safeParse(draft);
  if (!result.success) {
    const errors: Partial<Record<keyof PublishDraft, string>> = {};
    for (const issue of result.error.issues) {
      const key = (issue.path[0] ?? 'title') as keyof PublishDraft;
      if (key !== 'wholeClass' && !errors[key]) {
        errors[key] = issue.message;
      }
    }
    return { success: false, errors };
  }
  return {
    success: true,
    data: {
      subjectId: result.data.subjectId,
      type: result.data.type,
      priority: result.data.priority,
      title: result.data.title,
      description: result.data.description,
      dueAt: result.data.dueAt,
    },
  };
}

export function createTaskBody(draft: PublishDraft): CreateTaskBody {
  return {
    subjectId: draft.subjectId,
    title: draft.title,
    description: draft.description,
    type: draft.type,
    priority: draft.priority,
    dueAt: draft.dueAt,
    divisionId: draft.wholeClass ? null : null,
  };
}

export function duePresets(): { label: string; iso: string }[] {
  const now = Date.now();
  const at = (ms: number) => new Date(now + ms).toISOString();
  const day = 24 * 60 * 60 * 1000;
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  return [
    {
      label: 'Today (23:59)',
      iso: new Date(Math.max(now, Math.min(endOfToday.getTime(), now + day))).toISOString(),
    },
    { label: 'Tomorrow', iso: at(day) },
    { label: 'In 1 week', iso: at(7 * day) },
    { label: 'In 2 weeks', iso: at(14 * day) },
  ];
}
