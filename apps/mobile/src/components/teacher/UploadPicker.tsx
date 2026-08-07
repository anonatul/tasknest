import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { Pressable, StyleSheet, View } from 'react-native';
import { Surface, Text } from 'react-native-paper';

import { AppButton } from '@/components/ui/AppButton';
import {
  canAddMore,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  toPendingFile,
  validatePendingFiles,
  type PendingFile,
} from '@/features/teacher/attachments';
import { formatBytes } from '@/features/student/date';
import { useTokens } from '@/lib/theme/theme';

interface UploadPickerProps {
  files: PendingFile[];
  disabled?: boolean;
  onFilesChanged: (files: PendingFile[]) => void;
  onError: (message: string) => void;
}

export function UploadPicker({
  files,
  disabled = false,
  onFilesChanged,
  onError,
}: UploadPickerProps) {
  const tokens = useTokens();
  const remaining = MAX_ATTACHMENTS - files.length;

  const pick = async () => {
    if (disabled) return;
    if (!canAddMore(files.length)) {
      onError(`You can attach up to ${MAX_ATTACHMENTS} files.`);
      return;
    }
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'image/png',
          'image/jpeg',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ],
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;

      const picked = result.assets.map(toPendingFile);
      const capacityError = files.length + picked.length > MAX_ATTACHMENTS;
      if (capacityError) {
        onError(`You can attach up to ${MAX_ATTACHMENTS} files (${picked.length} selected).`);
      }

      const slots = MAX_ATTACHMENTS - files.length;
      const accepted = capacityError ? picked.slice(0, slots) : picked;
      const validated = validatePendingFiles(accepted);
      if (!validated.ok) {
        onError(validated.message);
        return;
      }
      onFilesChanged([...files, ...validated.files]);
    } catch {
      onError('Could not open the file picker. Try again.');
    }
  };

  const remove = (uri: string) => {
    onFilesChanged(files.filter((file) => file.uri !== uri));
  };

  return (
    <View style={{ gap: tokens.spacing[2] }}>
      <View style={styles.header}>
        <Text
          variant="labelLarge"
          style={{ color: tokens.colors.onSurfaceVariant, marginBottom: tokens.spacing[2] }}
        >
          Attachments
        </Text>
        <Text variant="labelMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
          {files.length}/{MAX_ATTACHMENTS}
        </Text>
      </View>

      {files.map((file) => (
        <Surface
          key={file.uri}
          mode="flat"
          elevation={0}
          style={[
            styles.card,
            {
              backgroundColor: tokens.colors.surface,
              borderColor: tokens.colors.outlineVariant,
              borderRadius: tokens.radius.md,
              padding: tokens.spacing[3],
            },
          ]}
        >
          <Ionicons name="attach-outline" size={18} color={tokens.colors.primary} />
          <View style={styles.meta}>
            <Text variant="bodyMedium" numberOfLines={1} style={{ color: tokens.colors.onSurface }}>
              {file.name}
            </Text>
            <Text variant="labelMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
              {file.extension} · {formatBytes(file.sizeBytes)}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${file.name}`}
            onPress={() => remove(file.uri)}
            hitSlop={8}
          >
            <Ionicons name="close-circle" size={20} color={tokens.colors.onSurfaceVariant} />
          </Pressable>
        </Surface>
      ))}

      <AppButton
        label={remaining > 0 ? `Add files (${remaining} left)` : 'Attachment limit reached'}
        variant="outline"
        disabled={disabled || remaining === 0}
        onPress={pick}
      />
      <Text variant="labelMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
        PDF, PNG, JPEG, DOCX or PPTX · max {MAX_ATTACHMENTS} files ·{' '}
        {formatBytes(MAX_ATTACHMENT_BYTES)} each
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
  },
  meta: {
    flex: 1,
  },
});
