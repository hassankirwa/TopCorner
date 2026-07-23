import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { Text } from '@/components/ui/Text';
import { brand, fonts } from '@/theme/tokens';

export default function SplashRoute() {
  const router = useRouter();
  const { status } = useAuth();
  const [minElapsed, setMinElapsed] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setMinElapsed(true), 1600);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!minElapsed || status === 'loading') return;
    router.replace(status === 'signedIn' ? '/(tabs)' : '/login');
  }, [minElapsed, status, router]);

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['#12331e', '#0a0c0b']}
        locations={[0, 0.6]}
        start={{ x: 0.5, y: 0.15 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.ring, styles.ringTop]} />
      <View style={[styles.ring, styles.ringBottom]} />

      <View style={styles.logo}>
        <Ionicons name="shield" size={52} color={brand.ink} />
      </View>
      <Text style={styles.wordmark}>
        TOP<Text style={[styles.wordmark, { color: brand.lime }]}>CORNER</Text>
      </Text>
      <Text style={styles.tagline}>BOOK · PLAY · COMPETE</Text>

      <ActivityIndicator color={brand.lime} style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0a0c0b' },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 2 },
  ringTop: { top: 90, width: 280, height: 280, borderColor: 'rgba(200,255,60,0.12)' },
  ringBottom: { bottom: 40, width: 520, height: 520, borderColor: 'rgba(200,255,60,0.06)' },
  logo: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: brand.lime,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: brand.lime,
    shadowOpacity: 0.5,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 20 },
    elevation: 12,
  },
  wordmark: {
    fontFamily: fonts.display,
    fontSize: 44,
    lineHeight: 56,
    letterSpacing: 2,
    color: '#f2f5f2',
    marginTop: 26,
    includeFontPadding: true,
    textAlignVertical: 'center',
    paddingHorizontal: 4,
  },
  tagline: { fontFamily: fonts.body, fontSize: 13, letterSpacing: 3, color: '#8b968d', marginTop: 4 },
  spinner: { position: 'absolute', bottom: 66 },
});
