import { z } from 'zod';

// GET /calendar query params. Both are required; year must be a 4-digit number
// and month must be an integer in 1..12 — anything else yields a ZodError that
// the central error handler turns into a 400 VALIDATION_FAILED.
export const calendarQuerySchema = z.object({
  year: z
    .string()
    .regex(/^\d{4}$/, 'year must be a 4-digit number')
    .transform((value) => Number(value))
    .refine((value) => value >= 1970 && value <= 9999, {
      message: 'year out of range',
    }),
  month: z
    .string()
    .regex(/^\d{1,2}$/, 'month must be in range 1-12')
    .transform((value) => Number(value))
    .refine((value) => value >= 1 && value <= 12, { message: 'month must be in range 1-12' }),
});

export type CalendarQuery = z.infer<typeof calendarQuerySchema>;
