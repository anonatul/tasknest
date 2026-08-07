import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Snackbar, Surface, Text } from 'react-native-paper';

import { EmptyState } from '@/components/common/EmptyState';
import { AppButton } from '@/components/ui/AppButton';
import { StaleBanner } from '@/components/student/StaleBanner';
import { DetailSkeleton } from '@/components/student/Skeleton';
import { Tag } from '@/components/student/Tag';
import { useTaskDetail, useUpdateTaskStatus } from '@/features/student/queries';
import {
  formatBytes,
  fileNameFromUrl,
  formatDate,
  PRIORITY_LABEL,
  STUDENT_STATUS_LABEL,
  TASK_TYPE_LABEL,
} from '@/features/student/date';
import { priorityTone, studentStatusTone } from '@/features/student/taskMeta';
import { usePullRefresh } from '@/features/student/useNetwork';
import { useTokens } from '@/lib/theme/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

type StudentProgress = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';

function nextStatus(current: StudentProgress): StudentProgress {
  if (current === 'NOT_STARTED') return 'IN_PROGRESS';
  return 'COMPLETED';
}

export default function TaskDetailScreen() {
  const tokens = useTokens();
  const { id } = useLocalSearchParams<{ id: string }>();
  const taskId = Array.isArray(id) ? id[0] : id;
  const [snackbar, setSnackbar] = useState<string | null>(null);

  const query = useTaskDetail(taskId);
  const statusMutation = useUpdateTaskStatus(taskId);
  const { refreshing, handleRefresh } = usePullRefresh(query.refetch);

  const task = query.data;
  const initialLoading = query.isPending && query.dataUpdatedAt === 0;
  const status: StudentProgress = task?.taskState?.status ?? task?.myStatus ?? 'NOT_STARTED';
  const canAdvance = status !== 'COMPLETED';

  const advance = () => {
    if (!task) return;
    statusMutation.mutate(nextStatus(status), {
      onSuccess: (result) => {
        setSnackbar(`Marked as ${STUDENT_STATUS_LABEL[result.status].toLowerCase()}.`);
      },
      onError: (error) => {
        setSnackbar(error instanceof Error ? error.message : 'Could not update status.');
      },
    });
  };

  const openAttachment = () => {
    setSnackbar('Opening attachments arrives in a later update (M18).');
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
          Task details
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
          isFetching={query.isFetching}
          hadError={query.isError}
          dataUpdatedAt={query.dataUpdatedAt}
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
              <Tag label={task.subject.name} color={tokens.colors.primary} />
              <Tag label={TASK_TYPE_LABEL[task.type]} color={tokens.colors.onSurfaceVariant} />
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

            <Surface
              mode="flat"
              elevation={0}
              style={[
                styles.metaCard,
                {
                  backgroundColor: tokens.colors.surfaceVariant,
                  borderRadius: tokens.radius.md,
                  padding: tokens.spacing[4],
                  marginTop: tokens.spacing[3],
                },
              ]}
            >
              <MetaRow icon="book-outline" label="Subject" value={task.subject.name} />
              <MetaRow icon="person-outline" label="Teacher" value={task.teacher.fullName} />
              <MetaRow
                icon="business-outline"
                label="Division"
                value={task.division?.label ?? '—'}
              />
              <MetaRow icon="time-outline" label="Due" value={formatDate(task.dueAt)} />
              <MetaRow
                icon="flag-outline"
                label="Status"
                value={STUDENT_STATUS_LABEL[status]}
                highlight={studentStatusTone(tokens, status)}
              />
            </Surface>

            <Text
              variant="titleMedium"
              style={{
                color: tokens.colors.onSurface,
                fontWeight: '600',
                marginTop: tokens.spacing[5],
              }}
            >
              Description
            </Text>
            <Text
              variant="bodyLarge"
              style={{
                color: tokens.colors.onSurfaceVariant,
                marginTop: tokens.spacing[2],
                lineHeight: 22,
              }}
            >
              {task.description || 'No description provided.'}
            </Text>

            <View
              style={[
                styles.attachmentsHeader,
                { marginTop: tokens.spacing[5], marginBottom: tokens.spacing[2] },
              ]}
            >
              <Text
                variant="titleMedium"
                style={{ color: tokens.colors.onSurface, fontWeight: '600' }}
              >
                Attachments
              </Text>
              <Text variant="labelMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
                {task.attachments.length}
              </Text>
            </View>
            {task.attachments.length === 0 ? (
              <Text variant="bodyMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
                No attachments.
              </Text>
            ) : (
              <View style={{ gap: tokens.spacing[2] }}>
                {task.attachments.map((attachment) => (
                  <AttachmentLink
                    key={attachment.id}
                    fileName={fileNameFromUrl(attachment.url)}
                    mimeType={attachment.mimeType}
                    sizeBytes={attachment.sizeBytes}
                    onPress={openAttachment}
                  />
                ))}
              </View>
            )}

            <View style={{ marginTop: tokens.spacing[6] }}>
              {!canAdvance ? (
                <View
                  style={[
                    styles.doneBanner,
                    {
                      backgroundColor: tokens.colors.primaryContainer,
                      borderRadius: tokens.radius.md,
                      padding: tokens.spacing[4],
                    },
                  ]}
                >
                  <Text
                    variant="titleMedium"
                    style={{
                      color: tokens.colors.onPrimaryContainer,
                      fontWeight: '600',
                      textAlign: 'center',
                    }}
                  >
                    Completed
                  </Text>
                </View>
              ) : (
                <AppButton
                  label={status === 'NOT_STARTED' ? 'Start task' : 'Mark complete'}
                  loading={statusMutation.isPending}
                  onPress={advance}
                  style={{ minHeight: tokens.touchTarget }}
                />
              )}
              {statusMutation.isError ? (
                <Text
                  variant="bodyMedium"
                  accessibilityRole="alert"
                  style={{
                    color: tokens.colors.error,
                    marginTop: tokens.spacing[2],
                    textAlign: 'center',
                  }}
                >
                  {statusMutation.error instanceof Error
                    ? statusMutation.error.message
                    : 'Could not update status.'}
                </Text>
              ) : null}
            </View>
          </>
        )}
      </ScrollView>

      <Snackbar
        visible={snackbar !== null}
        onDismiss={() => setSnackbar(null)}
        duration={2500}
        action={{ label: 'Dismiss', onPress: () => setSnackbar(null) }}
      >
        {snackbar ?? ''}
      </Snackbar>
    </View>
  );
}

