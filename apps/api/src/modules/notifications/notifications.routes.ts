import { Router } from 'express';

import { authenticate } from '../../shared/middleware/authenticate';
import {
  listNotificationsController,
  markAllNotificationsReadController,
  markNotificationReadController,
} from './notifications.controller';

// Mounted under /notifications (all routes require a valid JWT).
export const notificationsRouter = Router();

notificationsRouter.use(authenticate());

notificationsRouter.get('/', listNotificationsController);
notificationsRouter.patch('/:id/read', markNotificationReadController);
notificationsRouter.post('/read-all', markAllNotificationsReadController);
