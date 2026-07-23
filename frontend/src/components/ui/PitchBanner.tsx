import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

interface PitchBannerProps {
  height?: number;
  radius?: number;
  /** Dark bottom gradient for legible overlaid text (hero, next game). */
  overlay?: boolean;
  /** Absolutely fill the parent instead of using a fixed height. */
  fill?: boolean;
  children?: ReactNode;
  style?: ViewStyle;
}

// Exact stripe colors from the design source
// (repeating-linear-gradient(112deg,#1b7040 0 16px,#155a34 16px 32px)).
const BASE = '#155a34';
const BAND = '#1b7040';
const BAND_W = 17;
const GAP = 15;

/** Diagonal-striped green "pitch" banner — turf/tournament cards, hero, header. */
export function PitchBanner({
  height = 108,
  radius = 0,
  overlay,
  fill,
  children,
  style,
}: PitchBannerProps) {
  const h = fill ? 520 : height;
  const period = BAND_W + GAP;
  const count = Math.ceil((360 + h) / period) + 2;

  return (
    <View
      style={[
        fill
          ? { ...StyleSheet.absoluteFillObject, overflow: 'hidden', backgroundColor: BASE }
          : { height, borderRadius: radius, overflow: 'hidden', backgroundColor: BASE },
        style,
      ]}>
      {Array.from({ length: count }).map((_, i) => (
        <View
          key={i}
          style={[
            styles.band,
            { left: -120 + i * period, top: -h * 0.8, height: h * 2.6, backgroundColor: BAND },
          ]}
        />
      ))}
      {overlay ? (
        <LinearGradient
          colors={['rgba(10,20,13,0.30)', 'rgba(10,14,11,0.86)', 'rgba(10,14,11,0.97)']}
          locations={[0, 0.62, 1]}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {children ? <View style={styles.content}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    position: 'absolute',
    width: BAND_W,
    transform: [{ rotate: '22deg' }],
  },
  content: { ...StyleSheet.absoluteFillObject },
});
