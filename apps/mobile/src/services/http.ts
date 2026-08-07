import {
  create as createAxiosClient,
  isAxiosError,
  type AxiosError,
  type AxiosInstance,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { router } from 'expo-router';
import { z } from 'zod';

import { ApiErrorCode, type ApiFieldError } from '@tasknest/shared';
import { ROUTES } from '@/constants/routes';
import { API_BASE_URL } from '@/config/env';
import { apiFailureSchema, tokenPairSchema } from '@/services/schemas';
import { useAuthStore } from '@/store/auth';
import { getAccessToken, getRefreshToken, setTokens } from '@/services/tokens';

declare module 'axios' {
  export interface AxiosRequestConfig {
    _skipAuth?: boolean;
    _retriedAuth?: boolean;
  }
}

export class ApiError extends Error {
  readonly code?: ApiErrorCode;
  readonly fields: readonly ApiFieldError[];
  readonly requestId?: string;
  readonly status?: number;

  constructor(options: {
    message: string;
    code?: ApiErrorCode;
    fields?: readonly ApiFieldError[];
    requestId?: string;
    status?: number;
  }) {
    super(options.message);
    this.name = 'ApiError';
    this.code = options.code;
    this.fields = options.fields ?? [];
    this.requestId = options.requestId;
    this.status = options.status;
  }
}

const envelopeSchema = z.object({
  success: z.literal(true),
  data: z.unknown(),
});

export function parseEnvelopeData<T>(raw: unknown, schema: z.ZodType<T>): T {
  const envelope = envelopeSchema.safeParse(raw);
  if (!envelope.success) {
    throw new ApiError({
      code: ApiErrorCode.VALIDATION_FAILED,
      status: 200,
      message: 'The server returned an unexpected response',
    });
  }
  const data = schema.safeParse(envelope.data.data);
  if (!data.success) {
    throw new ApiError({
      code: ApiErrorCode.VALIDATION_FAILED,
      status: 200,
      message: 'The server returned an unexpected response',
    });
  }
  return data.data;
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (isAxiosError<unknown>(error)) {
    const axiosError = error as AxiosError<unknown>;
    const status = axiosError.response?.status;
    const raw = axiosError.response?.data;
    if (raw !== undefined) {
      const failure = apiFailureSchema.safeParse(raw);
      if (failure.success) {
        return new ApiError({
          message: failure.data.message,
          code: failure.data.code,
          fields: failure.data.errors,
          requestId: failure.data.requestId,
          status,
        });
      }
    }
    const message =
      axiosError.code === 'ERR_NETWORK'
        ? 'Cannot reach the server. Check your connection.'
        : `Request failed${status !== undefined ? ` (${status})` : ''}.`;
    return new ApiError({ message, status });
  }
  if (error instanceof Error) return new ApiError({ message: error.message });
  return new ApiError({ message: 'An unexpected error occurred' });
}

export function apiErrorMessage(error: unknown): string {
  return toApiError(error).message;
}

export function apiErrorCode(error: unknown): ApiErrorCode | undefined {
  return toApiError(error).code;
}

export function isPasswordChangeRequiredError(error: unknown): boolean {
  return apiErrorCode(error) === ApiErrorCode.PASSWORD_CHANGE_REQUIRED;
}

const baseConfig = {
  baseURL: API_BASE_URL,
  timeout: 15_000,
  headers: { Accept: 'application/json' },
};

export const refreshClient: AxiosInstance = createAxiosClient(baseConfig);

export const httpClient: AxiosInstance = createAxiosClient(baseConfig);

httpClient.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  if (config._skipAuth === true) return config;
  const accessToken = await getAccessToken();
  if (accessToken) config.headers.set('Authorization', `Bearer ${accessToken}`);
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

async function tryRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const refreshToken = await getRefreshToken();
    if (!refreshToken) return null;
    try {
      const response = await refreshClient.post('/auth/refresh', { refreshToken });
      const parsed = parseEnvelopeData(response.data, tokenPairSchema);
      await setTokens(parsed.accessToken, parsed.refreshToken);
      return parsed.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function handleUnauthorized(error: AxiosError): Promise<AxiosResponse<unknown>> {
  const config = error.config;
  const isPublicRequest =
    config?._skipAuth === true ||
    config?.url?.startsWith('/auth/login') ||
    config?.url?.startsWith('/auth/refresh') ||
    config?.url?.startsWith('/auth/logout');

  if (config && !config._retriedAuth && !isPublicRequest) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      config._retriedAuth = true;
      config.headers.set('Authorization', `Bearer ${refreshed}`);
      return httpClient.request(config);
    }
  }

  await useAuthStore.getState().signOut();
  router.replace(ROUTES.login);
  throw toApiError(error);
}

httpClient.interceptors.response.use(
  (response: AxiosResponse) => response,
  async (error: unknown) => {
    if (isAxiosError<unknown>(error) && error.response?.status === 401) {
      return handleUnauthorized(error);
    }
    throw toApiError(error);
  },
);
