import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import {
  useAvailability,
  useCompetitions,
  useHoldBooking,
  useMatchesByVenue,
  usePayBooking,
  useVenue,
  type Slot,
} from '@/api/hooks';
import { TournamentCard } from '@/components/compete/TournamentCard';
import { MatchCard } from '@/components/match/MatchCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Loading, StateMessage } from '@/components/ui/Loading';
import { OsmMap } from '@/components/ui/OsmMap';
import { PitchBanner } from '@/components/ui/PitchBanner';
import { Text } from '@/components/ui/Text';
import type { Venue } from '@/data/types';
import { money } from '@/lib/labels';
import { fonts, radius, spacing } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TABS = ['Home', 'Book', 'Open Matches', 'Competition'] as const;
type Tab = (typeof TABS)[number];

interface DayCell {
  date: string;
  weekday: string;
  month: string;
  day: number;
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

/** Local dates from today through Oct 31 of the current year. */
function buildDates(): DayCell[] {
  const out: DayCell[] = [];
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start.getFullYear(), 9, 31); // October = month 9
  for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    out.push({
      date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      weekday: WEEKDAYS[d.getDay()],
      month: MONTHS[d.getMonth()],
      day: d.getDate(),
    });
  }
  return out;
}

function timeLabel(iso: string): string {
  const d = new Date(iso);
  let h = d.getHours();
  const m = d.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')} ${ampm}`;
}

