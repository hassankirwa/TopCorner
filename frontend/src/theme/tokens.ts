/**
 * TOPCORNER design tokens — values taken directly from the Claude Design source
 * (TOPCORNER.dc.html): Anton (condensed display) + Archivo (body), a deep
 * charcoal gradient field with an electric-lime accent, amber = pending,
 * red = destructive. Dark-first with a matching light mode.
 */

export type ColorScheme = 'light' | 'dark';

export const brand = {
  lime: '#c8ff3c',
  limeHover: '#dcff85',
  ink: '#0a0c0b',
} as const;

/** Loaded via @expo-google-fonts in the root layout. */
export const fonts = {
  display: 'Anton_400Regular',
  body: 'Archivo_400Regular',
  medium: 'Archivo_500Medium',
  semibold: 'Archivo_600SemiBold',
  bold: 'Archivo_700Bold',
  extrabold: 'Archivo_800ExtraBold',
} as const;

export interface Palette {
  scheme: ColorScheme;
  bg: string;
  /** Vertical gradient approximating the source's radial field. */
  bgGradient: [string, string, ...string[]];
  /** Nav / raised bars. */
  bgElevated: string;
  surface: string;
  surfaceAlt: string;
  /** Recessed surface (inset wells, tracks). */
  surfaceSunken: string;
  border: string;
  hairline: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textFaint: string;
  accent: string;
  accentHover: string;
  onAccent: string;
  accentText: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  overlay: string;
}

const dark: Palette = {
  scheme: 'dark',
  bg: '#0a0c0b',
  bgGradient: ['#141a17', '#080a09', '#050605'],
  bgElevated: '#0c0f0d',
  surface: '#141916',
  surfaceAlt: '#1c231f',
  surfaceSunken: '#0f1210',
  border: 'rgba(255,255,255,0.06)',
  hairline: 'rgba(255,255,255,0.10)',
  textPrimary: '#f2f5f2',
  textSecondary: '#cdd4ce',
  textMuted: '#8b968d',
  textFaint: '#5f6a62',
  accent: brand.lime,
  accentHover: brand.limeHover,
  onAccent: brand.ink,
  accentText: brand.lime,
  success: '#7ee081',
  warning: '#ffcf4d',
  danger: '#ff5c5c',
  info: '#4da3ff',
  overlay: 'rgba(0,0,0,0.62)',
};

const light: Palette = {
  scheme: 'light',
  bg: '#eaeee6',
  bgGradient: ['#eef2e8', '#e7ebe1'],
  bgElevated: '#f7f9f4',
  surface: '#ffffff',
  surfaceAlt: '#eaefe4',
  surfaceSunken: '#e4e9dd',
  border: 'rgba(0,0,0,0.07)',
  hairline: 'rgba(0,0,0,0.12)',
  textPrimary: '#12160f',
  textSecondary: '#414d43',
  textMuted: '#6b756c',
  textFaint: '#98a197',
  accent: brand.lime,
  accentHover: brand.limeHover,
  onAccent: brand.ink,
  accentText: '#3d8b1f',
  success: '#1b7040',
  warning: '#b7860b',
  danger: '#d13c3c',
  info: '#2b74d6',
  overlay: 'rgba(10,12,11,0.45)',
};

export const palettes: Record<ColorScheme, Palette> = { dark, light };

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const radius = {
  sm: 10,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

/** Card elevation. RN splits shadow (iOS) from elevation (Android). */
export function cardShadow(scheme: ColorScheme) {
  return {
    shadowColor: '#000',
    shadowOpacity: scheme === 'dark' ? 0.45 : 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
  } as const;
}
