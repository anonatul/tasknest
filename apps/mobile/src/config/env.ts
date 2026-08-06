import { API_BASE_PATH } from '@tasknest/shared';

const DEFAULT_API_URL = 'http://10.0.2.2:4000';

function resolveApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  const base = configured && configured.length > 0 ? configured : DEFAULT_API_URL;
  return base.replace(/\/+$/, '');
}

export const API_BASE_URL = `${resolveApiBaseUrl()}${API_BASE_PATH}`;
