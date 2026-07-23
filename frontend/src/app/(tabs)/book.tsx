import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { useVenues } from '@/api/hooks';
import { Chip } from '@/components/ui/Chip';
import { Loading, StateMessage } from '@/components/ui/Loading';
import { OsmMap } from '@/components/ui/OsmMap';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { TurfCard } from '@/components/venue/TurfCard';
import { useDeviceLocation } from '@/hooks/useDeviceLocation';
import { haversineKm } from '@/lib/geo';
import { radius, spacing } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

const FORMATS = ['5-a-side', '7-a-side', '9-a-side', '11-a-side'];

export default function BookScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const [format, setFormat] = useState('5-a-side');
  const [query, setQuery] = useState('');
  const [mapView, setMapView] = useState(false);
  const { data: venues, isLoading, isError } = useVenues();
  const { coords } = useDeviceLocation();

  const filtered = (venues ?? [])
    .filter(
      (v) =>
        v.name.toLowerCase().includes(query.toLowerCase()) ||
        v.area.toLowerCase().includes(query.toLowerCase()),
    )
    // Rank closest-first when we have the device location + venue coords.
    .map((v) =>
      coords && v.latitude != null && v.longitude != null
        ? { ...v, distanceKm: Math.round(haversineKm(coords, { latitude: v.latitude, longitude: v.longitude }) * 10) / 10 }
        : v,
    )
    .sort((a, b) => (coords ? a.distanceKm - b.distanceKm : 0));

  const mapMarkers = filtered
    .filter((v) => v.latitude != null && v.longitude != null)
    .map((v) => ({ lat: v.latitude!, lng: v.longitude!, label: v.name, id: v.id }));

  return (
    <Screen bottomInset={16}>
      <Text variant="display" style={styles.title}>
        Book a Turf
      </Text>

      <View style={styles.searchRow}>
        <View style={[styles.search, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="search" size={18} color={theme.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search turfs or areas"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.textPrimary }]}
          />
        </View>
        <Pressable
          onPress={() => setMapView((m) => !m)}
          style={[styles.mapBtn, { backgroundColor: mapView ? theme.accent : theme.surface, borderColor: mapView ? theme.accent : theme.border }]}>
          <Ionicons
            name={mapView ? 'list' : 'map-outline'}
            size={20}
            color={mapView ? theme.onAccent : theme.textPrimary}
          />
        </Pressable>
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

      <View style={styles.countRow}>
        <Text variant="bodyStrong">
          {filtered.length} turfs{' '}
          <Text variant="body" color="muted">
            {coords ? 'closest first' : 'nearby'}
          </Text>
        </Text>
        <View style={styles.filters}>
          <Ionicons name="options-outline" size={15} color={theme.textSecondary} />
          <Text variant="caption" color="secondary">
            Filters
          </Text>
        </View>
      </View>

      {isLoading ? (
        <Loading label="Loading turfs" />
      ) : isError ? (
        <StateMessage message="Couldn't load turfs. Pull to retry." />
      ) : filtered.length === 0 ? (
        <StateMessage message="No turfs match your search." />
      ) : mapView ? (
        mapMarkers.length === 0 ? (
          <StateMessage message="No mapped locations for these turfs." />
        ) : (
          <OsmMap
            markers={mapMarkers}
            height={520}
            radius={0}
            style={styles.fullMap}
            onMarkerPress={(id) => router.push(`/turf/${id}` as never)}
          />
        )
      ) : (
        <View style={styles.list}>
          {filtered.map((v) => (
            <TurfCard key={v.id} venue={v} full onPress={() => router.push(`/turf/${v.id}` as never)} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginBottom: spacing.lg },
  searchRow: { flexDirection: 'row', gap: spacing.sm },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    height: 48,
  },
  input: { flex: 1, fontSize: 15 },
  mapBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bleed: { marginHorizontal: -20, marginTop: spacing.lg },
  chips: { paddingHorizontal: 20, gap: spacing.sm },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
  },
  filters: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  list: { gap: spacing.md, marginTop: spacing.lg },
  fullMap: { marginHorizontal: -20, marginTop: spacing.lg },
});
