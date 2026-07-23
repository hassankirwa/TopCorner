import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/Text';
import { radius, spacing } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

interface NeedsPillProps {
  label: string;
  /** Amber "needs" emphasis (default) vs muted neutral. */
  tone?: 'warning' | 'neutral';
  icon?: keyof typeof Ionicons.glyphMap;
  style?: ViewStyle;
}

/** Amber-tinted "Needs 1 midfielder" pill from the design. */
export function NeedsPill({ label, tone = 'warning', icon = 'locate', style }: NeedsPillProps) {
  const theme = useAppTheme();
  const color = tone === 'warning' ? theme.warning : theme.textSecondary;

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: tone === 'warning' ? 'rgba(255,207,77,0.12)' : theme.surfaceAlt,
          borderColor: tone === 'warning' ? 'rgba(255,207,77,0.35)' : theme.border,
        },
        style,
      ]}>
      <Ionicons name={icon} size={13} color={color} />
      <Text variant="caption" style={{ color, fontWeight: '700' }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
