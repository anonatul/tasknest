/**
 * TaskNest design tokens: the single source of truth for colour, spacing,
 * radius, typography and touch targets.
 *
 * Dark-first: `dark` is the default mode. A light variant is derived by
 * hand so the app stays usable in system/light mode (scheme bridge lives in
 * `Provider.tsx`).
 *
 * These tokens feed `buildPaperTheme()` (react-native-paper MD3) — screens
 * only ever read semantic tokens, never raw hex.
 */

export type ThemeMode = 'dark' | 'light' | 'system';

export interface ColorTokens {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  background: string;
  onBackground: string;
  surface: string;
  onSurface: string;
  surfaceVariant: string;
  onSurfaceVariant: string;
  surfaceDisabled: string;
  onSurfaceDisabled: string;
  outline: string;
  outlineVariant: string;
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  success: string;
  warning: string;
  info: string;
  backdrop: string;
  scrim: string;
}

export interface SpacingTokens {
  '1': number;
  '2': number;
  '3': number;
  '4': number;
  '5': number;
  '6': number;
  '8': number;
  '10': number;
}

export interface RadiusTokens {
  sm: number;
  md: number;
  lg: number;
  full: number;
}

export interface TypographyTokens {
  fontFamily: string;
  titleLarge: number;
  titleMedium: number;
  bodyLarge: number;
  bodyMedium: number;
  labelLarge: number;
  labelMedium: number;
}

export interface ElevationTokens {
  level0: number;
  level1: number;
  level2: number;
  level3: number;
}

export interface Tokens {
  colors: ColorTokens;
  spacing: SpacingTokens;
  radius: RadiusTokens;
  typography: TypographyTokens;
  elevation: ElevationTokens;
  touchTarget: number;
}

export const spacing: SpacingTokens = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 24,
  6: 32,
  8: 48,
  10: 64,
};

export const radius: RadiusTokens = {
  sm: 8,
  md: 12,
  lg: 20,
  full: 999,
};

export const typography: TypographyTokens = {
  fontFamily: 'System',
  titleLarge: 22,
  titleMedium: 18,
  bodyLarge: 16,
  bodyMedium: 14,
  labelLarge: 14,
  labelMedium: 12,
};

export const elevation: ElevationTokens = {
  level0: 0,
  level1: 1,
  level2: 3,
  level3: 6,
};

export const touchTarget = 48;

export const darkColors: ColorTokens = {
  primary: '#8F86FF',
  onPrimary: '#170A66',
  primaryContainer: '#2C2566',
  onPrimaryContainer: '#E7DEFF',
  secondary: '#A9A0FF',
  onSecondary: '#221B5E',
  secondaryContainer: '#3A2F8A',
  onSecondaryContainer: '#E9DEFF',
  background: '#0E1116',
  onBackground: '#E6E8EC',
  surface: '#151A21',
  onSurface: '#E6E8EC',
  surfaceVariant: '#1F2731',
  onSurfaceVariant: '#C3CCD6',
  surfaceDisabled: 'rgba(230,232,236,0.12)',
  onSurfaceDisabled: 'rgba(230,232,236,0.38)',
  outline: '#3E4C5E',
  outlineVariant: '#27333F',
  error: '#FF7A7A',
  onError: '#4A0E0E',
  errorContainer: '#5A1F25',
  onErrorContainer: '#FFDAD6',
  success: '#4CD261',
  warning: '#FFC24D',
  info: '#6EC2FF',
  backdrop: 'rgba(0,0,0,0.55)',
  scrim: 'rgba(0,0,0,0.65)',
};

export const lightColors: ColorTokens = {
  primary: '#5C4FD1',
  onPrimary: '#FFFFFF',
  primaryContainer: '#E9E1FF',
  onPrimaryContainer: '#1D1560',
  secondary: '#5B4FA8',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#E4DFFF',
  onSecondaryContainer: '#1D1548',
  background: '#FAFAFC',
  onBackground: '#1A1D23',
  surface: '#FFFFFF',
  onSurface: '#1A1D23',
  surfaceVariant: '#EEF1F6',
  onSurfaceVariant: '#444C59',
  surfaceDisabled: 'rgba(26,29,35,0.12)',
  onSurfaceDisabled: 'rgba(26,29,35,0.38)',
  outline: '#7A8191',
  outlineVariant: '#D5DAE4',
  error: '#B3261E',
  onError: '#FFFFFF',
  errorContainer: '#F9DEDC',
  onErrorContainer: '#410E0B',
  success: '#1E8A3C',
  warning: '#B26A00',
  info: '#00639B',
  backdrop: 'rgba(0,0,0,0.4)',
  scrim: 'rgba(0,0,0,0.4)',
};

export const darkTokens: Tokens = {
  colors: darkColors,
  spacing,
  radius,
  typography,
  elevation,
  touchTarget,
};

export const lightTokens: Tokens = {
  colors: lightColors,
  spacing,
  radius,
  typography,
  elevation,
  touchTarget,
};

export function resolveTokens(mode: ThemeMode, systemScheme: 'dark' | 'light' | null): Tokens {
  if (mode === 'dark') return darkTokens;
  if (mode === 'light') return lightTokens;
  return systemScheme === 'light' ? lightTokens : darkTokens;
}
