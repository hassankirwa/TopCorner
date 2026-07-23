import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { fonts } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

interface Action {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  href: string;
  amber?: boolean;
}

const ACTIONS: Action[] = [
  { key: 'find', label: 'Find Match', icon: 'football-outline', href: '/play' },
  { key: 'book', label: 'Book Turf', icon: 'calendar-outline', href: '/book' },
  { key: 'create', label: 'Create', icon: 'add', href: '/play' },
  { key: 'compete', label: 'Compete', icon: 'trophy-outline', href: '/compete', amber: true },
];

export function QuickActions() {
  const theme = useAppTheme();
  const router = useRouter();

  return (
    <View style={styles.row}>
      {ACTIONS.map((a) => (
        <Pressable
          key={a.key}
          onPress={() => router.push(a.href as never)}
          style={({ pressed }) => [
            styles.tile,
            { backgroundColor: theme.surface, borderColor: theme.border },
            pressed && styles.pressed,
          ]}>
          <Ionicons name={a.icon} size={24} color={a.amber ? theme.warning : theme.accent} />
          <Text style={[styles.label, { color: theme.textPrimary }]}>{a.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.7 },
  label: { fontFamily: fonts.bold, fontSize: 11 },
});
