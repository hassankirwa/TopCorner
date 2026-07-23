import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { PitchBanner } from '@/components/ui/PitchBanner';
import { Text } from '@/components/ui/Text';
import type { Tournament } from '@/data/types';
import { money } from '@/lib/labels';
import { radius, spacing } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

export function TournamentCard({ tournament: t }: { tournament: Tournament }) {
  const theme = useAppTheme();
  const statusTone = t.status === 'Registering' ? 'accent' : t.status === 'Full' ? 'neutral' : 'success';

  return (
    <Card padded={false} style={styles.card}>
      <PitchBanner height={90} />
      <View style={styles.body}>
        <View style={styles.pills}>
          <Badge label={t.format} tone="accent" solid />
          <View style={[styles.prize, { backgroundColor: theme.surfaceAlt }]}>
            <Ionicons name="trophy" size={12} color={theme.warning} />
            <Text variant="caption" color="secondary" style={styles.prizeText}>
              {t.prize}
            </Text>
          </View>
        </View>

        <View style={styles.titleRow}>
          <Text variant="title" numberOfLines={1} style={styles.flex}>
            {t.name}
          </Text>
          <Badge label={t.status} tone={statusTone} />
        </View>

        <Text variant="caption" color="secondary">
          {t.venueName} · {t.date}
        </Text>

        <View style={styles.metaRow}>
          <View style={styles.meta}>
            <Ionicons name="people" size={13} color={theme.textMuted} />
            <Text variant="caption" color="secondary">
              {t.teamsJoined}/{t.teamsMax} teams
            </Text>
          </View>
          <View style={styles.meta}>
            <Ionicons name="cash-outline" size={13} color={theme.textMuted} />
            <Text variant="caption" color="secondary">
              {money(t.entryFee)} entry
            </Text>
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  body: { padding: spacing.lg, gap: spacing.sm },
  pills: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  prize: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  prizeText: { fontWeight: '700' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  metaRow: { flexDirection: 'row', gap: spacing.xl, marginTop: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
