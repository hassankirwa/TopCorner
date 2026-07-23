import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import type { Match } from '@/data/types';
import { money } from '@/lib/labels';
import { fonts } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

interface MatchCardProps {
  match: Match;
  /** Fixed width for horizontal carousels; full width when omitted. */
  width?: number;
}

export function MatchCard({ match, width }: MatchCardProps) {
  const theme = useAppTheme();
  const router = useRouter();
  const filled = match.spotsTotal - match.spotsLeft;
  const full = match.spotsLeft === 0;
  const open = () => router.push(`/match/${match.id}`);

  return (
    <Pressable
      onPress={open}
      style={[
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.border },
        width ? { width } : null,
      ]}>
      <View style={styles.topRow}>
        <View style={styles.badges}>
          <View style={[styles.fmt, { backgroundColor: theme.accent }]}>
            <Text style={[styles.fmtText, { color: theme.onAccent }]}>{match.format}</Text>
          </View>
          <Text style={[styles.level, { color: theme.textMuted }]}>{match.skill}</Text>
        </View>
        <View style={styles.priceWrap}>
          <Text style={[styles.price, { color: theme.accentText }]}>{money(match.pricePerPlayer)}</Text>
          <Text style={[styles.per, { color: theme.textMuted }]}> /player</Text>
        </View>
      </View>

      <Text variant="title" style={styles.title} numberOfLines={1}>
        {match.title}
      </Text>
      <Text style={[styles.meta, { color: theme.textMuted }]} numberOfLines={1}>
        {match.venueName} · {match.when}
      </Text>

      <View style={styles.progressRow}>
        <ProgressBar value={filled / match.spotsTotal} style={styles.progress} />
        <Text style={[styles.count, { color: theme.textSecondary }]}>
          {filled}/{match.spotsTotal}
        </Text>
      </View>

      <View style={styles.bottomRow}>
        {full ? (
          <View style={[styles.needs, { backgroundColor: 'rgba(255,92,92,0.12)' }]}>
            <Text style={[styles.needsText, { color: theme.danger }]}>Match full</Text>
          </View>
        ) : (
          <View style={[styles.needs, { backgroundColor: 'rgba(255,207,77,0.1)' }]}>
            <Text style={[styles.needsText, { color: theme.warning }]}>Needs: {match.needsSummary}</Text>
          </View>
        )}
        <Pressable
          onPress={open}
          style={[styles.join, { backgroundColor: full ? theme.surfaceAlt : theme.accent, borderColor: 'rgba(200,255,60,0.3)' }]}>
          <Text style={[styles.joinText, { color: full ? theme.textPrimary : theme.onAccent }]}>
            {full ? 'Waitlist' : 'Join'}
          </Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 15 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  fmt: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  fmtText: { fontFamily: fonts.extrabold, fontSize: 10 },
  level: { fontFamily: fonts.body, fontSize: 12 },
  priceWrap: { flexDirection: 'row', alignItems: 'baseline' },
  price: { fontFamily: fonts.extrabold, fontSize: 16 },
  per: { fontFamily: fonts.medium, fontSize: 11 },
  title: { marginTop: 10 },
  meta: { fontFamily: fonts.body, fontSize: 13, marginTop: 3 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  progress: { flex: 1 },
  count: { fontFamily: fonts.bold, fontSize: 12 },
  bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  needs: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 9 },
  needsText: { fontFamily: fonts.bold, fontSize: 11 },
  join: { borderRadius: 10, paddingHorizontal: 20, paddingVertical: 9, borderWidth: StyleSheet.hairlineWidth },
  joinText: { fontFamily: fonts.extrabold, fontSize: 13 },
});
