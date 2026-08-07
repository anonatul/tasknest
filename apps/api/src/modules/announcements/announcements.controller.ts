import type { Request, Response } from 'express';

import { created, ok } from '../../shared/utils/http-response';
import type { AnnouncementListQuery, CreateAnnouncementInput } from './announcements.schemas';
import { announcementsService } from './announcements.service';

export const listAnnouncementsController = async (req: Request, res: Response): Promise<void> => {
  const result = await announcementsService.list(
    req.user!,
    req.query as unknown as AnnouncementListQuery,
  );
  ok(res, result, 'Announcements listed');
};

export const createAnnouncementController = async (req: Request, res: Response): Promise<void> => {
  const announcement = await announcementsService.create(
    req.user!.id,
    req.body as CreateAnnouncementInput,
  );
  created(res, announcement, 'Announcement published');
};
