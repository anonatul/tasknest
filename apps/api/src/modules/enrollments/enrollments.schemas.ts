import { z } from 'zod';

export const createEnrollmentSchema = z.object({
  userId: z.string().min(1),
  programId: z.string().min(1),
  semesterId: z.string().min(1),
  sessionId: z.string().min(1),
  divisionId: z.string().min(1).nullable().default(null),
  isActive: z.boolean().default(true),
});

// Rollover flow: isActive=false keeps the historical row while the student is
// re-enrolled for the new session. studentId/sessionId are immutable.
export const updateEnrollmentSchema = z
  .object({
    programId: z.string().min(1).optional(),
    semesterId: z.string().min(1).optional(),
    divisionId: z.string().min(1).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'At least one field must be provided',
  });

export const enrollmentListQuerySchema = z.object({
  programId: z.string().min(1).optional(),
  semesterId: z.string().min(1).optional(),
  sessionId: z.string().min(1).optional(),
  divisionId: z.string().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateEnrollmentInput = z.infer<typeof createEnrollmentSchema>;
export type UpdateEnrollmentInput = z.infer<typeof updateEnrollmentSchema>;
export type EnrollmentListQuery = z.infer<typeof enrollmentListQuerySchema>;
