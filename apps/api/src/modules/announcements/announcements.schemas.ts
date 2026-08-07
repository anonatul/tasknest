import { z } from 'zod';

// POST /announcements body (docs/API.md §6).
// subjectId is optional but the service guards assignment; divisionId nullable
// and defaults to null (broadcast across all divisions of the class).
export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(3_000),
  subjectId: z.string().trim().min(1).nullable().optional(),
  divisionId: z.string().trim().min(1).nullable().optional(),
});

// GET /announcements query params.
export const announcementListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;
export type AnnouncementListQuery = z.infer<typeof announcementListQuerySchema>;
