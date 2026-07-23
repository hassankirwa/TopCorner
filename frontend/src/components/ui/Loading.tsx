import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { useAppTheme } from '@/theme/useAppTheme';

export function Loading({ label }: { label?: string }) {
  const theme = useAppTheme();
  return (
    <View style={styles.wrap}>
      <ActivityIndicator color={theme.accent} />
      {label ? (
        <Text variant="caption" color="muted" style={styles.label}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

/** Inline message for empty/error states. */
export function StateMessage({ message }: { message: string }) {
  return (
    <Text variant="body" color="secondary" center style={styles.message}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: 48, alignItems: 'center', gap: 10 },
  label: {},
  message: { paddingVertical: 40 },
});
