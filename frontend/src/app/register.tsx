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

export default function RegisterScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { register, verifyOtp } = useAuth();

  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [devHint, setDevHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const inputStyle = [
    styles.input,
    { backgroundColor: theme.surface, borderColor: theme.hairline, color: theme.textPrimary },
  ];

  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const submitForm = () =>
    run(async () => {
      const { devCode } = await register({ email: email.trim(), password, displayName: name.trim() });
      if (devCode) {
        setCode(devCode);
        setDevHint(`Dev OTP: ${devCode}`);
      }
      setStep('otp');
    });

  const submitOtp = () =>
    run(async () => {
      await verifyOtp(email.trim(), code.trim());
      router.replace('/onboarding');
    });

  return (
    <View style={styles.root}>
      <LinearGradient colors={['#0f1f14', '#0a0c0b']} locations={[0, 0.45]} style={StyleSheet.absoluteFill} />
      <View style={[styles.content, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 20 }]}>
        <View style={[styles.logo, { backgroundColor: theme.accent }]}>
          <Ionicons name="shield" size={28} color={theme.onAccent} />
        </View>
        <Text style={styles.headline}>{step === 'form' ? 'CREATE\nACCOUNT' : 'VERIFY\nCODE'}</Text>
        <Text style={[styles.sub, { color: theme.textMuted }]}>
          {step === 'form'
            ? 'Join TopCorner in a few seconds.'
            : `Enter the 6-digit code sent to ${email}.`}
        </Text>

        <View style={styles.inputs}>
          {step === 'form' ? (
            <>
              <TextInput value={name} onChangeText={setName} placeholder="Full name" placeholderTextColor={theme.textMuted} style={inputStyle} />
              <TextInput value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={theme.textMuted} autoCapitalize="none" keyboardType="email-address" style={inputStyle} />
              <TextInput value={password} onChangeText={setPassword} placeholder="Password (min 8)" placeholderTextColor={theme.textMuted} secureTextEntry style={inputStyle} />
            </>
          ) : (
            <TextInput value={code} onChangeText={setCode} placeholder="123456" placeholderTextColor={theme.textMuted} keyboardType="number-pad" maxLength={6} style={inputStyle} />
          )}
        </View>

        {devHint ? (
          <Text variant="caption" color="accent" style={styles.hint}>
            {devHint}
          </Text>
        ) : null}
        {error ? (
          <Text variant="caption" color="danger" style={styles.hint}>
            {error}
          </Text>
        ) : null}

        <Pressable
          onPress={step === 'form' ? submitForm : submitOtp}
          disabled={busy}
          style={[styles.primary, { backgroundColor: theme.accent, opacity: busy ? 0.7 : 1 }]}>
          {busy ? (
            <ActivityIndicator color={theme.onAccent} />
          ) : (
            <Text style={[styles.primaryText, { color: theme.onAccent }]}>
              {step === 'form' ? 'Create account' : 'Verify & continue'}
            </Text>
          )}
        </Pressable>

        <Pressable onPress={() => (step === 'otp' ? setStep('form') : router.back())} style={styles.back}>
          <Text variant="caption" color="muted">
            {step === 'otp' ? 'Back' : 'I already have an account'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flex: 1, paddingHorizontal: 26 },
  logo: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  headline: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: 0.5, color: '#f2f5f2', marginTop: 20 },
  sub: { fontFamily: fonts.body, fontSize: 15, marginTop: 12, lineHeight: 22 },
  inputs: { marginTop: 28, gap: 12 },
  input: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 15,
    fontSize: 14,
    fontFamily: fonts.body,
  },
  hint: { marginTop: 12 },
  primary: { marginTop: 16, borderRadius: 14, paddingVertical: 17, alignItems: 'center' },
  primaryText: { fontFamily: fonts.extrabold, fontSize: 16 },
  back: { alignItems: 'center', marginTop: 16 },
});
