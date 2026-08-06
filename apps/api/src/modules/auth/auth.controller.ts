import type { Request, Response } from 'express';

import { ok } from '../../shared/utils/http-response';
import { noContent } from '../../shared/utils/http-response';
import type { ChangePasswordInput, LoginInput, LogoutInput, RefreshInput } from './auth.schemas';
import { authService } from './auth.service';

function deviceInfoOf(req: Request): string | undefined {
  const value = req.headers['user-agent'];
  return typeof value === 'string' && value.length > 0 ? value.slice(0, 512) : undefined;
}

export const loginController = async (req: Request, res: Response): Promise<void> => {
  const data = await authService.login(req.body as LoginInput, deviceInfoOf(req));
  ok(res, data, 'Logged in');
};

export const refreshController = async (req: Request, res: Response): Promise<void> => {
  const data = await authService.refresh((req.body as RefreshInput).refreshToken);
  ok(res, data, 'Tokens refreshed');
};

export const logoutController = async (req: Request, res: Response): Promise<void> => {
  await authService.logout((req.body as LogoutInput).refreshToken);
  noContent(res);
};

export const changePasswordController = async (req: Request, res: Response): Promise<void> => {
  await authService.changePassword(req.user!.id, req.body as ChangePasswordInput);
  ok(res, undefined, 'Password changed');
};
