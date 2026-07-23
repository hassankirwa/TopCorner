import { StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/Text';
import { radius, spacing } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

interface StatTileProps {
  value: string | number;
  label: string;
  /** Highlight the value in the accent color. */
  accent?: boolean;
  style?: ViewStyle;
}

/** Dark tile with a big Anton number and a small uppercase label. */
export function StatTile({ value, label, accent, style }: StatTileProps) {
  const theme = useAppTheme();
  return (
    <View
      style={[
        styles.tile,
        { backgroundColor: theme.surface, borderColor: theme.border },
        style,
      ]}>
      <Text variant="stat" color={accent ? 'accent' : 'primary'} style={styles.value}>
        {value}
      </Text>
      <Text variant="label" color="muted" center numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  value: { fontSize: 20, lineHeight: 22 },
});
