import { z } from 'zod';

export const createSemesterSchema = z.object({
  programId: z.string().min(1),
  number: z.coerce.number().int().min(1),
});

export const updateSemesterSchema = z
  .object({
    number: z.coerce.number().int().min(1).optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'At least one field must be provided',
  });

export type CreateSemesterInput = z.infer<typeof createSemesterSchema>;
export type UpdateSemesterInput = z.infer<typeof updateSemesterSchema>;
