import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { fonts, spacing } from '@/theme/tokens';

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Top margin above the header (default 24). */
  topGap?: number;
}

export function SectionHeader({ title, actionLabel, onAction, topGap = 24 }: SectionHeaderProps) {
  return (
    <View style={[styles.row, { marginTop: topGap }]}>
      <Text style={styles.label}>{title.toUpperCase()}</Text>
      {actionLabel ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text variant="caption" color="accent" style={styles.action}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  label: { fontFamily: fonts.display, fontSize: 15, letterSpacing: 1 },
  action: { fontWeight: '700' },
});
