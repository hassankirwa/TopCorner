import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMe } from '@/api/hooks';
import { Avatar } from '@/components/ui/Avatar';
import { Loading } from '@/components/ui/Loading';
import { StatTile } from '@/components/ui/StatTile';
import { Text } from '@/components/ui/Text';
import { POSITION_LABEL } from '@/lib/labels';
import { fonts } from '@/theme/tokens';
import { useThemeMode } from '@/theme/ThemeContext';
import { useAppTheme } from '@/theme/useAppTheme';

function SectionLabel({ children }: { children: string }) {
  return <Text style={styles.sectionLabel}>{children}</Text>;
}

function TrustRow({ emoji, label, value }: { emoji: string; label: string; value: string }) {
  const theme = useAppTheme();
  return (
    <View style={[styles.trustRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text style={styles.emoji}>{emoji}</Text>
      <Text style={[styles.trustLabel, { color: theme.textPrimary }]}>{label}</Text>
      <Text style={[styles.trustValue, { color: theme.accentText }]}>{value}</Text>
    </View>
  );
}

function SettingRow({
  emoji,
  label,
  right,
  divider,
  onPress,
}: {
  emoji: string;
  label: string;
  right?: ReactNode;
  divider?: boolean;
  onPress?: () => void;
}) {
  const theme = useAppTheme();
  return (
    <View
      style={[
        styles.settingRow,
        divider && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
      ]}
      onTouchEnd={onPress}>
      <Text style={styles.emoji}>{emoji}</Text>
      <Text style={[styles.settingLabel, { color: theme.textPrimary }]}>{label}</Text>
      {right ?? <Ionicons name="chevron-forward" size={16} color={theme.textFaint} />}
    </View>
  );
}

export default function ProfileScreen() {
  const theme = useAppTheme();
  const { scheme, toggle } = useThemeMode();
  const insets = useSafeAreaInsets();
  const { data: u } = useMe();

  if (!u) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center' }}>
        <Loading label="Loading profile" />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}>
        {/* header banner */}
        <View style={{ height: insets.top + 110 }}>
          <LinearGradient
            colors={['#12331e', theme.bg]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              styles.bell,
              { top: insets.top + 8, backgroundColor: 'rgba(10,12,11,0.5)' },
            ]}>
            <Ionicons name="notifications-outline" size={19} color="#f2f5f2" />
          </View>
        </View>

        <View style={styles.content}>
          <Avatar initials={u.initials} size={88} accent style={{ borderWidth: 4, borderColor: theme.bg }} />
          <Text variant="display" style={styles.name}>
            {u.name}
          </Text>
          <Text style={[styles.sub, { color: theme.textMuted }]}>
            {POSITION_LABEL[u.position]} · {u.preferredFoot} · {u.area}
          </Text>

          <View style={[styles.trusted, { backgroundColor: 'rgba(200,255,60,0.12)', borderColor: 'rgba(200,255,60,0.3)' }]}>
            <Text style={[styles.trustedText, { color: theme.accent }]}>✓ Trusted player</Text>
            <Text style={[styles.trustedSub, { color: theme.textMuted }]}>· Level provisional</Text>
          </View>

          <View style={styles.statRow}>
            <StatTile value={`${u.reliability}%`} label="Reliability" accent />
            <StatTile value={`${u.attendance}%`} label="Attendance" />
            <StatTile value={`${u.wouldPlay}%`} label="Would play" accent />
            <StatTile value={u.levelScore.toFixed(1)} label="Level" />
          </View>

          <SectionLabel>TRUST &amp; SPORTSMANSHIP</SectionLabel>
          <View style={styles.trustList}>
            <TrustRow emoji="🤝" label="Sportsmanship rating" value={`${u.sportsmanship} / 5`} />
            <TrustRow emoji="⏱️" label="No-shows this season" value={`${u.noShows}`} />
            <TrustRow emoji="🔥" label="Reliability streak" value={`${u.reliabilityStreak} matches`} />
          </View>

          <SectionLabel>MATCH RECORD</SectionLabel>
          <View style={styles.statRow}>
            <StatTile value={u.matchesPlayed} label="Played" />
            <StatTile value={u.wins} label="Wins" />
            <StatTile value={u.mvpAwards} label="MVP" accent />
            <StatTile value={`${u.winRate}%`} label="Win rate" />
          </View>

          <SectionLabel>SETTINGS</SectionLabel>
          <View style={[styles.settingsCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <SettingRow
              emoji={scheme === 'dark' ? '🌙' : '☀️'}
              label="Appearance"
              divider
              onPress={toggle}
              right={
                <View style={styles.appearanceRight}>
                  <Text style={[styles.appearanceName, { color: theme.textMuted }]}>
                    {scheme === 'dark' ? 'Dark' : 'Light'}
                  </Text>
                  <View style={[styles.switch, { backgroundColor: scheme === 'dark' ? theme.surfaceAlt : theme.accent }]}>
                    <View style={[styles.knob, { alignSelf: scheme === 'dark' ? 'flex-start' : 'flex-end' }]} />
                  </View>
                </View>
              }
            />
            <SettingRow
              emoji="💳"
              label="Wallet & payments"
              divider
              right={
                <View style={styles.walletRight}>
                  <Text style={[styles.walletAmt, { color: theme.accentText }]}>$24.00</Text>
                  <Ionicons name="chevron-forward" size={16} color={theme.textFaint} />
                </View>
              }
            />
            <SettingRow emoji="⭐" label="Favorite turfs" divider />
            <SettingRow emoji="📅" label="My activity & bookings" divider />
            <SettingRow emoji="⚙️" label="Settings" />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bell: {
    position: 'absolute',
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { paddingHorizontal: 20, marginTop: -46 },
  name: { marginTop: 12 },
  sub: { fontFamily: fonts.body, fontSize: 13, marginTop: 2 },
  trusted: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
  },
  trustedText: { fontFamily: fonts.extrabold, fontSize: 11 },
  trustedSub: { fontFamily: fonts.body, fontSize: 11 },
  statRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  sectionLabel: {
    fontFamily: fonts.display,
    fontSize: 15,
    marginTop: 22,
    marginBottom: 12,
  },
  trustList: { gap: 9 },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 13,
    borderWidth: StyleSheet.hairlineWidth,
  },
  emoji: { fontSize: 16 },
  trustLabel: { flex: 1, fontFamily: fonts.semibold, fontSize: 13 },
  trustValue: { fontFamily: fonts.extrabold, fontSize: 14 },
  settingsCard: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 15 },
  settingLabel: { flex: 1, fontFamily: fonts.semibold, fontSize: 14 },
  appearanceRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  appearanceName: { fontFamily: fonts.body, fontSize: 13 },
  switch: { width: 46, height: 27, borderRadius: 14, padding: 3, justifyContent: 'center' },
  knob: { width: 21, height: 21, borderRadius: 11, backgroundColor: '#fff' },
  walletRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  walletAmt: { fontFamily: fonts.extrabold, fontSize: 14 },
});
