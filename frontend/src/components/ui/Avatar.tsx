import { StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/Text';
import { fonts } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

interface AvatarProps {
  initials: string;
  size?: number;
  /** Accent ring, e.g. to mark a friend. */
  ring?: boolean;
  /** Solid lime avatar (the current user). */
  accent?: boolean;
  style?: ViewStyle;
}

/** Deterministic hue from initials so avatars are visually distinct. */
function hueFor(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return h;
}

export function Avatar({ initials, size = 40, ring, accent, style }: AvatarProps) {
  const theme = useAppTheme();
  const hue = hueFor(initials);
  const bg = accent ? theme.accent : `hsl(${hue}, 45%, ${theme.scheme === 'dark' ? 28 : 82}%)`;
  const fg = accent ? theme.onAccent : `hsl(${hue}, 70%, ${theme.scheme === 'dark' ? 82 : 30}%)`;

  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          borderWidth: ring ? 2 : 0,
          borderColor: theme.accent,
        },
        style,
      ]}>
      <Text style={{ color: fg, fontFamily: fonts.display, fontSize: size * 0.4, letterSpacing: 0.5 }}>
        {initials}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
});
