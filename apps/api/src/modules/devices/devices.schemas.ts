import { Platform } from '@tasknest/shared';
import type { DeviceSummary } from '@tasknest/shared';
import { z } from 'zod';

// POST /devices body — matches the Prisma DeviceToken model (fcmToken unique
// per row, platform enum).
export const registerDeviceSchema = z.object({
  fcmToken: z.string().min(1).max(512, 'fcmToken must be at most 512 characters'),
  platform: z.enum([Platform.ANDROID, Platform.IOS]),
});

export type RegisterDeviceInput = z.infer<typeof registerDeviceSchema>;

export interface DeviceRegisterResult {
  device: DeviceSummary;
  // true when a brand-new row was created (201), false on a repoint/refresh (200).
  created: boolean;
}
