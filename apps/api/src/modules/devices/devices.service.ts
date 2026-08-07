import type { DeviceSummary } from '@tasknest/shared';
import type { Platform } from '@prisma/client';

import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/utils/http-error';
import type { DeviceRegisterResult, RegisterDeviceInput } from './devices.schemas';

function toSummary(device: {
  id: string;
  fcmToken: string;
  platform: Platform;
  lastSeenAt: Date;
}): DeviceSummary {
  return {
    id: device.id,
    fcmToken: device.fcmToken,
    platform: device.platform,
    lastSeenAt: device.lastSeenAt.toISOString(),
  };
}

export const devicesService = {
  // One row per user+token. Re-registering the SAME token repoints it (to the
  // new owner, or refreshes lastSeenAt for the same owner) — never a duplicate.
  async register(userId: string, input: RegisterDeviceInput): Promise<DeviceRegisterResult> {
    const existing = await prisma.deviceToken.findUnique({
      where: { fcmToken: input.fcmToken },
      select: { id: true, userId: true },
    });

    if (existing !== null) {
      const repointed = await prisma.deviceToken.update({
        where: { id: existing.id },
        data: { userId, lastSeenAt: new Date() },
        select: { id: true, fcmToken: true, platform: true, lastSeenAt: true },
      });
      return { device: toSummary(repointed), created: false };
    }

    const created = await prisma.deviceToken.create({
      data: {
        userId,
        fcmToken: input.fcmToken,
        platform: input.platform,
        lastSeenAt: new Date(),
      },
      select: { id: true, fcmToken: true, platform: true, lastSeenAt: true },
    });
    return { device: toSummary(created), created: true };
  },

  // Owner-only unregister (logout / uninstall). Unknown or foreign rows hide
  // behind a single 404 so token existence is not leaked.
  async unregister(userId: string, tokenId: string): Promise<void> {
    const token = await prisma.deviceToken.findUnique({
      where: { id: tokenId },
      select: { userId: true },
    });
    if (token === null || token.userId !== userId) {
      throw HttpError.notFound('Device not found');
    }
    await prisma.deviceToken.delete({ where: { id: tokenId } });
  },
};
