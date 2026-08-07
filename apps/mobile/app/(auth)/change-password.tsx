import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { AppButton } from '@/components/ui/AppButton';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { useTokens } from '@/lib/theme/theme';
import { changePassword, apiErrorMessage } from '@/services/auth';
import { toApiError } from '@/services/http';

const LETTER_RE = /[A-Za-z]/;
const NUMBER_OR_SYMBOL_RE = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~]/;
const MIN_LENGTH = 8;
const MAX_LENGTH = 72;

const REQUIRED = 'This field is required.';

type FieldErrors = {
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
};

function validate(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
): FieldErrors {
  const errors: FieldErrors = {};

  if (!currentPassword) errors.currentPassword = REQUIRED;

  if (!newPassword) {
    errors.newPassword = REQUIRED;
  } else if (newPassword.length < MIN_LENGTH || newPassword.length > MAX_LENGTH) {
    errors.newPassword = `Password must be ${MIN_LENGTH}-${MAX_LENGTH} characters long.`;
  } else if (!LETTER_RE.test(newPassword) || !NUMBER_OR_SYMBOL_RE.test(newPassword)) {
    errors.newPassword = 'Password must include a letter and a number or symbol.';
  } else if (newPassword === currentPassword) {
    errors.newPassword = 'New password must be different from your current password.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = REQUIRED;
  } else if (confirmPassword !== newPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
}

function inlineErrorField(
  serverErrors: readonly { field: string; message: string }[],
  field: string,
) {
  return serverErrors.find((e) => e.field === field)?.message;
}

export default function ChangePasswordScreen() {
  const tokens = useTokens();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit =
    currentPassword.length > 0 &&
    newPassword.length > 0 &&
    confirmPassword.length > 0 &&
    !submitting;

  const onSubmit = async () => {
    setFormError(null);
    const nextFieldErrors = validate(currentPassword, newPassword, confirmPassword);
    setFieldErrors(nextFieldErrors);
    if (Object.keys(nextFieldErrors).length > 0) return;

    setSubmitting(true);
    try {
      await changePassword({ currentPassword, newPassword });
    } catch (caught: unknown) {
      const apiError = toApiError(caught);
      const serverFieldErrors: FieldErrors = {};
      const currentField = inlineErrorField(apiError.fields, 'currentPassword');
      const newField = inlineErrorField(apiError.fields, 'newPassword');
      if (currentField) serverFieldErrors.currentPassword = currentField;
      if (newField) serverFieldErrors.newPassword = newField;
      setFieldErrors(serverFieldErrors);
      setFormError(apiErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <ScreenHeader
        title="Reset your password"
        subtitle="Your administrator reset your password. Choose a new one to continue."
      />
      <View style={[styles.form, { gap: tokens.spacing[3] }]}>
        <AppTextInput
          accessibilityLabel="Current password"
          autoCapitalize="none"
          secureTextEntry
          placeholder="Current password"
          value={currentPassword}
          onChangeText={setCurrentPassword}
        />
        {fieldErrors.currentPassword ? (
          <Text variant="bodyMedium" style={{ color: tokens.colors.error }}>
            {fieldErrors.currentPassword}
          </Text>
        ) : null}
        <AppTextInput
          accessibilityLabel="New password"
          autoCapitalize="none"
          secureTextEntry
          placeholder="New password"
          value={newPassword}
          onChangeText={setNewPassword}
        />
        {fieldErrors.newPassword ? (
          <Text variant="bodyMedium" style={{ color: tokens.colors.error }}>
            {fieldErrors.newPassword}
          </Text>
        ) : null}
        <AppTextInput
          accessibilityLabel="Confirm new password"
          autoCapitalize="none"
          secureTextEntry
          placeholder="Confirm new password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          onSubmitEditing={() => {
            if (canSubmit) void onSubmit();
          }}
        />
        {fieldErrors.confirmPassword ? (
          <Text variant="bodyMedium" style={{ color: tokens.colors.error }}>
            {fieldErrors.confirmPassword}
          </Text>
        ) : null}
        {formError ? (
          <Text
            variant="bodyMedium"
            accessibilityRole="alert"
            style={{ color: tokens.colors.error }}
          >
            {formError}
          </Text>
        ) : null}
        <AppButton
          label="Save & sign in"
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
