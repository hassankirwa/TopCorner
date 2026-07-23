import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useMatches } from '@/api/hooks';
import { MatchCard } from '@/components/match/MatchCard';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Loading, StateMessage } from '@/components/ui/Loading';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';

const FORMATS = ['5-a-side', '7-a-side', '9-a-side', '11-a-side'];

export default function PlayScreen() {
  const [format, setFormat] = useState('5-a-side');
  const { data: matches, isLoading, isError } = useMatches(format);

  return (
    <Screen bottomInset={16}>
      <View style={styles.header}>
        <Text variant="display">Find a Game</Text>
        <Button label="Create" size="sm" icon="add" />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.chips}>
        {FORMATS.map((f) => (
          <Chip key={f} label={f} active={format === f} onPress={() => setFormat(f)} />
        ))}
      </ScrollView>

      {isLoading ? (
        <Loading label="Loading games" />
      ) : isError ? (
        <StateMessage message="Couldn't load games. Pull to retry." />
      ) : (matches?.length ?? 0) === 0 ? (
        <StateMessage message="No open games right now. Create one or check back soon." />
      ) : (
        <View style={styles.list}>
          {matches!.map((m) => (
            <MatchCard key={m.id} match={m} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  bleed: { marginHorizontal: -20 },
  chips: { paddingHorizontal: 20, gap: spacing.sm },
  list: { gap: spacing.md, marginTop: spacing.lg },
});
