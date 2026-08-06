import { z } from 'zod';

export const createTeacherSubjectSchema = z.object({
  teacherId: z.string().min(1),
  subjectId: z.string().min(1),
  sessionId: z.string().min(1),
});

export type CreateTeacherSubjectInput = z.infer<typeof createTeacherSubjectSchema>;
