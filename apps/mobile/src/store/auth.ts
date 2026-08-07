import type { AuthUser } from '@tasknest/shared';
import { create } from 'zustand';

import { userSchema } from '@/services/schemas';
import {
  clearStoredUser,
  clearTokens,
  getAccessToken,
  getStoredUser,
  setStoredUser,
} from '@/services/tokens';

export type AuthStatus = 'bootstrapping' | 'signedOut' | 'signedIn';

interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  hydrate: () => Promise<void>;
  signIn: (user: AuthUser) => Promise<void>;
  signOut: () => Promise<void>;
}

function readStoredUser(json: string | null): AuthUser | null {
  if (!json) return null;
  try {
    const parsed: unknown = JSON.parse(json);
    const result = userSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export const useAuthStore = create<AuthState>()((set) => ({
  status: 'bootstrapping',
  user: null,

  hydrate: async () => {
    const [accessToken, storedUser] = await Promise.all([getAccessToken(), getStoredUser()]);
    const user = readStoredUser(storedUser);
    if (!accessToken || !user) {
      if (accessToken || storedUser) await clearTokens();
      set({ status: 'signedOut', user: null });
      return;
    }
    set({ status: 'signedIn', user });
  },

  signIn: async (user) => {
    await setStoredUser(JSON.stringify(user));
    set({ status: 'signedIn', user });
  },

  signOut: async () => {
    await Promise.all([clearTokens(), clearStoredUser()]);
    set({ status: 'signedOut', user: null });
  },
}));
