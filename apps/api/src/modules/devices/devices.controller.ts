import type { Request, Response } from 'express';

import { created, noContent, ok } from '../../shared/utils/http-response';
import { devicesService } from './devices.service';
import type { RegisterDeviceInput } from './devices.schemas';

export const registerDeviceController = async (req: Request, res: Response): Promise<void> => {
  const { device, created: isNew } = await devicesService.register(
    req.user!.id,
    req.body as RegisterDeviceInput,
  );
  if (isNew) {
    created(res, device, 'Device registered');
    return;
  }
  ok(res, device, 'Device already registered');
};

export const unregisterDeviceController = async (req: Request, res: Response): Promise<void> => {
  await devicesService.unregister(req.user!.id, String(req.params.tokenId));
  noContent(res);
};
