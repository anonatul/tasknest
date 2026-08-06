import { z } from 'zod';

export const createSubjectSchema = z.object({
  name: z.string().min(1).max(150),
  code: z.string().min(1).max(30),
  programId: z.string().min(1),
  semesterId: z.string().min(1),
});

export const updateSubjectSchema = z
  .object({
    name: z.string().min(1).max(150).optional(),
    code: z.string().min(1).max(30).optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'At least one field must be provided',
  });

export const subjectListQuerySchema = z.object({
  programId: z.string().min(1).optional(),
  semesterId: z.string().min(1).optional(),
});

export type CreateSubjectInput = z.infer<typeof createSubjectSchema>;
export type UpdateSubjectInput = z.infer<typeof updateSubjectSchema>;
export type SubjectListQuery = z.infer<typeof subjectListQuerySchema>;
