import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { useMe } from '@/api/hooks';
import { Avatar } from '@/components/ui/Avatar';
import { Text } from '@/components/ui/Text';
import { fonts, spacing } from '@/theme/tokens';
import { useThemeMode } from '@/theme/ThemeContext';
import { useAppTheme } from '@/theme/useAppTheme';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function IconButton({
  name,
  onPress,
}: {
  name: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
}) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Ionicons name={name} size={20} color={theme.textPrimary} />
    </Pressable>
  );
}

export function TopBar() {
  const theme = useAppTheme();
  const { scheme, toggle } = useThemeMode();
  const { data: user } = useMe();

  return (
    <View style={styles.row}>
      <View style={styles.left}>
        <Avatar initials={user?.initials ?? '··'} size={48} accent />
        <View style={styles.greeting}>
          <Text style={styles.hey}>Hey, {user?.firstName ?? 'there'}</Text>
          <View style={styles.sub}>
            <Text variant="caption" color="muted" style={styles.subText}>
              {greeting()}
              {user?.area ? ' · ' : ''}
            </Text>
            {user?.area ? (
              <>
                <Ionicons name="location" size={11} color={theme.textSecondary} />
                <Text variant="caption" style={{ color: theme.textSecondary, fontFamily: fonts.bold }}>
                  {' '}
                  {user.area}{' '}
                </Text>
                <Ionicons name="chevron-down" size={11} color={theme.textSecondary} />
              </>
            ) : null}
          </View>
        </View>
      </View>

      <View style={styles.actions}>
        <IconButton name={scheme === 'dark' ? 'sunny-outline' : 'moon-outline'} onPress={toggle} />
        <View>
          <IconButton name="notifications-outline" />
          <View style={[styles.dot, { backgroundColor: theme.accent, borderColor: theme.bg }]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  left: { flexDirection: 'row', alignItems: 'center', gap: 13, flex: 1 },
  greeting: { gap: 4, flex: 1 },
  hey: {
    fontFamily: fonts.display,
    fontSize: 22,
    letterSpacing: 0.5,
    lineHeight: 22,
    textTransform: 'uppercase',
  },
  sub: { flexDirection: 'row', alignItems: 'center' },
  subText: { lineHeight: 14 },
  actions: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 2,
  },
});
