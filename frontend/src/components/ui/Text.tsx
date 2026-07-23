import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { useAppTheme } from '@/theme/useAppTheme';
import { fonts, type Palette } from '@/theme/tokens';

type Variant =
  | 'display'
  | 'h1'
  | 'h2'
  | 'title'
  | 'body'
  | 'bodyStrong'
  | 'caption'
  | 'label'
  | 'stat';

/** Palette text roles, plus any raw color string. */
type ColorRole =
  | 'primary'
  | 'secondary'
  | 'muted'
  | 'faint'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'onAccent';

export interface AppTextProps extends RNTextProps {
  variant?: Variant;
  color?: ColorRole | (string & {});
  center?: boolean;
}

// Display variants use Anton (condensed, single-weight) uppercase; body variants
// use the appropriate Archivo weight. Weight is carried by the font file, so we
// set fontFamily rather than fontWeight.
const VARIANT_STYLE: Record<Variant, TextStyle> = {
  // Screen headers ("BOOK A TURF") — Anton, uppercase.
  display: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, letterSpacing: 0.5, textTransform: 'uppercase' },
  // Card / hero titles ("Thursday Night 7s") — Anton, mixed case.
  h1: { fontFamily: fonts.display, fontSize: 25, lineHeight: 27, letterSpacing: 0.3 },
  h2: { fontFamily: fonts.display, fontSize: 19, lineHeight: 22, letterSpacing: 0.3 },
  title: { fontFamily: fonts.display, fontSize: 19, lineHeight: 22, letterSpacing: 0.3 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21 },
  caption: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 17 },
  // Small all-caps labels ("PLAY TONIGHT", "PER PLAYER").
  label: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, letterSpacing: 1, textTransform: 'uppercase' },
  stat: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, letterSpacing: 0.3 },
};

function resolveColor(role: AppTextProps['color'], theme: Palette): string {
  switch (role) {
    case undefined:
    case 'primary':
      return theme.textPrimary;
    case 'secondary':
      return theme.textSecondary;
    case 'muted':
      return theme.textMuted;
    case 'faint':
      return theme.textFaint;
    case 'accent':
      return theme.accentText;
    case 'success':
      return theme.success;
    case 'warning':
      return theme.warning;
    case 'danger':
      return theme.danger;
    case 'info':
      return theme.info;
    case 'onAccent':
      return theme.onAccent;
    default:
      return role;
  }
}

export function Text({ variant = 'body', color, center, style, ...rest }: AppTextProps) {
  const theme = useAppTheme();
  return (
    <RNText
      style={[
        VARIANT_STYLE[variant],
        { color: resolveColor(color, theme) },
        center && { textAlign: 'center' },
        style,
      ]}
      {...rest}
    />
  );
}
