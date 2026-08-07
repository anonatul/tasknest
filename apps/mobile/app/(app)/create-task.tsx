import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Modal, Portal, Snackbar, Switch, Text } from 'react-native-paper';

import { AppButton } from '@/components/ui/AppButton';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { UploadPicker } from '@/components/teacher/UploadPicker';
import { PRIORITY_OPTIONS, TASK_TYPE_OPTIONS } from '@/features/student/filters';
import { PRIORITY_LABEL, TASK_TYPE_LABEL } from '@/features/teacher/labels';
import { useCreateTask, useMeSubjects } from '@/features/teacher/queries';
import {
  createTaskBody,
  duePresets,
  validatePublishDraft,
  type PublishDraft,
} from '@/features/teacher/validation';
import { uploadTaskAttachment } from '@/services/teacher';
import { useTokens } from '@/lib/theme/theme';
import type { Priority, TaskType } from '@tasknest/shared';

const INITIAL_DRAFT: PublishDraft = {
  subjectId: '',
  type: 'ASSIGNMENT',
  priority: 'MEDIUM',
  title: '',
  description: '',
  dueAt: '',
  wholeClass: true,
  files: [],
};

export default function CreateTaskScreen() {
  const tokens = useTokens();
  const subjectsQuery = useMeSubjects();
  const createTask = useCreateTask();
  const [draft, setDraft] = useState<PublishDraft>(INITIAL_DRAFT);
  const [errors, setErrors] = useState<Partial<Record<keyof PublishDraft, string>>>({});
  const [subjectSheet, setSubjectSheet] = useState(false);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const presets = useMemo(() => duePresets(), []);
  const selectedSubject = subjectsQuery.data?.find((subject) => subject.id === draft.subjectId);

  const patch = (partial: Partial<PublishDraft>) => {
    setDraft((prev) => ({ ...prev, ...partial }));
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(partial) as (keyof PublishDraft)[]) {
        delete next[key];
      }
      return next;
    });
  };

  const submit = () => {
    const validated = validatePublishDraft(draft);
    if (!validated.success) {
      setErrors(validated.errors);
      setSnackbar('Please fix the highlighted fields before publishing.');
      return;
    }
    const body = createTaskBody(draft);
    createTask.mutate(body, {
      onSuccess: async (task) => {
        if (draft.files.length === 0) {
          setSnackbar('Task published.');
          router.back();
          return;
        }
        setUploading(true);
        const results = await Promise.all(
          draft.files.map((file): Promise<{ name: string; ok: boolean; message?: string }> =>
            uploadTaskAttachment(task.id, file).then(
              () => ({ name: file.name, ok: true }),
              (error: unknown) => ({
                name: file.name,
                ok: false,
                message: error instanceof Error ? error.message : 'Upload failed.',
              }),
            ),
          ),
        );
        setUploading(false);
        const okCount = results.filter((r) => r.ok).length;
        const failed = results.filter((r) => !r.ok);
        if (failed.length === 0) {
          setSnackbar(`Task published with ${okCount} attachment${okCount === 1 ? '' : 's'}.`);
        } else {
          setSnackbar(`Task published; ${okCount}/${results.length} attachments attached.`);
          setErrors((prev) => ({
            ...prev,
            files: failed.map((r) => `"${r.name}" ${r.message ?? 'failed to upload.'}`).join(' '),
          }));
        }
        router.back();
      },
      onError: (error) => {
        setSnackbar(error instanceof Error ? error.message : 'Could not publish the task.');
      },
    });
  };

  const busy = createTask.isPending || uploading;

  return (
    <View style={[styles.fill, { backgroundColor: tokens.colors.background }]}>
      <View
        style={[
          styles.appBar,
          {
            backgroundColor: tokens.colors.surface,
            borderBottomColor: tokens.colors.outlineVariant,
          },
        ]}
      >
        <View
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onTouchEnd={() => router.back()}
          style={[styles.backTouch, { padding: tokens.spacing[2] }]}
        >
          <Ionicons name="arrow-back" size={22} color={tokens.colors.onSurface} />
        </View>
        <Text
          variant="titleMedium"
          numberOfLines={1}
          style={[styles.appBarTitle, { color: tokens.colors.onSurface, fontWeight: '600' }]}
        >
          New task
        </Text>
        <View style={styles.appBarSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: tokens.spacing[4] }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <FieldLabel label="Subject" error={errors.subjectId} />
        <View
          onTouchEnd={() => setSubjectSheet(true)}
          accessibilityRole="button"
          style={[
            styles.fieldTouch,
            {
              backgroundColor: tokens.colors.surfaceVariant,
              borderColor: tokens.colors.outlineVariant,
              borderRadius: tokens.radius.md,
              minHeight: tokens.touchTarget,
            },
          ]}
        >
          <Text
            variant="bodyLarge"
            numberOfLines={1}
            style={{
              color: selectedSubject ? tokens.colors.onSurface : tokens.colors.onSurfaceDisabled,
              flex: 1,
            }}
          >
            {selectedSubject
              ? `${selectedSubject.code} · ${selectedSubject.name}`
              : 'Select a subject…'}
          </Text>
          <Ionicons name="chevron-down" size={18} color={tokens.colors.onSurfaceVariant} />
        </View>

        <ChoiceRow<TaskType>
          label="Type"
          options={TASK_TYPE_OPTIONS}
          selected={draft.type}
          labels={TASK_TYPE_LABEL}
          error={errors.type}
          onSelect={(type) => patch({ type })}
        />

        <ChoiceRow<Priority>
          label="Priority"
          options={PRIORITY_OPTIONS}
          selected={draft.priority}
          labels={PRIORITY_LABEL}
          error={errors.priority}
          onSelect={(priority) => patch({ priority })}
        />

        <FieldLabel label="Title" error={errors.title} />
        <AppTextInput
          accessibilityLabel="Task title"
          placeholder="Short, clear title"
          value={draft.title}
          onChangeText={(title) => patch({ title })}
          maxLength={100}
        />

        <FieldLabel label="Description" error={errors.description} />
        <AppTextInput
          accessibilityLabel="Task description"
          placeholder="Describe the task…"
          value={draft.description}
          onChangeText={(description) => patch({ description })}
          multiline
          numberOfLines={4}
          style={styles.multiline}
        />

        <FieldLabel label="Due date" error={errors.dueAt} />
        <View style={[styles.chipWrap, { gap: tokens.spacing[2] }]}>
          {presets.map((preset) => {
            const active = draft.dueAt === preset.iso;
            return (
              <View
                key={preset.label}
                onTouchEnd={() => patch({ dueAt: preset.iso })}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.preset,
                  {
                    backgroundColor: active
                      ? tokens.colors.primaryContainer
                      : tokens.colors.surfaceVariant,
                    borderColor: active ? tokens.colors.primary : tokens.colors.outlineVariant,
                    borderRadius: tokens.radius.full,
                  },
                ]}
              >
                <Text
                  variant="labelMedium"
                  style={{
                    color: active ? tokens.colors.onPrimaryContainer : tokens.colors.onSurface,
                  }}
                >
                  {preset.label}
                </Text>
              </View>
            );
          })}
        </View>

        <View
          style={[
            styles.audience,
            {
              backgroundColor: tokens.colors.surfaceVariant,
              borderRadius: tokens.radius.md,
              padding: tokens.spacing[4],
              marginTop: tokens.spacing[4],
            },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={styles.audienceText}>
              <Text
                variant="titleMedium"
                style={{ color: tokens.colors.onSurface, fontWeight: '600' }}
              >
                Whole class
              </Text>
              <Text variant="bodyMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
                Published to every student in the class.
              </Text>
            </View>
            <Switch
              value={draft.wholeClass}
              onValueChange={(wholeClass) => patch({ wholeClass })}
              color={tokens.colors.primary}
            />
          </View>
        </View>

        <View style={{ marginTop: tokens.spacing[4] }}>
          <UploadPicker
            files={draft.files}
            disabled={busy}
            onFilesChanged={(files) => patch({ files })}
            onError={(message) => setSnackbar(message)}
          />
        </View>

        {errors.files ? (
          <Text
            variant="bodyMedium"
            accessibilityRole="alert"
            style={{ color: tokens.colors.error, marginTop: tokens.spacing[3] }}
          >
            {errors.files}
          </Text>
        ) : null}

        <AppButton
          label={busy ? 'Publishing…' : 'Publish task'}
          loading={busy}
          onPress={submit}
          style={{ marginTop: tokens.spacing[6], minHeight: tokens.touchTarget }}
        />
      </ScrollView>

      <SubjectSheet
        visible={subjectSheet}
        loading={subjectsQuery.isPending}
        subjects={subjectsQuery.data ?? []}
        selectedId={draft.subjectId}
        onSelect={(subjectId) => {
          patch({ subjectId });
          setSubjectSheet(false);
        }}
        onDismiss={() => setSubjectSheet(false)}
      />

      <Snackbar
        visible={snackbar !== null}
        onDismiss={() => setSnackbar(null)}
        duration={3000}
        action={{ label: 'Dismiss', onPress: () => setSnackbar(null) }}
      >
        {snackbar ?? ''}
      </Snackbar>
    </View>
  );
}

