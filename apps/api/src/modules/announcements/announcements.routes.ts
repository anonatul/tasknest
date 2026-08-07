import { Router } from 'express';

import { authenticate, requireRole } from '../../shared/middleware/authenticate';
import { validate } from '../../shared/middleware/validate';
import {
  createAnnouncementController,
  listAnnouncementsController,
} from './announcements.controller';
import { createAnnouncementSchema } from './announcements.schemas';

// Mounted under /announcements (all routes require a valid JWT). GET is open to
// any authenticated role (scoped server-side); POST is TEACHER-only.
export const announcementsRouter = Router();

announcementsRouter.use(authenticate());

announcementsRouter.get('/', listAnnouncementsController);
announcementsRouter.post(
  '/',
  requireRole('TEACHER'),
  validate(createAnnouncementSchema),
  createAnnouncementController,
);
