import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apiFetch } from '@/api/client';
import { Text } from '@/components/ui/Text';
import { fonts } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

const POSITIONS = ['Goalkeeper', 'Defender', 'Midfielder', 'Winger', 'Striker'] as const;
const LEVELS = ['Beginner', 'Casual', 'Intermediate', 'Competitive', 'Semi-pro'] as const;

// Onboarding labels → backend enums (prisma PositionGroup / SkillLevel).
const POSITION_TO_GROUP: Record<string, string> = {
  Goalkeeper: 'GK',
  Defender: 'DEF',
  Midfielder: 'MID',
  Winger: 'WING',
  Striker: 'ATT',
};
const LEVEL_TO_SKILL: Record<string, string> = {
  Beginner: 'BEGINNER',
  Casual: 'RECREATIONAL',
  Intermediate: 'INTERMEDIATE',
  Competitive: 'COMPETITIVE',
  'Semi-pro': 'ELITE',
};

export default function OnboardingScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [step, setStep] = useState(0);
  const [position, setPosition] = useState('Midfielder');
  const [level, setLevel] = useState('Intermediate');
  const [push, setPush] = useState(true);
  const [location, setLocation] = useState(true);

  const [busy, setBusy] = useState(false);

  async function next() {
    if (step < 2) {
      setStep(step + 1);
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/me/football-profile', {
        method: 'PATCH',
        body: {
          primaryPositionGroup: POSITION_TO_GROUP[position],
          selfDeclaredLevel: LEVEL_TO_SKILL[level],
        },
      });
    } catch {
      // Non-blocking: the profile can be completed later from Settings.
    } finally {
      setBusy(false);
      router.replace('/(tabs)');
    }
  }

  const back = () => (step > 0 ? setStep(step - 1) : router.replace('/login'));

  return (
    <View style={styles.root}>
      <LinearGradient colors={['#0f1f14', '#0a0c0b']} locations={[0, 0.4]} style={StyleSheet.absoluteFill} />
      <View style={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 26 }]}>
        <View style={styles.progress}>
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={[styles.bar, { backgroundColor: i <= step ? theme.accent : theme.surfaceAlt }]}
            />
          ))}
        </View>

        {step === 0 ? (
          <>
            <Text style={styles.title}>WHAT&apos;S YOUR POSITION?</Text>
            <Text style={[styles.sub, { color: theme.textMuted }]}>
              Captains use this to invite you to the right games.
            </Text>
            <View style={styles.chips}>
              {POSITIONS.map((pos) => {
                const active = position === pos;
                return (
                  <Pressable
                    key={pos}
                    onPress={() => setPosition(pos)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.accent : theme.surface,
                        borderColor: active ? theme.accent : theme.hairline,
                      },
                    ]}>
                    <Text style={[styles.chipText, { color: active ? theme.onAccent : theme.textPrimary }]}>
                      {pos}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        {step === 1 ? (
          <>
            <Text style={styles.title}>WHAT&apos;S YOUR LEVEL?</Text>
            <Text style={[styles.sub, { color: theme.textMuted }]}>
              We&apos;ll match you to balanced games.
            </Text>
            <View style={styles.levels}>
              {LEVELS.map((lvl) => {
                const active = level === lvl;
                return (
                  <Pressable
                    key={lvl}
                    onPress={() => setLevel(lvl)}
                    style={[
                      styles.level,
                      {
                        backgroundColor: active ? theme.accent : theme.surface,
                        borderColor: active ? theme.accent : theme.hairline,
                      },
                    ]}>
                    <Text style={[styles.levelText, { color: active ? theme.onAccent : theme.textPrimary }]}>
                      {lvl}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Text style={styles.title}>STAY IN THE LOOP</Text>
            <Text style={[styles.sub, { color: theme.textMuted }]}>
              Turn on alerts for game invites, payments and match reminders.
            </Text>
            <View style={styles.toggles}>
              <ToggleRow
                emoji="🔔"
                tint="rgba(200,255,60,0.14)"
                label="Push notifications"
                on={push}
                onToggle={() => setPush(!push)}
              />
              <ToggleRow
                emoji="📍"
                tint="rgba(77,163,255,0.14)"
                label="Location — find nearby turfs"
                on={location}
                onToggle={() => setLocation(!location)}
              />
            </View>
          </>
        ) : null}

        <View style={styles.spacer} />

        <Pressable onPress={next} disabled={busy} style={[styles.cta, { backgroundColor: theme.accent, opacity: busy ? 0.7 : 1 }]}>
          <Text style={[styles.ctaText, { color: theme.onAccent }]}>
            {step < 2 ? 'Continue' : 'Enter TOPCORNER'}
          </Text>
        </Pressable>
        <Pressable onPress={back} style={styles.back}>
          <Text variant="caption" color="muted">
            Back
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function ToggleRow({
  emoji,
  tint,
  label,
  on,
  onToggle,
}: {
  emoji: string;
  tint: string;
  label: string;
  on: boolean;
  onToggle: () => void;
}) {
  const theme = useAppTheme();
  return (
    <View style={[styles.toggleRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={[styles.toggleIcon, { backgroundColor: tint }]}>
        <Text style={{ fontSize: 18 }}>{emoji}</Text>
      </View>
      <Text variant="bodyStrong" style={styles.flex}>
        {label}
      </Text>
      <Pressable
        onPress={onToggle}
        style={[styles.switch, { backgroundColor: on ? theme.accent : theme.surfaceAlt }]}>
        <View
          style={[
            styles.knob,
            { backgroundColor: on ? theme.onAccent : theme.textMuted, alignSelf: on ? 'flex-end' : 'flex-start' },
          ]}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flex: 1, paddingHorizontal: 26 },
  progress: { flexDirection: 'row', gap: 6, marginBottom: 28 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  title: { fontFamily: fonts.display, fontSize: 30, color: '#f2f5f2' },
  sub: { fontFamily: fonts.body, fontSize: 14, marginTop: 8, marginBottom: 24 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  chipText: { fontFamily: fonts.bold, fontSize: 14 },
  levels: { gap: 10 },
  level: { paddingHorizontal: 18, paddingVertical: 16, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  levelText: { fontFamily: fonts.bold, fontSize: 15 },
  toggles: { gap: 12 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  toggleIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  switch: { width: 44, height: 26, borderRadius: 14, padding: 3, justifyContent: 'center' },
  knob: { width: 20, height: 20, borderRadius: 10 },
  spacer: { flex: 1 },
  cta: { borderRadius: 14, paddingVertical: 17, alignItems: 'center' },
  ctaText: { fontFamily: fonts.extrabold, fontSize: 16 },
  back: { alignItems: 'center', marginTop: 12 },
});
