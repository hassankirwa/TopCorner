import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/Text';
import { fonts, radius, spacing } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
}

const SIZE: Record<Size, { paddingV: number; paddingH: number; fontSize: number; iconSize: number }> = {
  sm: { paddingV: 8, paddingH: 14, fontSize: 13, iconSize: 15 },
  md: { paddingV: 12, paddingH: 18, fontSize: 15, iconSize: 18 },
  lg: { paddingV: 15, paddingH: 22, fontSize: 16, iconSize: 20 },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  disabled,
  loading,
  fullWidth,
  style,
}: ButtonProps) {
  const theme = useAppTheme();
  const s = SIZE[size];

  const surface: Record<Variant, string> = {
    primary: theme.accent,
    secondary: theme.surfaceAlt,
    ghost: 'transparent',
    danger: theme.danger,
  };
  const content: Record<Variant, string> = {
    primary: theme.onAccent,
    secondary: theme.textPrimary,
    ghost: theme.accentText,
    danger: '#fff',
  };

  const container: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: s.paddingV,
    paddingHorizontal: s.paddingH,
    borderRadius: radius.lg,
    backgroundColor: surface[variant],
    borderWidth: variant === 'ghost' ? StyleSheet.hairlineWidth : 0,
    borderColor: theme.hairline,
    alignSelf: fullWidth ? 'stretch' : 'flex-start',
    opacity: disabled ? 0.45 : 1,
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [container, pressed && styles.pressed, style]}>
      {loading ? (
        <ActivityIndicator size="small" color={content[variant]} />
      ) : (
        <View style={styles.row}>
          {icon ? <Ionicons name={icon} size={s.iconSize} color={content[variant]} /> : null}
          <Text
            style={{
              fontFamily: fonts.bold,
              fontSize: s.fontSize,
              letterSpacing: 0.3,
              color: content[variant],
            }}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
