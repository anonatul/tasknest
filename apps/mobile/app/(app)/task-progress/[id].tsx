import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Snackbar, Text } from 'react-native-paper';

import { EmptyState } from '@/components/common/EmptyState';
import { AppButton } from '@/components/ui/AppButton';
import { ConfirmDialog } from '@/components/teacher/ConfirmDialog';
import { ProgressRow } from '@/components/teacher/ProgressRow';
import { StatCard } from '@/components/student/StatCard';
import { StaleBanner } from '@/components/student/StaleBanner';
import { DetailSkeleton } from '@/components/student/Skeleton';
import { Tag } from '@/components/student/Tag';
import { PRIORITY_LABEL, formatDate } from '@/features/student/date';
import { priorityTone } from '@/features/student/taskMeta';
import { usePullRefresh } from '@/features/student/useNetwork';
import {
  useCloseTask,
  useDeleteTask,
  useTaskProgress,
  useTeacherTaskDetail,
} from '@/features/teacher/queries';
import { TASK_STATUS_LABEL } from '@/features/teacher/labels';
import { useTokens } from '@/lib/theme/theme';

type DialogKind = 'close' | 'delete' | null;

function apiErrorMessage(value: unknown): string {
  if (value instanceof Error && value.message) return value.message;
  return 'Something went wrong.';
}

