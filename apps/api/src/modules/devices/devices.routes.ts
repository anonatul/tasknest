import { Router } from 'express';

import { authenticate } from '../../shared/middleware/authenticate';
import { validate } from '../../shared/middleware/validate';
import { registerDeviceController, unregisterDeviceController } from './devices.controller';
import { registerDeviceSchema } from './devices.schemas';

// Mounted under /devices (all routes require a valid JWT).
export const devicesRouter = Router();

devicesRouter.use(authenticate());

devicesRouter.post('/', validate(registerDeviceSchema), registerDeviceController);
devicesRouter.delete('/:tokenId', unregisterDeviceController);
