import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useHome, useVenues } from '@/api/hooks';
import { NextGameCard } from '@/components/home/NextGameCard';
import { NextGameEmpty } from '@/components/home/NextGameEmpty';
import { QuickActions } from '@/components/home/QuickActions';
import { TopBar } from '@/components/home/TopBar';
import { MatchCard } from '@/components/match/MatchCard';
import { PlayTonightCard } from '@/components/match/PlayTonightCard';
import { PlayTonightEmpty } from '@/components/match/PlayTonightEmpty';
import { Loading, StateMessage } from '@/components/ui/Loading';
import { Screen } from '@/components/ui/Screen';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TurfCard } from '@/components/venue/TurfCard';

const MATCH_W = 300;
const TURF_W = 220;

export default function HomeScreen() {
  const router = useRouter();
  const home = useHome();
  const venues = useVenues();

  return (
    <Screen bottomInset={12}>
      <TopBar />

      {home.isLoading ? (
        <Loading label="Finding games near you" />
      ) : home.isError ? (
        <StateMessage message="Couldn't load your home feed. Pull to retry." />
      ) : (
        <>
          <View style={styles.hero}>
            {home.data?.playTonight ? (
              <PlayTonightCard match={home.data.playTonight} />
            ) : (
              <PlayTonightEmpty />
            )}
          </View>

          <View style={styles.quick}>
            <QuickActions />
          </View>

          <SectionHeader title="Your next game" />
          {home.data?.nextGame ? (
            <NextGameCard game={home.data.nextGame} />
          ) : (
            <NextGameEmpty />
          )}

          {home.data && home.data.recommended.length > 0 ? (
            <>
              <SectionHeader title="Recommended matches" actionLabel="See all" onAction={() => router.push('/play')} />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.bleed}
                contentContainerStyle={styles.carousel}>
                {home.data.recommended.map((m) => (
                  <MatchCard key={m.id} match={m} width={MATCH_W} />
                ))}
              </ScrollView>
            </>
          ) : null}
        </>
      )}

      <SectionHeader title="Turfs near you" actionLabel="See all" onAction={() => router.push('/book')} />
      {venues.isLoading ? (
        <Loading />
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bleed}
          contentContainerStyle={styles.carousel}>
          {(venues.data ?? []).map((v) => (
            <TurfCard key={v.id} venue={v} width={TURF_W} onPress={() => router.push(`/turf/${v.id}` as never)} />
          ))}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { marginTop: 22 },
  quick: { marginTop: 18 },
  bleed: { marginHorizontal: -20 },
  carousel: { paddingHorizontal: 20, gap: 12 },
});
