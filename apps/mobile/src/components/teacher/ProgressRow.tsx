import type { StudentTaskStatus, TaskProgressStudentRow } from '@tasknest/shared';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { Tag } from '@/components/student/Tag';
import { STUDENT_STATUS_LABEL } from '@/features/teacher/labels';
import { studentStatusTone } from '@/features/student/taskMeta';
import { formatDate } from '@/features/student/date';
import { useTokens } from '@/lib/theme/theme';

interface ProgressRowProps {
  row: TaskProgressStudentRow;
}

export function ProgressRow({ row }: ProgressRowProps) {
  const tokens = useTokens();
  const status: StudentTaskStatus = row.taskState?.status ?? 'NOT_STARTED';
  const tone = studentStatusTone(tokens, status);

  return (
    <View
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
      <Text
        variant="bodyMedium"
        numberOfLines={1}
        style={{ color: tokens.colors.onSurface, fontWeight: '600' }}
      >
        {row.fullName}
      </Text>
      <View style={[styles.row, styles.spaceBetween, { marginTop: tokens.spacing[1] }]}>
        <View style={styles.sub}>
          <Text
            variant="labelMedium"
            numberOfLines={1}
            style={{ color: tokens.colors.onSurfaceVariant }}
          >
            {row.registrationNumber || '—'}
          </Text>
          <Text
            variant="labelMedium"
            numberOfLines={1}
            style={{ color: tokens.colors.onSurfaceVariant }}
          >
            {row.division ?? '—'}
          </Text>
        </View>
        <Tag label={STUDENT_STATUS_LABEL[status]} color={tone} />
      </View>
      {row.taskState && (
        <Text
          variant="labelMedium"
          style={{ color: tokens.colors.onSurfaceVariant, marginTop: tokens.spacing[1] }}
        >
          Updated {formatDate(row.taskState.updatedAt)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  spaceBetween: {
    justifyContent: 'space-between',
  },
  sub: {
    flexDirection: 'row',
    gap: 8,
    maxWidth: '62%',
  },
});
