import type { ReactNode } from 'react';
import { Pressable, View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { cardShadow, radius, spacing } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  /** Use the accent-tinted surface for hero emphasis. */
  elevated?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Card({ children, onPress, elevated, padded = true, style }: CardProps) {
  const theme = useAppTheme();

  const base: ViewStyle = {
    backgroundColor: elevated ? theme.surfaceAlt : theme.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.border,
    padding: padded ? spacing.lg : 0,
    ...cardShadow(theme.scheme),
  };

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [base, pressed && styles.pressed, style]}>
        {children}
      </Pressable>
    );
  }

  return <View style={[base, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
});
