import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { PitchBanner } from '@/components/ui/PitchBanner';
import { Text } from '@/components/ui/Text';
import type { Venue } from '@/data/types';
import { dist, money } from '@/lib/labels';
import { fonts } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

interface TurfCardProps {
  venue: Venue;
  /** Full detail (Book list) vs compact (Home carousel). */
  full?: boolean;
  width?: number;
  onPress?: () => void;
}

export function TurfCard({ venue, full, width, onPress }: TurfCardProps) {
  const theme = useAppTheme();

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.border },
        width ? { width } : null,
      ]}>
      <PitchBanner height={full ? 130 : 104}>
        <View style={styles.fav}>
          <Ionicons
            name={venue.favorite ? 'heart' : 'heart-outline'}
            size={16}
            color={venue.favorite ? theme.danger : '#fff'}
          />
        </View>
        <View style={styles.badges}>
          <View style={styles.badge}>
            <Text style={[styles.badgeText, { color: theme.accent }]}>★ {venue.rating.toFixed(1)}</Text>
          </View>
          <View style={styles.badge}>
            <Text style={[styles.badgeText, { color: '#fff', fontFamily: fonts.semibold }]}>
              {dist(venue.distanceKm)}
            </Text>
          </View>
        </View>
      </PitchBanner>

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <View style={styles.flex}>
            <Text style={[styles.name, { color: theme.textPrimary }]} numberOfLines={1}>
              {venue.name}
            </Text>
            <Text style={[styles.sub, { color: theme.textMuted }]} numberOfLines={1}>
              {venue.area} · {full ? venue.sizes.join(' · ') : dist(venue.distanceKm)}
            </Text>
          </View>
          <View style={styles.priceCol}>
            <Text style={[styles.price, { color: theme.accentText }]}>{money(venue.pricePerHour)}</Text>
            <Text style={[styles.per, { color: theme.textMuted }]}>{full ? 'per hour' : '/hr'}</Text>
          </View>
        </View>

        {full ? (
          <>
            <View style={styles.tags}>
              <View style={[styles.tag, { backgroundColor: theme.surfaceAlt }]}>
                <Text variant="caption" style={{ color: theme.textSecondary }}>
                  {venue.surface}
                </Text>
              </View>
              <View style={[styles.tag, { backgroundColor: theme.surfaceAlt }]}>
                <Text variant="caption" style={{ color: theme.textSecondary }}>
                  {venue.amenities.slice(1, 4).join(' · ')}
                </Text>
              </View>
            </View>
            {venue.nextSlots.length > 0 ? (
              <View style={styles.nextRow}>
                <Text style={[styles.next, { color: theme.textMuted }]}>Next:</Text>
                {venue.nextSlots.map((slot) => (
                  <View key={slot} style={[styles.slot, { backgroundColor: 'rgba(200,255,60,0.12)' }]}>
                    <Text style={[styles.slotText, { color: theme.accent }]}>{slot}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  fav: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: 'rgba(10,12,11,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badges: { position: 'absolute', left: 10, bottom: 10, flexDirection: 'row', gap: 6 },
  badge: { backgroundColor: 'rgba(10,12,11,0.7)', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontFamily: fonts.extrabold, fontSize: 11 },
  body: { paddingHorizontal: 15, paddingVertical: 13 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  flex: { flex: 1 },
  name: { fontFamily: fonts.extrabold, fontSize: 16 },
  sub: { fontFamily: fonts.body, fontSize: 12, marginTop: 2 },
  priceCol: { alignItems: 'flex-end' },
  price: { fontFamily: fonts.extrabold, fontSize: 16 },
  per: { fontFamily: fonts.body, fontSize: 10 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 11 },
  tag: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7 },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 11 },
  next: { fontFamily: fonts.body, fontSize: 12 },
  slot: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  slotText: { fontFamily: fonts.bold, fontSize: 12 },
});
