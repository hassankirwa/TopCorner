import { palettes, type Palette } from '@/theme/tokens';
import { useThemeMode } from '@/theme/ThemeContext';

/** Active palette for the current app theme mode (toggle-aware, dark-first). */
export function useAppTheme(): Palette {
  const { scheme } = useThemeMode();
  return palettes[scheme];
}
