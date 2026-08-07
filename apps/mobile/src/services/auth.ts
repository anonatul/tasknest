import { router } from 'expo-router';
import type { LoginResponse } from '@tasknest/shared';

import { ROUTES } from '@/constants/routes';
import { loginResponseSchema } from '@/services/schemas';
import { httpClient, parseEnvelopeData } from '@/services/http';
import { getRefreshToken, setTokens } from '@/services/tokens';
import { useAuthStore } from '@/store/auth';

export { apiErrorCode, apiErrorMessage, isPasswordChangeRequiredError } from '@/services/http';

export interface LoginInput {
  email: string;
  password: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export const LOGIN_ROUTE_NOTICE_PASSWORD_UPDATED = 'password-updated';

export async function login(input: LoginInput): Promise<LoginResponse> {
  const response = await httpClient.post('/auth/login', input);
  const session = parseEnvelopeData(response.data, loginResponseSchema);
  await setTokens(session.accessToken, session.refreshToken);
  await useAuthStore.getState().signIn(session.user);
  router.replace(ROUTES.dashboard);
  return session;
}

export async function changePassword(input: ChangePasswordInput): Promise<void> {
  await httpClient.post('/auth/change-password', input);
  await useAuthStore.getState().signOut();
  router.replace({
    pathname: ROUTES.login,
    params: { notice: LOGIN_ROUTE_NOTICE_PASSWORD_UPDATED },
  });
}

export async function logout(): Promise<void> {
  const refreshToken = await getRefreshToken();
  if (refreshToken) {
    try {
      await httpClient.post('/auth/logout', { refreshToken });
    } catch {
      // Best-effort server-side revocation; local tokens are cleared regardless.
    }
  }
  await useAuthStore.getState().signOut();
  router.replace(ROUTES.login);
}
