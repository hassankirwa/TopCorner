import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { useJoinMatch, useMatch, type JoinOutcome } from '@/api/hooks';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Loading } from '@/components/ui/Loading';
import { PitchBanner } from '@/components/ui/PitchBanner';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import type { PositionGroup, PositionNeed, SlotAssignment } from '@/data/types';
import { POSITION_LABEL, balanceTone, dist, money, skillTone } from '@/lib/labels';
import { fonts, radius, spacing } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

/** Human-readable summary of the backend JoinOutcome. */
function joinSummary(o: JoinOutcome): { title: string; ok: boolean } {
  const pos = o.assignedPositionGroup
    ? POSITION_LABEL[o.assignedPositionGroup as keyof typeof POSITION_LABEL] ?? o.assignedPositionGroup
    : null;
  if (o.result?.startsWith('APPROVED')) {
    return { title: pos ? `You're in — assigned ${pos}` : "You're in!", ok: true };
  }
  switch (o.result) {
    case 'WAITLISTED':
      return { title: `Match full — you're #${o.waitlistPosition ?? '?'} on the waitlist`, ok: true };
    case 'PENDING_ORGANIZER':
      return { title: 'Request sent — the organizer will approve you', ok: true };
    case 'REJECTED_SKILL':
      return { title: "Your skill level is outside this match's range", ok: false };
    case 'REJECTED_POSITION':
      return { title: 'No open position fits you in this match', ok: false };
    case 'REJECTED_SUSPENDED':
      return { title: 'Your account cannot join matches right now', ok: false };
    default:
      return { title: o.result ?? 'Joined', ok: true };
  }
}

