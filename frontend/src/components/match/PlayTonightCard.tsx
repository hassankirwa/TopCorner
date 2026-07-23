import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { PitchBanner } from '@/components/ui/PitchBanner';
import { Text } from '@/components/ui/Text';
import type { Match } from '@/data/types';
import { dist, money, needsLine } from '@/lib/labels';
import { fonts } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

interface PlayTonightCardProps {
  match: Match;
}

/** The Home hero — striped pitch + one strong recommendation, one action. */
export function PlayTonightCard({ match }: PlayTonightCardProps) {
  const theme = useAppTheme();
  const router = useRouter();
  const open = () => router.push(`/match/${match.id}`);

  return (
    <Pressable onPress={open} style={styles.card}>
      <PitchBanner fill overlay />
      <View style={styles.content}>
        <View style={styles.tagRow}>
          <View style={[styles.tag, { backgroundColor: theme.accent }]}>
            <Text style={[styles.tagText, { color: theme.onAccent }]}>⚡ PLAY TONIGHT</Text>
          </View>
          <View style={[styles.tag, { backgroundColor: 'rgba(10,12,11,0.5)' }]}>
            <Text style={[styles.tagText, { color: theme.accent, letterSpacing: 0 }]}>
              Matches your position
            </Text>
          </View>
        </View>

        <Text style={styles.title}>{match.title}</Text>
        <Text style={styles.meta}>
          {match.format} · {match.skill} · {match.when}
        </Text>
        <Text style={[styles.meta, styles.meta2]}>
          {match.venueName} · {dist(match.distanceKm)} away
        </Text>

        {match.needsPosition ? (
          <View style={styles.needs}>
            <Text style={styles.needsText}>🎯 {needsLine(match.needsPosition, 1)} — that&apos;s you</Text>
          </View>
        ) : null}

        <View style={styles.footer}>
          <View style={styles.priceWrap}>
            <Text style={styles.price}>{money(match.pricePerPlayer)}</Text>
            <Text style={styles.per}>/player</Text>
          </View>
          <Pressable onPress={open} style={[styles.joinBtn, { backgroundColor: theme.accent }]}>
            <Text style={[styles.joinText, { color: theme.onAccent }]}>Join</Text>
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(200,255,60,0.22)',
    backgroundColor: '#0f2417',
  },
  content: { padding: 20, paddingBottom: 22 },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tag: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7 },
  tagText: { fontFamily: fonts.bold, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  title: { fontFamily: fonts.display, fontSize: 28, color: '#fff', marginTop: 18, lineHeight: 28 },
  meta: { fontFamily: fonts.body, fontSize: 13, color: '#cdd4ce', marginTop: 9 },
  meta2: { marginTop: 3 },
  needs: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 15,
    backgroundColor: 'rgba(255,207,77,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,207,77,0.35)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  needsText: { fontFamily: fonts.extrabold, fontSize: 12, color: '#ffcf4d' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 20 },
  priceWrap: { flexDirection: 'row', alignItems: 'baseline' },
  price: { fontFamily: fonts.display, fontSize: 26, color: '#fff' },
  per: { fontFamily: fonts.semibold, fontSize: 12, color: '#8b968d' },
  joinBtn: { marginLeft: 'auto', borderRadius: 13, paddingHorizontal: 30, paddingVertical: 14 },
  joinText: { fontFamily: fonts.extrabold, fontSize: 15 },
});
