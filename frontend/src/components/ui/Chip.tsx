import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components/ui/Text';
import { fonts, radius, spacing } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

interface ChipProps {
  label: string;
  active?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
}

/** Selectable filter chip (Matches/Explore filters, tab-like segments). */
export function Chip({ label, active, icon, onPress }: ChipProps) {
  const theme = useAppTheme();

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? theme.accent : theme.surfaceAlt,
          borderColor: active ? theme.accent : theme.border,
        },
        pressed && styles.pressed,
      ]}>
      {icon ? (
        <Ionicons
          name={icon}
          size={14}
          color={active ? theme.onAccent : theme.textSecondary}
        />
      ) : null}
      <Text
        variant="caption"
        style={{ color: active ? theme.onAccent : theme.textSecondary, fontFamily: fonts.bold }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.8 },
});
