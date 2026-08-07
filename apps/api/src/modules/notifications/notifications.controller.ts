import type { Request, Response } from 'express';

import { noContent, ok } from '../../shared/utils/http-response';
import { notificationsService } from './notifications.service';
import type { NotificationListQuery } from './notifications.schemas';

export const listNotificationsController = async (req: Request, res: Response): Promise<void> => {
  const result = await notificationsService.list(
    req.user!.id,
    req.query as unknown as NotificationListQuery,
  );
  ok(res, result, 'Notifications listed');
};

export const markNotificationReadController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await notificationsService.markRead(req.user!.id, String(req.params.id));
  ok(res, result, 'Notification marked read');
};

export const markAllNotificationsReadController = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  await notificationsService.markAllRead(_req.user!.id);
  noContent(res);
};
