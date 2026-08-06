import { z } from 'zod';

export const createProgramSchema = z.object({
  name: z.string().min(1).max(100),
  code: z.string().min(1).max(20),
  departmentId: z.string().min(1),
});

export const updateProgramSchema = z
  .object({
    name: z.string().min(1).max(100).optional(),
    code: z.string().min(1).max(20).optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'At least one field must be provided',
  });

export type CreateProgramInput = z.infer<typeof createProgramSchema>;
export type UpdateProgramInput = z.infer<typeof updateProgramSchema>;
