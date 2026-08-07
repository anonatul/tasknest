import type {
  NotificationListResult,
  NotificationReadResult,
  NotificationSummary,
} from '@tasknest/shared';
import { Prisma } from '@prisma/client';

import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';
import type { NotificationListQuery } from './notifications.schemas';
import { notificationListQuerySchema } from './notifications.schemas';

function toSummary(notification: {
  id: string;
  type: NotificationSummary['type'];
  title: string;
  body: string | null;
  entityType: string | null;
  entityId: string | null;
  isRead: boolean;
  createdAt: Date;
}): NotificationSummary {
  return {
    id: notification.id,
    type: notification.type,
    title: notification.title,
    body: notification.body,
    entityType: notification.entityType,
    entityId: notification.entityId,
    isRead: notification.isRead,
    createdAt: notification.createdAt.toISOString(),
  };
}

export const notificationsService = {
  // Fan-in: a user only ever sees their own rows, newest first. meta.unread is
  // the user's total unread count regardless of page filters.
  async list(userId: string, query: NotificationListQuery): Promise<NotificationListResult> {
    const filters = notificationListQuerySchema.parse(query);
    const where: Prisma.NotificationWhereInput = { userId };
    if (filters.unreadOnly) {
      where.isRead = false;
    }

    const [total, unread, items] = await Promise.all([
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { userId, isRead: false } }),
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
        select: {
          id: true,
          type: true,
          title: true,
          body: true,
          entityType: true,
          entityId: true,
          isRead: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      items: items.map((item) => toSummary(item)),
      meta: {
        page: filters.page,
        limit: filters.limit,
        total,
        unread,
      },
    };
  },

  // Idempotent: marking an already-read row is a no-op update. 404 for an
  // unknown id or a row that belongs to another user.
  async markRead(userId: string, notificationId: string): Promise<NotificationReadResult> {
    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
      select: { id: true, userId: true },
    });
    if (notification === null || notification.userId !== userId) {
      throw HttpError.notFound('Notification not found');
    }
    await prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });
    return { isRead: true };
  },

  // Marks every unread row for the user as read.
  async markAllRead(userId: string): Promise<void> {
    await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
  },
};
