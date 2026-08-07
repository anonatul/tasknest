// M13 — announcements (docs/API.md §6).
// Read-only teacher→class broadcast surface; publishing is TEACHER-gated and
// fans out an ANNOUNCEMENT Notification per in-scope student (M11 pipeline).
// Mirrors the Prisma Announcement model. Exports are additive only.

// GET /announcements item. `isRead` is populated for the student feed only
// (derived from their ANNOUNCEMENT notification); teacher/admin feeds omit it.
export interface AnnouncementSummary {
  id: string;
  teacherId: string;
  subjectId: string | null;
  sessionId: string;
  divisionId: string | null;
  title: string;
  body: string;
  isRead?: boolean;
  subject: { id: string; name: string; code: string } | null;
  teacher: { id: string; fullName: string };
  createdAt: string;
}

// POST /announcements body. subjectId is optional: when omitted the teacher
// must hold at least one subject assignment in the current session (broadcast),
// otherwise it must be assigned to that subject in the current session.
export interface AnnouncementCreatePayload {
  title: string;
  body: string;
  subjectId?: string | null;
  divisionId?: string | null;
}

export interface AnnouncementListMeta {
  page: number;
  limit: number;
  total: number;
  // Number of unread ANNOUNCEMENT notifications for the requesting student
  // (0 for teacher/admin feeds). Mirrors the notifications feed meta.
  unread: number;
}

export interface AnnouncementListResult {
  items: AnnouncementSummary[];
  meta: AnnouncementListMeta;
}

// GET /announcements query params.
export interface AnnouncementListQuery {
  page?: number;
  limit?: number;
}
