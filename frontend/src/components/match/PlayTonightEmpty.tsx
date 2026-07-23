import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { fonts } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

/** Shown when `/home` returns `playTonight: null` — no match fits tonight. */
export function PlayTonightEmpty() {
  const theme = useAppTheme();
  const router = useRouter();

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.hairline }]}>
      <View style={[styles.iconBox, { backgroundColor: theme.surfaceAlt }]}>
        <Text style={styles.emoji}>🌙</Text>
      </View>
      <Text style={styles.title}>NO MATCH FITS YOU TONIGHT</Text>
      <Text variant="caption" color="muted" center style={styles.sub}>
        We&apos;ll alert you the moment a match opens near you. Meanwhile:
      </Text>
      <View style={styles.actions}>
        <Pressable onPress={() => router.push('/play')} style={[styles.btn, { backgroundColor: theme.accent }]}>
          <Text style={[styles.btnText, { color: theme.onAccent }]}>Browse matches</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/play')}
          style={[styles.btn, { backgroundColor: theme.surfaceAlt, borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth }]}>
          <Text style={[styles.btnText, { color: theme.textPrimary }]}>Create one</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    paddingVertical: 26,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  iconBox: { width: 52, height: 52, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 24 },
  title: { fontFamily: fonts.display, fontSize: 20, marginTop: 14, textAlign: 'center' },
  sub: { marginTop: 6, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16, alignSelf: 'stretch' },
  btn: { flex: 1, alignItems: 'center', borderRadius: 12, paddingVertical: 13 },
  btnText: { fontFamily: fonts.extrabold, fontSize: 14 },
});
