import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { Text } from '@/components/ui/Text';
import { fonts } from '@/theme/tokens';
import { useAppTheme } from '@/theme/useAppTheme';

export default function LoginScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signIn } = useAuth();

  // Prefilled with a seeded account for quick dev sign-in.
  const [identifier, setIdentifier] = useState('mwangi@topcorner.test');
  const [password, setPassword] = useState('Password123!');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await signIn(identifier.trim(), password);
      router.replace('/(tabs)');
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Something went wrong. Try again.';
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['#0f1f14', '#0a0c0b']}
        locations={[0, 0.45]}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.content, { paddingTop: insets.top, paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.logoArea}>
          <View style={[styles.logo, { backgroundColor: theme.accent }]}>
            <Ionicons name="shield" size={32} color={theme.onAccent} />
          </View>
        </View>

        <Text style={styles.headline}>
          GET IN THE{'\n'}
          <Text style={[styles.headline, { color: theme.accent }]}>GAME.</Text>
        </Text>
        <Text style={[styles.sub, { color: theme.textMuted }]}>
          Book pitches, join games near you, and split the cost in seconds.
        </Text>

        <View style={styles.inputs}>
          <TextInput
            value={identifier}
            onChangeText={setIdentifier}
            placeholder="Phone or email"
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
            keyboardType="email-address"
            style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.hairline, color: theme.textPrimary }]}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            placeholderTextColor={theme.textMuted}
            secureTextEntry
            style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.hairline, color: theme.textPrimary }]}
          />
        </View>

        {error ? (
          <Text variant="caption" color="danger" style={styles.error}>
            {error}
          </Text>
        ) : null}

        <Pressable onPress={submit} disabled={busy} style={[styles.primary, { backgroundColor: theme.accent, opacity: busy ? 0.7 : 1 }]}>
          {busy ? (
            <ActivityIndicator color={theme.onAccent} />
          ) : (
            <Text style={[styles.primaryText, { color: theme.onAccent }]}>Continue</Text>
          )}
        </Pressable>

        <View style={styles.divider}>
          <View style={[styles.line, { backgroundColor: theme.border }]} />
          <Text variant="caption" color="faint">
            OR
          </Text>
          <View style={[styles.line, { backgroundColor: theme.border }]} />
        </View>

        <View style={styles.social}>
          <Pressable onPress={submit} style={[styles.socialBtn, { backgroundColor: theme.surface, borderColor: theme.hairline }]}>
            <Text style={[styles.socialText, { color: theme.textPrimary }]}>Continue with Google</Text>
          </Pressable>
          <Pressable onPress={submit} style={[styles.socialBtn, { backgroundColor: theme.surface, borderColor: theme.hairline }]}>
            <Text style={[styles.socialText, { color: theme.textPrimary }]}>Continue with Apple</Text>
          </Pressable>
        </View>

        <Pressable onPress={() => router.push('/register' as never)} style={styles.create}>
          <Text variant="caption" color="muted">
            New here? <Text style={{ color: theme.accent, fontFamily: fonts.bold }}>Create account</Text>
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flex: 1, paddingHorizontal: 26 },
  logoArea: { height: 200, justifyContent: 'flex-end', paddingBottom: 6 },
  logo: { width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  headline: { fontFamily: fonts.display, fontSize: 38, lineHeight: 40, letterSpacing: 0.5, color: '#f2f5f2' },
  sub: { fontFamily: fonts.body, fontSize: 15, marginTop: 12, lineHeight: 22 },
  inputs: { marginTop: 34, gap: 12 },
  input: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 15,
    fontSize: 14,
    fontFamily: fonts.body,
  },
  error: { marginTop: 12 },
  primary: { marginTop: 12, borderRadius: 14, paddingVertical: 17, alignItems: 'center' },
  primaryText: { fontFamily: fonts.extrabold, fontSize: 16 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 22 },
  line: { flex: 1, height: 1 },
  social: { gap: 11 },
  socialBtn: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 14,
    alignItems: 'center',
  },
  socialText: { fontFamily: fonts.semibold, fontSize: 14 },
  create: { alignItems: 'center', marginTop: 26 },
});