function MetaRow({
  icon,
  label,
  value,
  highlight,
  style,
}: {
  icon: IoniconName;
  label: string;
  value: string;
  highlight?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const tokens = useTokens();
  return (
    <View style={[styles.metaRow, style]}>
      <Ionicons name={icon} size={16} color={tokens.colors.onSurfaceVariant} />
      <Text variant="bodyMedium" style={{ color: tokens.colors.onSurfaceVariant, flexBasis: 80 }}>
        {label}
      </Text>
      <Text
        variant="bodyMedium"
        numberOfLines={1}
        style={{ color: highlight ?? tokens.colors.onSurface, flex: 1 }}
      >
        {value}
      </Text>
    </View>
  );
}

function AttachmentLink({
  fileName,
  mimeType,
  sizeBytes,
  onPress,
}: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  onPress: () => void;
}) {
  const tokens = useTokens();
  return (
    <View
      accessibilityRole="button"
      onTouchEnd={onPress}
      style={[
        styles.attachment,
        {
          backgroundColor: tokens.colors.surface,
          borderColor: tokens.colors.outlineVariant,
          borderRadius: tokens.radius.md,
          padding: tokens.spacing[3],
        },
      ]}
    >
      <Ionicons name="attach-outline" size={18} color={tokens.colors.primary} />
      <View style={styles.attachmentMeta}>
        <Text variant="bodyMedium" numberOfLines={1} style={{ color: tokens.colors.onSurface }}>
          {fileName}
        </Text>
        <Text variant="labelMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
          {mimeType || 'file'} · {formatBytes(sizeBytes)}
        </Text>
      </View>
      <Ionicons name="download-outline" size={18} color={tokens.colors.onSurfaceVariant} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  backTouch: {
    borderRadius: 999,
    marginLeft: 4,
  },
  appBarTitle: {
    flex: 1,
  },
  appBarSpacer: {
    width: 38,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  metaCard: {
    borderWidth: 1,
    gap: 10,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  attachmentsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  attachment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
  },
  attachmentMeta: {
    flex: 1,
  },
  doneBanner: {
    borderWidth: 1,
  },
});
