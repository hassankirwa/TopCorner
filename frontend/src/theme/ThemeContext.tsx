import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import type { ColorScheme } from '@/theme/tokens';

interface ThemeMode {
  scheme: ColorScheme;
  toggle: () => void;
  setScheme: (s: ColorScheme) => void;
}

const ThemeContext = createContext<ThemeMode | null>(null);

/**
 * App-level theme mode. Starts from the device color scheme (dark-first) but an
 * in-app toggle can override it, matching the design's sun/moon button.
 */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const device = useColorScheme();
  const [override, setOverride] = useState<ColorScheme | null>(null);
  const scheme: ColorScheme = override ?? (device === 'light' ? 'light' : 'dark');

  const value = useMemo<ThemeMode>(
    () => ({
      scheme,
      toggle: () => setOverride(scheme === 'dark' ? 'light' : 'dark'),
      setScheme: setOverride,
    }),
    [scheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeMode(): ThemeMode {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useThemeMode must be used within AppThemeProvider');
  return ctx;
}
