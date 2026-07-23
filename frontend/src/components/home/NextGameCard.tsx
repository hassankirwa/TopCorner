import { Pressable, StyleSheet, View } from 'react-native';

import { PitchBanner } from '@/components/ui/PitchBanner';
import { Text } from '@/components/ui/Text';
import type { NextGame } from '@/data/types';
import { dist } from '@/lib/labels';
import { fonts } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

export function NextGameCard({ game }: { game: NextGame }) {
  const theme = useAppTheme();

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <PitchBanner height={96} overlay>
        <View style={styles.bannerBottom}>
          <View style={[styles.timePill, { backgroundColor: 'rgba(10,12,11,0.6)' }]}>
            <Text style={[styles.timeText, { color: theme.accent }]}>{game.when.toUpperCase()}</Text>
          </View>
        </View>
      </PitchBanner>

      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>
          {game.title}
        </Text>
        <Text style={[styles.meta, { color: theme.textMuted }]}>
          {game.venueName} · {game.area} · {dist(game.distanceKm)}
        </Text>

        <View style={styles.actions}>
          <Pressable style={[styles.btn, { backgroundColor: theme.accent }]}>
            <Text style={[styles.btnText, { color: theme.onAccent }]}>Directions</Text>
          </Pressable>
          <Pressable style={[styles.btn, { backgroundColor: theme.surfaceAlt, borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth }]}>
            <Text style={[styles.btnText, { color: theme.textPrimary }]}>
              {game.paid ? 'Payment: Paid ✓' : 'Payment due'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  bannerBottom: { flex: 1, justifyContent: 'flex-end', alignItems: 'flex-start', padding: 12, paddingLeft: 16 },
  timePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  timeText: { fontFamily: fonts.extrabold, fontSize: 12 },
  body: { paddingHorizontal: 16, paddingVertical: 14 },
  title: { fontFamily: fonts.display, fontSize: 19 },
  meta: { fontFamily: fonts.body, fontSize: 13, marginTop: 3 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  btn: { flex: 1, alignItems: 'center', borderRadius: 11, paddingVertical: 12 },
  btnText: { fontFamily: fonts.extrabold, fontSize: 13 },
});
