import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Dialog, Portal, Text } from 'react-native-paper';

import { AppButton } from '@/components/ui/AppButton';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { useTokens } from '@/lib/theme/theme';

export type ConfirmTone = 'default' | 'danger';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  tone?: ConfirmTone;
  requireTypedText?: string;
  confirmText?: string;
  loading?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  tone = 'default',
  requireTypedText,
  confirmText,
  loading = false,
  error,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const tokens = useTokens();
  const [typed, setTyped] = useState('');
  const needsTyping = requireTypedText !== undefined;
  const matches = !needsTyping || typed.trim() === requireTypedText;
  const isDanger = tone === 'danger';

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onCancel} dismissable={!loading} style={styles.dialog}>
        <Dialog.Title style={{ color: tokens.colors.onSurface }}>{title}</Dialog.Title>
        <Dialog.Content>
          <Text
            variant="bodyMedium"
            style={{ color: tokens.colors.onSurfaceVariant, lineHeight: 20 }}
          >
            {message}
          </Text>
          {needsTyping ? (
            <View style={{ marginTop: tokens.spacing[3] }}>
              <Text
                variant="labelMedium"
                style={{ color: tokens.colors.onSurfaceVariant, marginBottom: tokens.spacing[2] }}
              >
                Type <Text style={{ color: tokens.colors.onSurface }}>{confirmText}</Text> to
                confirm
              </Text>
              <AppTextInput
                accessibilityLabel="Type the confirmation phrase"
                value={typed}
                onChangeText={setTyped}
                autoCapitalize="none"
                autoCorrect={false}
                style={{ fontSize: tokens.typography.bodyMedium }}
              />
            </View>
          ) : null}
          {error ? (
            <Text
              variant="bodyMedium"
              accessibilityRole="alert"
              style={{ color: tokens.colors.error, marginTop: tokens.spacing[2] }}
            >
              {error}
            </Text>
          ) : null}
        </Dialog.Content>
        <Dialog.Actions style={{ gap: tokens.spacing[2] }}>
          <AppButton
            label="Cancel"
            variant="outline"
            disabled={loading}
            onPress={onCancel}
            style={styles.actionBtn}
          />
          <AppButton
            label={confirmLabel}
            loading={loading}
            disabled={!matches}
            onPress={onConfirm}
            style={[styles.actionBtn, isDanger && { backgroundColor: tokens.colors.error }]}
          />
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: {
    borderRadius: 16,
  },
  actionBtn: {
    flex: 1,
  },
});
