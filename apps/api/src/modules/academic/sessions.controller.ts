import type { Request, Response } from 'express';

import { created, ok } from '../../shared/utils/http-response';
import type { CreateSessionInput, UpdateSessionInput } from './sessions.schemas';
import { sessionsService } from './sessions.service';

export const listSessionsController = async (_req: Request, res: Response): Promise<void> => {
  const data = await sessionsService.list();
  ok(res, data, 'Sessions listed');
};

export const createSessionController = async (req: Request, res: Response): Promise<void> => {
  const session = await sessionsService.create(req.user!.id, req.body as CreateSessionInput);
  created(res, session, 'Session created');
};

export const updateSessionController = async (req: Request, res: Response): Promise<void> => {
  const session = await sessionsService.update(
    req.user!.id,
    String(req.params.id),
    req.body as UpdateSessionInput,
  );
  ok(res, session, 'Session updated');
};

export const activateSessionController = async (req: Request, res: Response): Promise<void> => {
  const session = await sessionsService.activate(req.user!.id, String(req.params.id));
  ok(res, session, 'Session activated');
};
