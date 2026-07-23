import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCompetitions } from '@/api/hooks';
import { TournamentCard } from '@/components/compete/TournamentCard';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Loading, StateMessage } from '@/components/ui/Loading';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { leagues } from '@/data/mock';
import { fonts, spacing } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

function Segment({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.segment, { backgroundColor: active ? theme.accent : theme.surface }]}>
      <Text style={[styles.segmentText, { color: active ? theme.onAccent : theme.textSecondary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function CompeteScreen() {
  const theme = useAppTheme();
  const [tab, setTab] = useState<'Tournaments' | 'Leagues'>('Tournaments');
  const { data: tournaments, isLoading, isError } = useCompetitions();

  return (
    <Screen bottomInset={16}>
      <Text variant="display" style={styles.title}>
        Compete
      </Text>

      <View style={styles.tabs}>
        <Segment label="Tournaments" active={tab === 'Tournaments'} onPress={() => setTab('Tournaments')} />
        <Segment label="Leagues" active={tab === 'Leagues'} onPress={() => setTab('Leagues')} />
      </View>

      {tab === 'Tournaments' ? (
        isLoading ? (
          <Loading label="Loading competitions" />
        ) : isError ? (
          <StateMessage message="Couldn't load competitions." />
        ) : (tournaments?.length ?? 0) === 0 ? (
          <StateMessage message="No competitions open right now." />
        ) : (
          <View style={styles.list}>
            {tournaments!.map((t) => (
              <TournamentCard key={t.id} tournament={t} />
            ))}
          </View>
        )
      ) : (
        <View style={styles.list}>
          {leagues.map((l) => (
            <Card key={l.id}>
              <View style={styles.leagueRow}>
                <View style={[styles.leagueIcon, { backgroundColor: theme.surfaceAlt }]}>
                  <Ionicons name="podium" size={20} color={theme.accent} />
                </View>
                <View style={styles.flex}>
                  <Text variant="title" numberOfLines={1}>
                    {l.name}
                  </Text>
                  <Text variant="caption" color="secondary">
                    {l.format} · {l.teams} teams · {l.matchday}
                  </Text>
                </View>
                {l.position ? <Badge label={`#${l.position}`} tone="accent" /> : null}
              </View>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginBottom: spacing.md },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: spacing.lg },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 12 },
  segmentText: { fontFamily: fonts.extrabold, fontSize: 13 },
  list: { gap: spacing.md },
  leagueRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  leagueIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
});
