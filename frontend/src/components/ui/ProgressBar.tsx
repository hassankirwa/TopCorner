import { StyleSheet, View, type ViewStyle } from 'react-native';

import { radius } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

interface ProgressBarProps {
  /** 0–1. */
  value: number;
  height?: number;
  color?: string;
  style?: ViewStyle;
}

export function ProgressBar({ value, height = 6, color, style }: ProgressBarProps) {
  const theme = useAppTheme();
  const pct = Math.max(0, Math.min(1, value)) * 100;

  return (
    <View
      style={[
        { height, borderRadius: radius.pill, backgroundColor: theme.surfaceAlt, overflow: 'hidden' },
        style,
      ]}>
      <View
        style={[
          styles.fill,
          { width: `${pct}%`, backgroundColor: color ?? theme.accent, borderRadius: radius.pill },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { height: '100%' },
});
