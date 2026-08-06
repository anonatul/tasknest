import { create } from 'zustand';

import type { ThemeMode } from '@/lib/theme/tokens';

interface ThemeState {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

export const useThemeStore = create<ThemeState>()((set) => ({
  mode: 'dark',
  setMode: (mode) => set({ mode }),
}));
