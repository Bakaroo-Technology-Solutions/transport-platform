import { requestErrorMessage } from '@utils/requestError';
import { useSubmissionGuard } from '@hooks/useSubmissionGuard';
import { useEffect, useRef, useState } from 'react';
import { useThemedStyles } from '@theme/ThemeProvider';
import { useBrandingColors } from '@theme/BrandingContext';
import type { BrandColors } from '@theme/branding';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { mobileDefaultRoute } from '@auth/access';
import { useAuth } from '@auth/AuthContext';
import { AuthFrame } from '@components/AuthFrame';
import { AppInput, AppButton } from '@components/ui';
import { Spacing, Typography } from '@theme/tokens';
export default function LoginPage() {
  const colors = useBrandingColors();
  const submission = useSubmissionGuard();
  const styles = useThemedStyles(createStyles);
  const { signIn } = useAuth();
  const router = useRouter();
  const passwordInput = useRef<TextInput>(null);
  const codeInput = useRef<TextInput>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => {
    if (mfaRequired) codeInput.current?.focus();
  }, [mfaRequired]);

  function resetMfaChallenge() {
    setMfaRequired(false);
    setMfaCode('');
  }

  async function submit() {
    setSubmitted(true); setError('');
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim()) || !password || loading) return;
    if (!submission.begin()) return;
    setLoading(true);
    try { const session = await signIn({ email: email.trim().toLowerCase(), password, mfaCode: mfaRequired ? mfaCode.trim() || undefined : undefined }); router.replace(mobileDefaultRoute(session) as never); }
    catch (err) {
      if (isMfaCodeRequired(err)) {
        setMfaRequired(true);
        return;
      }
      setError(requestErrorMessage(err, 'We couldn’t sign you in. Check your details and try again.'));
    }
    finally { setLoading(false); submission.end(); }
  }
  return <AuthFrame title="Welcome back" titleAlign="center" loginLayout showNote={false}>
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    <View style={styles.fields}>
      <AppInput label="Email address" leftIcon="email-outline" value={email} onChangeText={value => { setEmail(value); resetMfaChallenge(); }} placeholder="you@example.com" keyboardType="email-address" autoComplete="email" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordInput.current?.focus()} editable={!loading} error={submitted && !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'Enter a valid email address.' : undefined} />
      <AppInput ref={passwordInput} label="Password" leftIcon="lock-outline" value={password} onChangeText={value => { setPassword(value); resetMfaChallenge(); }} secureTextEntry autoComplete="current-password" returnKeyType="go" submitBehavior="submit" onSubmitEditing={() => void submit()} editable={!loading} error={submitted && !password ? 'Enter your password.' : undefined} />
      <View style={styles.forgotPassword}>
        <AppButton label="Forgot your password?" variant="ghost" onPress={() => router.push('/(auth)/forgot-password')} />
      </View>
      {mfaRequired ? (
        <AppInput ref={codeInput} label="Authenticator or recovery code" value={mfaCode} onChangeText={setMfaCode} autoCapitalize="none" autoCorrect={false} autoComplete="one-time-code" returnKeyType="go" onSubmitEditing={() => void submit()} editable={!loading} hintText="Enter your authenticator code or an unused recovery code." />
      ) : null}
    </View>
    <AppButton label="Sign in" onPress={() => void submit()} loading={loading} fullWidth size="lg" style={{ backgroundColor: colors.accent }} />
  </AuthFrame>;
}

function isMfaCodeRequired(error: unknown) {
  const details = (error as {
    response?: { data?: { error?: { details?: { authAction?: unknown } } } };
  } | null)?.response?.data?.error?.details;
  return details?.authAction === 'MFA_REQUIRED';
}

const createStyles = (colors: BrandColors) => StyleSheet.create({
  fields: { gap: Spacing.lg },
  forgotPassword: { alignItems: 'flex-end' },
  error: { fontFamily: Typography.fontBody, fontSize: Typography.sizeMd, color: colors.error, lineHeight: 22 },
});
