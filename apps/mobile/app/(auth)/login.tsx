import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { AppButton } from '@/components/ui/AppButton';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { ROUTES } from '@/constants/routes';
import { useTokens } from '@/lib/theme/theme';
import {
  LOGIN_ROUTE_NOTICE_PASSWORD_UPDATED,
  apiErrorMessage,
  isPasswordChangeRequiredError,
  login,
} from '@/services/auth';

export default function LoginScreen() {
  const tokens = useTokens();
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  const passwordUpdated = notice === LOGIN_ROUTE_NOTICE_PASSWORD_UPDATED;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = email.trim().length > 0 && password.length > 0 && !submitting;

  const onSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await login({ email: email.trim().toLowerCase(), password });
    } catch (caught: unknown) {
      if (isPasswordChangeRequiredError(caught)) {
        router.replace(ROUTES.changePassword);
        return;
      }
      setError(apiErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <ScreenHeader title="Welcome to TaskNest" subtitle="Sign in to see your tasks." />
      <View style={[styles.form, { gap: tokens.spacing[3] }]}>
        <AppTextInput
          accessibilityLabel="Email"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          placeholder="Email"
          value={email}
          onChangeText={setEmail}
        />
        <AppTextInput
          accessibilityLabel="Password"
          autoCapitalize="none"
          secureTextEntry
          placeholder="Password"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={() => {
            if (canSubmit) void onSubmit();
          }}
        />
        {error ? (
          <Text
            variant="bodyMedium"
            accessibilityRole="alert"
            style={{ color: tokens.colors.error }}
          >
            {error}
          </Text>
        ) : null}
        {passwordUpdated ? (
          <Text
            variant="bodyMedium"
            accessibilityRole="alert"
            style={{ color: tokens.colors.success }}
          >
            Password changed. Sign in again with your new password.
          </Text>
        ) : null}
        <AppButton
          label="Sign in"
          loading={submitting}
          disabled={!canSubmit}
          onPress={() => void onSubmit()}
          style={styles.submit}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: {
    marginTop: 8,
  },
  submit: {
    marginTop: 8,
  },
});
