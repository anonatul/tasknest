import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import { useThemeStore } from '@/store/theme';

import { buildPaperTheme, resolveScheme, systemSchemeFromName } from './theme';

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const mode = useThemeStore((state) => state.mode);
  const systemScheme = systemSchemeFromName(useColorScheme());
  const scheme = resolveScheme(mode, systemScheme);
  const paperTheme = useMemo(() => buildPaperTheme(scheme), [scheme]);

  return (
    <PaperProvider theme={paperTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {children}
    </PaperProvider>
  );
}