function FieldLabel({ label, error }: { label: string; error?: string }) {
  const tokens = useTokens();
  return (
    <Text
      variant="labelLarge"
      style={{
        color: error ? tokens.colors.error : tokens.colors.onSurfaceVariant,
        marginBottom: tokens.spacing[2],
      }}
    >
      {label}
      {error ? ` — ${error}` : ''}
    </Text>
  );
}

function ChoiceRow<T extends string>({
  label,
  options,
  selected,
  labels,
  onSelect,
  error,
}: {
  label: string;
  options: readonly T[];
  selected: T;
  labels?: Partial<Record<T, string>>;
  onSelect: (value: T) => void;
  error?: string;
}) {
  const tokens = useTokens();
  return (
    <View style={{ marginBottom: tokens.spacing[4] }}>
      <FieldLabel label={label} error={error} />
      <View style={styles.chipWrap}>
        {options.map((option) => {
          const active = option === selected;
          return (
            <View
              key={option}
              onTouchEnd={() => onSelect(option)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.chip,
                {
                  backgroundColor: active
                    ? tokens.colors.primaryContainer
                    : tokens.colors.surfaceVariant,
                  borderColor: active ? tokens.colors.primary : tokens.colors.outlineVariant,
                  borderRadius: tokens.radius.full,
                },
              ]}
            >
              <Text
                variant="labelMedium"
                style={{
                  color: active ? tokens.colors.onPrimaryContainer : tokens.colors.onSurface,
                }}
              >
                {labels ? (labels[option] ?? option) : option}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function SubjectSheet({
  visible,
  loading,
  subjects,
  selectedId,
  onSelect,
  onDismiss,
}: {
  visible: boolean;
  loading: boolean;
  subjects: { id: string; name: string; code: string }[];
  selectedId: string;
  onSelect: (id: string) => void;
  onDismiss: () => void;
}) {
  const tokens = useTokens();
  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        contentContainerStyle={[
          styles.sheet,
          {
            backgroundColor: tokens.colors.surface,
            borderTopLeftRadius: tokens.radius.lg,
            borderTopRightRadius: tokens.radius.lg,
          },
        ]}
        style={styles.modal}
      >
        <View style={styles.grabber}>
          <View style={[styles.handle, { backgroundColor: tokens.colors.outlineVariant }]} />
        </View>
        <Text
          variant="titleMedium"
          style={{
            color: tokens.colors.onSurface,
            fontWeight: '600',
            paddingHorizontal: tokens.spacing[4],
            marginBottom: tokens.spacing[3],
          }}
        >
          Choose subject
        </Text>
        <ScrollView
          style={{ paddingHorizontal: tokens.spacing[4] }}
          showsVerticalScrollIndicator={false}
        >
          {loading ? (
            <Text
              variant="bodyMedium"
              style={{ color: tokens.colors.onSurfaceVariant, paddingVertical: tokens.spacing[4] }}
            >
              Loading subjects…
            </Text>
          ) : subjects.length === 0 ? (
            <Text
              variant="bodyMedium"
              style={{ color: tokens.colors.onSurfaceVariant, paddingVertical: tokens.spacing[4] }}
            >
              No subjects assigned to you this session.
            </Text>
          ) : (
            subjects.map((subject) => {
              const active = subject.id === selectedId;
              return (
                <View
                  key={subject.id}
                  onTouchEnd={() => onSelect(subject.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.subjectRow,
                    {
                      backgroundColor: active
                        ? tokens.colors.primaryContainer
                        : tokens.colors.surfaceVariant,
                      borderColor: active ? tokens.colors.primary : tokens.colors.outlineVariant,
                      borderRadius: tokens.radius.md,
                      padding: tokens.spacing[4],
                      marginBottom: tokens.spacing[2],
                    },
                  ]}
                >
                  <Text
                    variant="bodyLarge"
                    style={{
                      color: active ? tokens.colors.onPrimaryContainer : tokens.colors.onSurface,
                      fontWeight: '600',
                    }}
                  >
                    {subject.code}
                  </Text>
                  <Text
                    variant="bodyMedium"
                    numberOfLines={1}
                    style={{
                      color: active
                        ? tokens.colors.onPrimaryContainer
                        : tokens.colors.onSurfaceVariant,
                      flex: 1,
                    }}
                  >
                    {subject.name}
                  </Text>
                  {active ? (
                    <Ionicons name="checkmark" size={18} color={tokens.colors.primary} />
                  ) : null}
                </View>
              );
            })
          )}
        </ScrollView>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  appBar: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 },
  backTouch: { borderRadius: 999, marginLeft: 4 },
  appBarTitle: { flex: 1 },
  appBarSpacer: { width: 38 },
  multiline: { textAlignVertical: 'top', minHeight: 120 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1 },
  preset: { paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1 },
  fieldTouch: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  audience: { borderWidth: 1 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  audienceText: { flex: 1, gap: 2 },
  modal: { justifyContent: 'flex-end', margin: 0 },
  sheet: { maxHeight: '70%' },
  grabber: { alignItems: 'center', paddingTop: 10, paddingBottom: 4 },
  handle: { width: 40, height: 4, borderRadius: 2 },
  subjectRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1 },
});