function DetailTile({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  const theme = useAppTheme();
  return (
    <View style={[styles.detailTile, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text variant="label" color="muted">
        {label}
      </Text>
      <Text variant="stat" color={accent ? 'accent' : 'primary'} style={styles.tileValue}>
        {value}
      </Text>
    </View>
  );
}

function NeedTile({
  need,
  selected,
  onPress,
}: {
  need: PositionNeed;
  selected?: boolean;
  onPress?: () => void;
}) {
  const theme = useAppTheme();
  const open = need.filled < need.total;
  const color = selected ? theme.accent : open ? theme.warning : theme.accent;
  const bg = selected
    ? 'rgba(200,255,60,0.2)'
    : open
      ? 'rgba(255,207,77,0.08)'
      : 'rgba(200,255,60,0.08)';
  return (
    <Pressable
      onPress={open ? onPress : undefined}
      style={[styles.needTile, { backgroundColor: bg, borderColor: color, borderWidth: selected ? 1.5 : 1 }]}>
      <Text variant="label" color="muted">
        {need.group}
      </Text>
      <Text style={[styles.needCount, { color }]}>
        {need.filled}/{need.total}
      </Text>
      <Text variant="caption" style={{ color }}>
        {selected ? 'Picked' : open ? 'Open' : 'Filled'}
      </Text>
    </Pressable>
  );
}

function TeamColumn({ name, slots, tint }: { name: string; slots: SlotAssignment[]; tint: string }) {
  const theme = useAppTheme();
  return (
    <View style={[styles.teamCol, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text variant="label" style={{ color: tint, marginBottom: spacing.sm }}>
        {name}
      </Text>
      {slots.map((slot, i) => (
        <View key={i} style={styles.slotRow}>
          <Text variant="label" color="muted" style={styles.slotGroup}>
            {slot.group}
          </Text>
          <View
            style={[
              styles.slotField,
              {
                backgroundColor: theme.surfaceAlt,
                borderColor: slot.playerName ? theme.border : theme.hairline,
              },
            ]}>
            <Text variant="caption" color={slot.playerName ? 'primary' : 'muted'}>
              {slot.playerName ?? 'Open'}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export default function MatchDetailScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: match, isLoading } = useMatch(id);
  const join = useJoinMatch();
  const [picked, setPicked] = useState<PositionGroup | null>(null);

  if (isLoading) {
    return (
      <View style={[styles.missing, { backgroundColor: theme.bg }]}>
        <Loading label="Loading match" />
      </View>
    );
  }

  if (!match) {
    return (
      <View style={[styles.missing, { backgroundColor: theme.bg }]}>
        <Text variant="h2">Match not found</Text>
        <Button label="Go back" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  const full = match.spotsLeft === 0;
  const filled = match.spotsTotal - match.spotsLeft;
  const hasTeams = match.teamA.length > 0 || match.teamB.length > 0;
  const vacantSlots = match.positionNeeds.flatMap((n) =>
    Array(Math.max(0, n.total - n.filled)).fill(n.group as string),
  ) as string[];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
        <PitchBanner height={insets.top + 96}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={8}
            style={[
              styles.back,
              { top: insets.top + spacing.sm, backgroundColor: theme.overlay },
            ]}>
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </Pressable>
        </PitchBanner>

        <View style={styles.content}>
          <View style={styles.badges}>
            <Badge label={match.format} tone="accent" solid />
            <Badge label={match.skill} tone={skillTone(match.skill)} />
          </View>
          <Text variant="h1" style={styles.title}>
            {match.title}
          </Text>
          <Text variant="caption" color="secondary">
            {match.venueName} · {match.when} · {dist(match.distanceKm)}
          </Text>

          <View style={styles.tileRow}>
            <DetailTile label="Price / player" value={money(match.pricePerPlayer)} accent />
            <DetailTile label="Spots left" value={`${match.spotsLeft}`} />
            <DetailTile label="Level" value={match.skill} />
          </View>

          <Text style={styles.section}>PICK YOUR POSITION</Text>
          <View style={styles.needRow}>
            {match.positionNeeds.map((n) => (
              <NeedTile
                key={n.group}
                need={n}
                selected={picked === n.group}
                onPress={() => setPicked((p) => (p === n.group ? null : n.group))}
              />
            ))}
          </View>
          {match.positionNeeds.length > 0 ? (
            <Text variant="caption" color="muted" style={styles.pickHint}>
              {picked
                ? `You'll join as ${picked}.`
                : 'Tap an open slot to choose — or leave it and we’ll place you automatically.'}
            </Text>
          ) : null}

          <Card style={[styles.balance, { backgroundColor: 'rgba(200,255,60,0.06)', borderColor: 'rgba(200,255,60,0.25)' }]}>
            <View style={styles.balanceHead}>
              <View style={styles.balanceLeft}>
                <Ionicons name="git-compare" size={16} color={theme.accent} />
                <Text variant="bodyStrong">Team balance</Text>
              </View>
              <Badge label={match.balance} tone={balanceTone(match.balance)} />
            </View>
            <ProgressBar value={filled / match.spotsTotal} style={styles.balanceBar} />
            <Text variant="caption" color="secondary">
              Teams are auto-balanced by position and skill when the match fills.
            </Text>
          </Card>

          {hasTeams ? (
            <>
              <Text style={styles.section}>TEAM LAYOUT</Text>
              <View style={styles.teams}>
                <TeamColumn name="Team A" slots={match.teamA} tint={theme.accent} />
                <TeamColumn name="Team B" slots={match.teamB} tint={theme.info} />
              </View>
            </>
          ) : (
            <>
              <Text style={styles.section}>
                SQUAD · {filled}/{match.spotsTotal}
              </Text>
              <Card padded={false}>
                {match.players.map((p, i) => (
                  <View
                    key={p.id}
                    style={[
                      styles.rosterRow,
                      i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border } : null,
                    ]}>
                    <View style={[styles.rosterInitials, { backgroundColor: theme.surfaceAlt }]}>
                      <Text variant="caption" color="secondary" style={styles.rosterInitialsText}>
                        {p.initials}
                      </Text>
                    </View>
                    <Text variant="bodyStrong" style={styles.flex} numberOfLines={1}>
                      {p.name}
                    </Text>
                    <Badge label={p.position} tone="neutral" />
                  </View>
                ))}
                {vacantSlots.map((group, i) => (
                  <View
                    key={`open-${i}`}
                    style={[
                      styles.rosterRow,
                      match.players.length + i > 0
                        ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }
                        : null,
                    ]}>
                    <View style={[styles.rosterInitials, { borderColor: theme.hairline, borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed' }]}>
                      <Ionicons name="add" size={16} color={theme.textMuted} />
                    </View>
                    <Text variant="body" color="muted" style={styles.flex}>
                      Open spot
                    </Text>
                    <Badge label={group} tone="accent" />
                  </View>
                ))}
              </Card>
              <Text variant="caption" color="muted" style={styles.balanceNote}>
                Teams (A/B) are auto-balanced by position and skill once the match fills.
              </Text>
            </>
          )}
        </View>
      </ScrollView>

      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: theme.bgElevated,
            borderTopColor: theme.border,
            paddingBottom: insets.bottom + spacing.md,
          },
        ]}>
        {join.data ? (
          (() => {
            const summary = joinSummary(join.data);
            const payUrl = join.data.payment?.authorizationUrl;
            const payRequired = join.data.payment?.required;
            return (
              <View style={styles.resultBox}>
                <View style={styles.resultRow}>
                  <Ionicons
                    name={summary.ok ? 'checkmark-circle' : 'close-circle'}
                    size={20}
                    color={summary.ok ? theme.success : theme.danger}
                  />
                  <Text variant="bodyStrong" color={summary.ok ? 'success' : 'danger'} style={styles.flex}>
                    {summary.title}
                  </Text>
                </View>
                {payUrl ? (
                  <Button
                    label={`Pay ${money(match.pricePerPlayer)} share`}
                    icon="card"
                    size="lg"
                    fullWidth
                    onPress={() => Linking.openURL(payUrl)}
                  />
                ) : payRequired ? (
                  <Text variant="caption" color="warning">
                    Your {money(match.pricePerPlayer)} share is due — payment couldn&apos;t start (Paystack
                    test keys not set). Retry before the deadline.
                  </Text>
                ) : null}
                {(join.data.warnings ?? []).map((w) => (
                  <Text key={w} variant="caption" color="muted">
                    · {w}
                  </Text>
                ))}
              </View>
            );
          })()
        ) : (
          <>
            <Pressable
              style={[styles.share, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Ionicons name="share-outline" size={20} color={theme.textPrimary} />
            </Pressable>
            <View style={styles.flex}>
              {join.error ? (
                <Text variant="caption" color="danger" style={styles.joinError}>
                  {join.error instanceof ApiError ? join.error.message : 'Could not join. Try again.'}
                </Text>
              ) : null}
              <Button
                label={full ? 'Join waitlist' : 'Join this game'}
                size="lg"
                variant={full ? 'secondary' : 'primary'}
                fullWidth
                loading={join.isPending}
                onPress={() => join.mutate({ id: match.id, positionGroup: picked ?? undefined })}
              />
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  back: {
    position: 'absolute',
    left: spacing.lg,
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { paddingHorizontal: spacing.lg, marginTop: spacing.lg },
  badges: { flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.sm },
  title: { marginBottom: 2 },
  tileRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  detailTile: {
    flex: 1,
    gap: 4,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tileValue: { fontSize: 20, lineHeight: 24 },
  section: { fontFamily: fonts.display, fontSize: 15, letterSpacing: 0.5, textTransform: 'uppercase', marginTop: 20, marginBottom: 12 },
  pickHint: { marginTop: -6, marginBottom: 4 },
  needRow: { flexDirection: 'row', gap: spacing.sm },
  needTile: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  needCount: { fontFamily: fonts.display, fontSize: 20, letterSpacing: 0.3 },
  balance: { marginTop: spacing.lg },
  balanceHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  balanceLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  balanceBar: { marginBottom: spacing.sm },
  teams: { flexDirection: 'row', gap: spacing.sm },
  teamCol: {
    flex: 1,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  slotGroup: { width: 30 },
  slotField: {
    flex: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  share: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinBtn: { flex: 1 },
  flex: { flex: 1 },
  resultBox: { flex: 1, gap: 8 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  joinError: { marginBottom: 8 },
  rosterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  rosterInitials: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rosterInitialsText: { fontFamily: fonts.bold },
  balanceNote: { marginTop: spacing.sm },
});
