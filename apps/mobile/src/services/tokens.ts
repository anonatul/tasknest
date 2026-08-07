import * as SecureStore from 'expo-secure-store';

import { SECURE_STORE_KEYS } from '@/constants/storage';

let cachedAccessToken: string | null = null;

export async function setTokens(accessToken: string, refreshToken: string): Promise<void> {
  cachedAccessToken = accessToken;
  await Promise.all([
    SecureStore.setItemAsync(SECURE_STORE_KEYS.accessToken, accessToken),
    SecureStore.setItemAsync(SECURE_STORE_KEYS.refreshToken, refreshToken),
  ]);
}

export async function clearTokens(): Promise<void> {
  cachedAccessToken = null;
  await Promise.all([
    SecureStore.deleteItemAsync(SECURE_STORE_KEYS.accessToken),
    SecureStore.deleteItemAsync(SECURE_STORE_KEYS.refreshToken),
  ]);
}

export async function getAccessToken(): Promise<string | null> {
  if (cachedAccessToken !== null) return cachedAccessToken;
  const stored = await SecureStore.getItemAsync(SECURE_STORE_KEYS.accessToken);
  cachedAccessToken = stored;
  return stored;
}

export async function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(SECURE_STORE_KEYS.refreshToken);
}

export async function setStoredUser(userJson: string): Promise<void> {
  await SecureStore.setItemAsync(SECURE_STORE_KEYS.user, userJson);
}

export async function getStoredUser(): Promise<string | null> {
  return SecureStore.getItemAsync(SECURE_STORE_KEYS.user);
}

export async function clearStoredUser(): Promise<void> {
  await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.user);
}
