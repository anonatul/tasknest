import { z } from 'zod';

export const createDivisionSchema = z.object({
  semesterId: z.string().min(1),
  label: z.string().min(1).max(10),
});

export type CreateDivisionInput = z.infer<typeof createDivisionSchema>;
