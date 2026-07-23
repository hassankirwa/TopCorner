import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

interface ScreenProps {
  children: ReactNode;
  /** Wrap content in a vertical ScrollView (default true). */
  scroll?: boolean;
  /** Horizontal padding on the content (default true). */
  padded?: boolean;
  /** Extra bottom padding, e.g. to clear a floating tab bar. */
  bottomInset?: number;
  contentStyle?: ViewStyle;
}

export function Screen({
  children,
  scroll = true,
  padded = true,
  bottomInset = 0,
  contentStyle,
}: ScreenProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();

  const content: ViewStyle = {
    paddingTop: insets.top + spacing.md,
    paddingBottom: insets.bottom + bottomInset + spacing.xl,
    paddingHorizontal: padded ? 20 : 0,
  };

  return (
    <View style={styles.flex}>
      <LinearGradient
        colors={theme.bgGradient}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
      />
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[content, contentStyle]}
          showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, content, contentStyle]}>{children}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
