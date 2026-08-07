// M11 — notifications & device contracts (docs/API.md §7–8).
// Mirrors the Prisma Notification/DeviceToken models. Exports are additive only.

import type { NotificationType, Platform } from './enums';

export interface NotificationSummary {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  entityType: string | null;
  entityId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationListMeta {
  page: number;
  limit: number;
  total: number;
  unread: number;
}

export interface NotificationListResult {
  items: NotificationSummary[];
  meta: NotificationListMeta;
}

// GET /notifications query params (unreadOnly default false; page/limit).
export interface NotificationListQuery {
  unreadOnly?: boolean;
  page?: number;
  limit?: number;
}

export interface NotificationReadResult {
  isRead: true;
}

// POST /devices body. Prisma DeviceToken: fcmToken is unique per row, the token
// is repointed (not duplicated) when re-registered by another user.
export interface DevicePayload {
  fcmToken: string;
  platform: Platform;
}

export interface DeviceSummary {
  id: string;
  fcmToken: string;
  platform: Platform;
  lastSeenAt: string;
}
