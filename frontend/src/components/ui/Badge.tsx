import { StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/Text';
import { radius, spacing } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  /** Solid fill instead of tinted. */
  solid?: boolean;
  style?: ViewStyle;
}

/** Blend a hex color toward transparency for tinted backgrounds. */
function tint(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function Badge({ label, tone = 'neutral', solid, style }: BadgeProps) {
  const theme = useAppTheme();

  const toneColor: Record<BadgeTone, string> = {
    neutral: theme.textSecondary,
    accent: theme.accent,
    success: theme.success,
    warning: theme.warning,
    danger: theme.danger,
    info: theme.info,
  };
  const color = toneColor[tone];

  const bg = solid ? color : tone === 'neutral' ? theme.surfaceAlt : tint(color, 0.16);
  const fg = solid
    ? tone === 'accent'
      ? theme.onAccent
      : '#fff'
    : tone === 'neutral'
      ? theme.textSecondary
      : color;

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: bg },
        style,
      ]}>
      <Text variant="label" style={{ color: fg, letterSpacing: 0.3 }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
});