export default function TurfDetailScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const days = useMemo(buildDates, []);
  const [tab, setTab] = useState<Tab>('Home');
  const [date, setDate] = useState(days[0].date);
  const [selected, setSelected] = useState<Slot | null>(null);

  const venue = useVenue(id);
  const availability = useAvailability(id, date);
  const openMatches = useMatchesByVenue(id);
  const competitions = useCompetitions();
  const hold = useHoldBooking();
  const pay = usePayBooking();

  const busy = hold.isPending || pay.isPending;
  const bookingError =
    hold.error instanceof ApiError
      ? hold.error.message
      : pay.error instanceof ApiError
        ? pay.error.message
        : null;

  async function reserveAndPay() {
    if (!selected || busy) return;
    try {
      const booking = await hold.mutateAsync({
        pitchId: selected.pitchId,
        startAt: selected.startAt,
        endAt: selected.endAt,
      });
      const intent = await pay.mutateAsync(booking.id);
      if (intent?.authorizationUrl) Linking.openURL(intent.authorizationUrl);
    } catch {
      /* surfaced via bookingError */
    }
  }

  if (venue.isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <Loading label="Loading turf" />
      </View>
    );
  }
  if (!venue.data) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <Text variant="h2">Turf not found</Text>
        <Button label="Go back" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }
  const v = venue.data;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: tab === 'Book' ? 130 : insets.bottom + 24 }}>
        <PitchBanner height={insets.top + 150} overlay>
          <Pressable
            onPress={() => router.back()}
            hitSlop={8}
            style={[styles.back, { top: insets.top + spacing.sm, backgroundColor: theme.overlay }]}>
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </Pressable>
          <View style={styles.bannerText}>
            <Text variant="h1" style={{ color: '#fff' }}>
              {v.name}
            </Text>
            <Text variant="caption" style={{ color: '#cdd4ce' }}>
              {v.area} · ★ {v.rating.toFixed(1)} · {v.surface}
            </Text>
          </View>
        </PitchBanner>

        {/* tab bar */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabBar}>
          {TABS.map((t) => {
            const active = tab === t;
            return (
              <Pressable
                key={t}
                onPress={() => setTab(t)}
                style={[styles.tab, { backgroundColor: active ? theme.accent : theme.surface, borderColor: active ? theme.accent : theme.border }]}>
                <Text variant="caption" style={{ color: active ? theme.onAccent : theme.textSecondary, fontFamily: fonts.bold }}>
                  {t}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.content}>
          {tab === 'Home' ? <HomeTab venue={v} /> : null}
          {tab === 'Book' ? (
            <>
              <FlatList
                horizontal
                data={days}
                keyExtractor={(d) => d.date}
                showsHorizontalScrollIndicator={false}
                style={styles.bleed}
                contentContainerStyle={styles.dayStrip}
                renderItem={({ item }) => {
                  const active = item.date === date;
                  return (
                    <Pressable
                      onPress={() => {
                        setDate(item.date);
                        setSelected(null);
                      }}
                      style={[styles.dayCell, { backgroundColor: active ? theme.accent : theme.surface, borderColor: active ? theme.accent : theme.border }]}>
                      <Text variant="label" style={{ color: active ? theme.onAccent : theme.textMuted }}>
                        {item.weekday}
                      </Text>
                      <Text style={[styles.dayNum, { color: active ? theme.onAccent : theme.textPrimary }]}>
                        {item.day}
                      </Text>
                      <Text variant="caption" style={{ color: active ? theme.onAccent : theme.textMuted }}>
                        {item.month}
                      </Text>
                    </Pressable>
                  );
                }}
              />

              <Text style={styles.section}>AVAILABLE SLOTS</Text>
              {availability.isLoading ? (
                <Loading />
              ) : availability.isError ? (
                <StateMessage message="Couldn't load availability." />
              ) : (availability.data?.length ?? 0) === 0 ? (
                <StateMessage message="No open slots on this day. Try another." />
              ) : (
                <View style={styles.slots}>
                  {availability.data!.map((s) => {
                    const isSel = selected?.pitchId === s.pitchId && selected?.startAt === s.startAt;
                    return (
                      <Pressable
                        key={`${s.pitchId}-${s.startAt}`}
                        onPress={() => setSelected(s)}
                        style={[styles.slot, { backgroundColor: isSel ? 'rgba(200,255,60,0.14)' : theme.surface, borderColor: isSel ? theme.accent : theme.border }]}>
                        <Text variant="bodyStrong" color={isSel ? 'accent' : 'primary'}>
                          {timeLabel(s.startAt)}
                        </Text>
                        <Text variant="caption" color="muted">
                          {s.pitchName}
                        </Text>
                        <View style={styles.slotFooter}>
                          <Text style={[styles.slotPrice, { color: theme.accentText }]}>{money(s.price)}</Text>
                          {s.dynamicPricing === 'LAST_MINUTE' ? <Badge label="Deal" tone="success" /> : null}
                          {s.dynamicPricing === 'PEAK' ? <Badge label="Peak" tone="warning" /> : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </>
          ) : null}

          {tab === 'Open Matches' ? (
            openMatches.isLoading ? (
              <Loading label="Loading games" />
            ) : (openMatches.data?.length ?? 0) === 0 ? (
              <StateMessage message="No open games at this turf right now." />
            ) : (
              <View style={styles.list}>
                {openMatches.data!.map((m) => (
                  <MatchCard key={m.id} match={m} />
                ))}
              </View>
            )
          ) : null}

          {tab === 'Competition' ? (
            competitions.isLoading ? (
              <Loading />
            ) : (competitions.data?.length ?? 0) === 0 ? (
              <StateMessage message="No competitions yet." />
            ) : (
              <View style={styles.list}>
                {competitions.data!.map((t) => (
                  <TournamentCard key={t.id} tournament={t} />
                ))}
              </View>
            )
          ) : null}
        </View>
      </ScrollView>

      {tab === 'Book' ? (
        <View
          style={[styles.bottomBar, { backgroundColor: theme.bgElevated, borderTopColor: theme.border, paddingBottom: insets.bottom + spacing.md }]}>
          <View style={styles.flex}>
            {selected ? (
              <>
                <Text variant="caption" color="muted">
                  {timeLabel(selected.startAt)} · {selected.pitchName}
                </Text>
                <Text variant="h2">{money(selected.price)}</Text>
              </>
            ) : (
              <Text variant="caption" color="muted">
                Select a slot to book
              </Text>
            )}
            {bookingError ? (
              <Text variant="caption" color="danger">
                {bookingError}
              </Text>
            ) : pay.isSuccess ? (
              <Text variant="caption" color="success">
                ✓ Held — finish payment in checkout
              </Text>
            ) : null}
          </View>
          <Button
            label="Reserve & pay"
            size="lg"
            icon="card"
            disabled={!selected}
            loading={busy}
            onPress={reserveAndPay}
          />
        </View>
      ) : null}
    </View>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.action, { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}>
      <View style={[styles.actionIcon, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Ionicons name={icon} size={20} color={theme.accent} />
      </View>
      <Text variant="caption" color="secondary" style={styles.actionLabel}>
        {label}
      </Text>
    </Pressable>
  );
}

function HomeTab({ venue }: { venue: Venue }) {
  const theme = useAppTheme();
  const hasCoords = venue.latitude != null && venue.longitude != null;

  return (
    <View style={styles.homeTab}>
      <View style={styles.locRow}>
        <Ionicons name="location" size={16} color={theme.accent} />
        <Text variant="bodyStrong" style={styles.flex}>
          {venue.area}
        </Text>
      </View>

      <View style={styles.actions}>
        <ActionButton
          icon="navigate"
          label="Directions"
          disabled={!hasCoords}
          onPress={() =>
            Linking.openURL(
              `https://www.google.com/maps/dir/?api=1&destination=${venue.latitude},${venue.longitude}`,
            )
          }
        />
        <ActionButton
          icon="globe-outline"
          label="Web"
          onPress={() =>
            Linking.openURL(
              venue.website ??
                venue.instagram ??
                `https://www.google.com/search?q=${encodeURIComponent(`${venue.name} ${venue.area}`)}`,
            )
          }
        />
        <ActionButton
          icon="call"
          label="Call"
          disabled={!venue.phone}
          onPress={() => venue.phone && Linking.openURL(`tel:${venue.phone}`)}
        />
      </View>

      {hasCoords ? (
        <OsmMap
          markers={[{ lat: venue.latitude!, lng: venue.longitude!, label: venue.name }]}
          height={240}
          radius={0}
          style={styles.fullMap}
        />
      ) : (
        <StateMessage message="Location not available for this turf." />
      )}

      <Text style={styles.section}>AMENITIES</Text>
      <View style={styles.amenities}>
        {venue.amenities.length > 0 ? (
          venue.amenities.map((a) => (
            <View key={a} style={[styles.tag, { backgroundColor: theme.surfaceAlt }]}>
              <Text variant="caption" color="secondary">
                {a}
              </Text>
            </View>
          ))
        ) : (
          <Text variant="caption" color="muted">
            No amenities listed.
          </Text>
        )}
      </View>

      <Text style={styles.section}>PITCH</Text>
      <View style={styles.amenities}>
        <View style={[styles.tag, { backgroundColor: theme.surfaceAlt }]}>
          <Text variant="caption" color="secondary">
            {venue.surface}
          </Text>
        </View>
        {venue.sizes.map((s) => (
          <View key={s} style={[styles.tag, { backgroundColor: theme.surfaceAlt }]}>
            <Text variant="caption" color="secondary">
              {s}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  back: {
    position: 'absolute',
    left: spacing.lg,
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerText: { position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: spacing.lg },
  tabBar: { paddingHorizontal: 20, paddingVertical: spacing.md, gap: spacing.sm },
  tab: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  content: { paddingHorizontal: 20 },
  homeTab: { gap: spacing.sm },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1, alignItems: 'center', gap: 6 },
  actionIcon: {
    alignSelf: 'stretch',
    height: 52,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {},
  fullMap: { marginHorizontal: -20, marginTop: spacing.lg },
  section: { fontFamily: fonts.display, fontSize: 15, letterSpacing: 1, marginTop: spacing.xl, marginBottom: spacing.md },
  amenities: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  tag: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm },
  bleed: { marginHorizontal: -20 },
  dayStrip: { paddingHorizontal: 20, gap: spacing.sm, paddingTop: spacing.xs },
  dayCell: {
    width: 58,
    alignItems: 'center',
    gap: 2,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dayNum: { fontFamily: fonts.display, fontSize: 20 },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  slot: {
    width: '31%',
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  slotFooter: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  slotPrice: { fontFamily: fonts.extrabold, fontSize: 13 },
  list: { gap: spacing.md },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  flex: { flex: 1, gap: 2 },
});
