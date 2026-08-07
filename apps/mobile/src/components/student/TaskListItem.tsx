import { Ionicons } from '@expo/vector-icons';
import type { TaskListItem as TaskItem } from '@tasknest/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { formatDate, relativeDueLabel, STUDENT_STATUS_LABEL } from '@/features/student/date';
import { priorityTone, studentStatusTone } from '@/features/student/taskMeta';
import { useTokens } from '@/lib/theme/theme';

import { Tag } from './Tag';

interface TaskListItemProps {
  task: TaskItem;
  onPress?: () => void;
}

export function TaskListItemCard({ task, onPress }: TaskListItemProps) {
  const tokens = useTokens();
  const status = task.myStatus ?? 'NOT_STARTED';
  const dueLabel = relativeDueLabel(task.dueAt);
  const overdue = dueLabel === 'Overdue';

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: tokens.colors.surface,
          borderColor: tokens.colors.outlineVariant,
          borderRadius: tokens.radius.md,
          padding: tokens.spacing[4],
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={[styles.row, styles.spaceBetween]}>
        <Tag label={task.subject.name} color={tokens.colors.primary} />
        <View style={styles.chipRow}>
          <Tag label={task.priority} color={priorityTone(tokens, task.priority)} />
          <Tag label={STUDENT_STATUS_LABEL[status]} color={studentStatusTone(tokens, status)} />
        </View>
      </View>

      <Text
        variant="titleMedium"
        numberOfLines={2}
        style={{ color: tokens.colors.onSurface, fontWeight: '600', marginTop: tokens.spacing[2] }}
      >
        {task.title}
      </Text>
      <Text
        variant="bodyMedium"
        numberOfLines={1}
        style={{ color: tokens.colors.onSurfaceVariant, marginTop: tokens.spacing[1] }}
      >
        {task.teacher.fullName}
      </Text>

      <View style={[styles.row, styles.spaceBetween, styles.footer]}>
        <View style={[styles.row, { gap: tokens.spacing[1] }]}>
          <Ionicons
            name="time-outline"
            size={14}
            color={overdue ? tokens.colors.error : tokens.colors.onSurfaceVariant}
          />
          <Text
            variant="labelMedium"
            style={{ color: overdue ? tokens.colors.error : tokens.colors.onSurfaceVariant }}
          >
            {formatDate(task.dueAt)}
          </Text>
        </View>
        {task.attachmentCount > 0 ? (
          <View style={[styles.row, { gap: tokens.spacing[1] }]}>
            <Ionicons name="attach-outline" size={14} color={tokens.colors.onSurfaceVariant} />
            <Text variant="labelMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
              {task.attachmentCount}
            </Text>
          </View>
        ) : null}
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
  footer: {
    marginTop: 8,
  },
});
