import { z } from 'zod';

const sessionDates = z.object({
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
});

export const createSessionSchema = sessionDates
  .extend({
    name: z.string().min(1).max(50),
    // Additive: when true and another session is already current → 409.
    isCurrent: z.boolean().optional(),
  })
  .refine((session) => session.startDate < session.endDate, {
    message: 'startDate must be before endDate',
    path: ['startDate'],
  });

export const updateSessionSchema = z
  .object({
    name: z.string().min(1).max(50).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
  })
  .refine(
    (session) => {
      if (session.startDate === undefined || session.endDate === undefined) return true;
      return session.startDate < session.endDate;
    },
    {
      message: 'startDate must be before endDate',
      path: ['startDate'],
    },
  )
  .refine((body) => Object.keys(body).length > 0, {
    message: 'At least one field must be provided',
  });

export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type UpdateSessionInput = z.infer<typeof updateSessionSchema>;
