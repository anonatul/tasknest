import { Ionicons } from '@expo/vector-icons';
import type { TaskListItem as TaskItem } from '@tasknest/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { Tag } from '@/components/student/Tag';
import { TASK_STATUS_LABEL } from '@/features/teacher/labels';
import { formatDate } from '@/features/student/date';
import { priorityTone } from '@/features/student/taskMeta';
import { useTokens } from '@/lib/theme/theme';

interface TaskRowProps {
  task: TaskItem;
  onPress?: () => void;
}

export function TaskRow({ task, onPress }: TaskRowProps) {
  const tokens = useTokens();
  const closed = task.status === 'CLOSED';
  const submissions = task.progress?.totalSubmissions ?? 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${task.title}, ${task.status}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: tokens.colors.surface,
          borderColor: tokens.colors.outlineVariant,
          borderRadius: tokens.radius.md,
          padding: tokens.spacing[4],
          opacity: pressed ? 0.85 : closed ? 0.6 : 1,
        },
      ]}
    >
      <View style={[styles.row, styles.spaceBetween]}>
        <Tag
          label={task.subject.code}
          color={closed ? tokens.colors.onSurfaceVariant : tokens.colors.primary}
        />
        <View style={styles.chipRow}>
          <Tag
            label={TASK_STATUS_LABEL[task.status]}
            color={closed ? tokens.colors.onSurfaceVariant : tokens.colors.info}
          />
          <Tag label={task.priority} color={priorityTone(tokens, task.priority)} />
        </View>
      </View>

      <Text
        variant="titleMedium"
        numberOfLines={2}
        style={{ color: tokens.colors.onSurface, fontWeight: '600', marginTop: tokens.spacing[2] }}
      >
        {task.title}
      </Text>

      <View style={[styles.row, styles.spaceBetween, styles.footer]}>
        <View style={[styles.row, { gap: tokens.spacing[1] }]}>
          <Ionicons name="time-outline" size={14} color={tokens.colors.onSurfaceVariant} />
          <Text variant="labelMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
            {formatDate(task.dueAt)}
          </Text>
        </View>
        <View style={styles.metrics}>
          {task.attachmentCount > 0 ? (
            <View style={[styles.row, { gap: tokens.spacing[1] }]}>
              <Ionicons name="attach-outline" size={14} color={tokens.colors.onSurfaceVariant} />
              <Text variant="labelMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
                {task.attachmentCount}
              </Text>
            </View>
          ) : null}
          <View style={[styles.row, { gap: tokens.spacing[1] }]}>
            <Ionicons name="people-outline" size={14} color={tokens.colors.onSurfaceVariant} />
            <Text variant="labelMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
              {submissions} submitted
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  spaceBetween: {
    justifyContent: 'space-between',
  },
  chipRow: {
    flexDirection: 'row',
    gap: 6,
  },
  metrics: {
    flexDirection: 'row',
    gap: 12,
  },
  footer: {
    marginTop: 8,
  },
});
