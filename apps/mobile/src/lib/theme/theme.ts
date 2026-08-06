import { useColorScheme, type ColorSchemeName } from 'react-native';
import { MD3DarkTheme, MD3LightTheme } from 'react-native-paper';
import type { MD3Theme } from 'react-native-paper';

import { useThemeStore } from '@/store/theme';

import { darkTokens, lightTokens, resolveTokens, type ThemeMode, type Tokens } from './tokens';

export function resolveScheme(
  mode: ThemeMode,
  systemScheme: 'dark' | 'light' | null,
): 'dark' | 'light' {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  return systemScheme === 'light' ? 'light' : 'dark';
}

export function buildPaperTheme(scheme: 'dark' | 'light'): MD3Theme {
  const base = scheme === 'dark' ? MD3DarkTheme : MD3LightTheme;
  const tokens = resolveTokens(scheme, null);
  const c = tokens.colors;
  return {
    ...base,
    dark: scheme === 'dark',
    colors: {
      ...base.colors,
      primary: c.primary,
      onPrimary: c.onPrimary,
      primaryContainer: c.primaryContainer,
      onPrimaryContainer: c.onPrimaryContainer,
      secondary: c.secondary,
      onSecondary: c.onSecondary,
      secondaryContainer: c.secondaryContainer,
      onSecondaryContainer: c.onSecondaryContainer,
      background: c.background,
      onBackground: c.onBackground,
      surface: c.surface,
      onSurface: c.onSurface,
      surfaceVariant: c.surfaceVariant,
      onSurfaceVariant: c.onSurfaceVariant,
      surfaceDisabled: c.surfaceDisabled,
      onSurfaceDisabled: c.onSurfaceDisabled,
      outline: c.outline,
      outlineVariant: c.outlineVariant,
      error: c.error,
      onError: c.onError,
      errorContainer: c.errorContainer,
      onErrorContainer: c.onErrorContainer,
      backdrop: c.backdrop,
      scrim: c.scrim,
    },
  };
}

export function systemSchemeFromName(scheme: ColorSchemeName | null): 'dark' | 'light' {
  return scheme === 'light' ? 'light' : 'dark';
}

export function useScheme(): 'dark' | 'light' {
  const mode = useThemeStore((state) => state.mode);
  const systemScheme = systemSchemeFromName(useColorScheme());
  return resolveScheme(mode, systemScheme);
}

export function useTokens(): Tokens {
  const scheme = useScheme();
  return scheme === 'dark' ? darkTokens : lightTokens;
}