export default function TaskProgressScreen() {
  const tokens = useTokens();
  const { id } = useLocalSearchParams<{ id: string }>();
  const taskId = Array.isArray(id) ? id[0] : id;
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const detailQuery = useTeacherTaskDetail(taskId);
  const progressQuery = useTaskProgress(taskId);
  const closeMutation = useCloseTask(taskId);
  const deleteMutation = useDeleteTask(taskId);

  const refetchAll = () =>
    Promise.allSettled([detailQuery.refetch(), progressQuery.refetch()]).then(() => undefined);
  const { refreshing, handleRefresh } = usePullRefresh(refetchAll);

  const task = detailQuery.data;
  const progress = progressQuery.data;
  const initialLoading =
    (detailQuery.isPending && detailQuery.dataUpdatedAt === 0) ||
    (progressQuery.isPending && progressQuery.dataUpdatedAt === 0);
  const closed = task?.status === 'CLOSED';

  const doClose = () => {
    closeMutation.mutate(undefined, {
      onSuccess: () => {
        setDialog(null);
        setSnackbar('Task closed. Students can no longer submit.');
      },
      onError: (error) => {
        setDialog(null);
        setSnackbar(apiErrorMessage(error));
      },
    });
  };

  const doDelete = () => {
    setDeleteError(null);
    deleteMutation.mutate(undefined, {
      onSuccess: () => {
        setSnackbar('Task deleted.');
        router.back();
      },
      onError: (error) => {
        setDeleteError(apiErrorMessage(error));
      },
    });
  };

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
          Task progress
        </Text>
        <View style={styles.appBarSpacer} />
      </View>

      <ScrollView
        style={styles.fill}
        contentContainerStyle={{ padding: tokens.spacing[4] }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={tokens.colors.primary}
            colors={[tokens.colors.primary]}
          />
        }
      >
        <StaleBanner
          isInitialLoading={initialLoading}
          isFetching={detailQuery.isFetching || progressQuery.isFetching}
          hadError={detailQuery.isError || progressQuery.isError}
          dataUpdatedAt={detailQuery.dataUpdatedAt}
        />

        {initialLoading ? (
          <DetailSkeleton />
        ) : !task ? (
          <EmptyState
            icon="alert-circle-outline"
            title="Task unavailable"
            message="We couldn't load this task."
          />
        ) : (
          <>
            <View style={[styles.chipRow, { gap: tokens.spacing[2] }]}>
              <Tag label={task.subject.code} color={tokens.colors.primary} />
              <Tag
                label={TASK_STATUS_LABEL[task.status]}
                color={closed ? tokens.colors.onSurfaceVariant : tokens.colors.info}
              />
              <Tag
                label={PRIORITY_LABEL[task.priority]}
                color={priorityTone(tokens, task.priority)}
              />
            </View>

            <Text
              variant="headlineSmall"
              style={{
                color: tokens.colors.onSurface,
                fontWeight: '700',
                marginTop: tokens.spacing[3],
              }}
            >
              {task.title}
            </Text>
            <Text
              variant="bodyMedium"
              style={{ color: tokens.colors.onSurfaceVariant, marginTop: tokens.spacing[1] }}
            >
              Due {formatDate(task.dueAt)}
            </Text>

            <View style={[styles.statsRow, { marginTop: tokens.spacing[4] }]}>
              <StatCard
                icon="ellipse-outline"
                label="Not started"
                value={progress?.notStarted ?? 0}
                color={tokens.colors.onSurfaceVariant}
              />
              <StatCard
                icon="time-outline"
                label="In progress"
                value={progress?.inProgress ?? 0}
                color={tokens.colors.info}
              />
            </View>
            <View style={[styles.statsRow, { marginTop: tokens.spacing[3] }]}>
              <StatCard
                icon="checkmark-circle-outline"
                label="Completed"
                value={progress?.completed ?? 0}
                color={tokens.colors.success}
              />
              <StatCard
                icon="cloud-upload-outline"
                label="Submitted"
                value={progress?.totalSubmissions ?? 0}
                color={tokens.colors.primary}
              />
            </View>

            <View
              style={[styles.actions, { gap: tokens.spacing[3], marginTop: tokens.spacing[5] }]}
            >
              {closed ? (
                <View
                  style={[
                    styles.closedNote,
                    {
                      backgroundColor: tokens.colors.surfaceVariant,
                      borderRadius: tokens.radius.md,
                      padding: tokens.spacing[4],
                      borderWidth: 1,
                      borderColor: tokens.colors.outlineVariant,
                    },
                  ]}
                >
                  <Text
                    variant="bodyMedium"
                    style={{ color: tokens.colors.onSurfaceVariant, textAlign: 'center' }}
                  >
                    This task is closed. Students can no longer submit. Reopening is not supported
                    yet.
                  </Text>
                </View>
              ) : (
                <AppButton
                  label="Close task"
                  loading={closeMutation.isPending}
                  onPress={() => setDialog('close')}
                  style={{ minHeight: tokens.touchTarget }}
                />
              )}
              <AppButton
                label="Delete task"
                variant="outline"
                loading={deleteMutation.isPending}
                onPress={() => setDialog('delete')}
                style={[styles.deleteButton, { borderColor: tokens.colors.error }]}
              />
            </View>

            <Text
              variant="titleMedium"
              style={{
                color: tokens.colors.onSurface,
                fontWeight: '600',
                marginTop: tokens.spacing[6],
                marginBottom: tokens.spacing[3],
              }}
            >
              Students ({progress?.students.length ?? 0})
            </Text>
            {!progress || progress.students.length === 0 ? (
              <View style={{ paddingVertical: tokens.spacing[4] }}>
                <Text variant="bodyMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
                  No students are assigned to this task yet.
                </Text>
              </View>
            ) : (
              <View style={{ gap: tokens.spacing[3] }}>
                {progress.students.map((student) => (
                  <ProgressRow key={student.userId} row={student} />
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {dialog === 'close' ? (
        <ConfirmDialog
          visible
          title="Close task"
          message="Closing the task stops students from submitting. This cannot be undone."
          confirmLabel="Close task"
          loading={closeMutation.isPending}
          error={closeMutation.error ? apiErrorMessage(closeMutation.error) : undefined}
          onConfirm={doClose}
          onCancel={() => setDialog(null)}
        />
      ) : null}

      {dialog === 'delete' ? (
        <ConfirmDialog
          visible
          title="Delete task"
          message="Deleting removes this task and all of its attachments permanently. Type the task title to confirm."
          confirmLabel="Delete task"
          tone="danger"
          requireTypedText={task?.title}
          confirmText={task?.title}
          loading={deleteMutation.isPending}
          error={deleteError ?? undefined}
          onConfirm={doDelete}
          onCancel={() => {
            setDialog(null);
            setDeleteError(null);
          }}
        />
      ) : null}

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

const styles = StyleSheet.create({
  fill: { flex: 1 },
  appBar: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 },
  backTouch: { borderRadius: 999, marginLeft: 4 },
  appBarTitle: { flex: 1 },
  appBarSpacer: { width: 38 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap' },
  statsRow: { flexDirection: 'row', gap: 12 },
  actions: {},
  deleteButton: { borderWidth: 1 },
  closedNote: {},
});
