import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { fonts } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

/** Shown when `/home` returns `upcomingMatches: []` — nothing booked yet. */
export function NextGameEmpty() {
  const theme = useAppTheme();
  const router = useRouter();

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.hairline }]}>
      <View style={[styles.iconBox, { backgroundColor: theme.surfaceAlt }]}>
        <Text style={styles.emoji}>📅</Text>
      </View>
      <View style={styles.textCol}>
        <Text style={styles.title}>Nothing booked yet</Text>
        <Text variant="caption" color="muted" style={styles.sub}>
          Join a match or book a turf and it&apos;ll show up here with a countdown.
        </Text>
      </View>
      <Pressable onPress={() => router.push('/play')} style={[styles.btn, { backgroundColor: theme.accent }]}>
        <Text style={[styles.btnText, { color: theme.onAccent }]}>Find</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    paddingVertical: 22,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  iconBox: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 22 },
  textCol: { flex: 1 },
  title: { fontFamily: fonts.extrabold, fontSize: 14 },
  sub: { marginTop: 2, lineHeight: 16 },
  btn: { borderRadius: 11, paddingHorizontal: 16, paddingVertical: 10 },
  btnText: { fontFamily: fonts.extrabold, fontSize: 13 },
});
