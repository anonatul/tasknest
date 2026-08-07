import { Ionicons } from '@expo/vector-icons';
import type { Priority, TaskStatus, TaskType } from '@tasknest/shared';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Modal, Portal, Text } from 'react-native-paper';

import {
  PRIORITY_OPTIONS,
  SORT_OPTIONS,
  TASK_STATUS_OPTIONS,
  TASK_TYPE_OPTIONS,
  type TaskFilters,
} from '@/features/student/filters';
import { PRIORITY_LABEL, TASK_STATUS_LABEL, TASK_TYPE_LABEL } from '@/features/student/date';
import { useTokens } from '@/lib/theme/theme';

interface FilterSheetProps {
  visible: boolean;
  onDismiss: () => void;
  filters: TaskFilters;
  onChange: (patch: Partial<TaskFilters>) => void;
  onClear: () => void;
}

interface ChoiceRowProps<T extends string> {
  label: string;
  options: readonly T[];
  selected?: T;
  labels?: Partial<Record<T, string>>;
  onSelect: (value: T) => void;
}

function ChoiceRow<T extends string>({
  label,
  options,
  selected,
  labels,
  onSelect,
}: ChoiceRowProps<T>) {
  const tokens = useTokens();
  return (
    <View style={{ marginBottom: tokens.spacing[4] }}>
      <Text
        variant="labelLarge"
        style={{ color: tokens.colors.onSurfaceVariant, marginBottom: tokens.spacing[2] }}
      >
        {label}
      </Text>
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
                  paddingHorizontal: tokens.spacing[3],
                  paddingVertical: tokens.spacing[2],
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

export function FilterSheet({ visible, onDismiss, filters, onChange, onClear }: FilterSheetProps) {
  const tokens = useTokens();
  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        dismissable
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
        <View
          style={[
            styles.titleRow,
            { paddingHorizontal: tokens.spacing[4], marginBottom: tokens.spacing[3] },
          ]}
        >
          <Text variant="titleMedium" style={{ color: tokens.colors.onSurface, fontWeight: '600' }}>
            Filters &amp; sort
          </Text>
          <View onTouchEnd={onClear} accessibilityRole="button">
            <Text variant="labelLarge" style={{ color: tokens.colors.primary }}>
              Clear all
            </Text>
          </View>
        </View>
        <ScrollView
          style={{ paddingHorizontal: tokens.spacing[4] }}
          showsVerticalScrollIndicator={false}
        >
          <ChoiceRow<TaskStatus>
            label="Status"
            options={TASK_STATUS_OPTIONS}
            selected={filters.status}
            labels={TASK_STATUS_LABEL}
            onSelect={(status) =>
              onChange({ status: status === filters.status ? undefined : status })
            }
          />
          <ChoiceRow<TaskType>
            label="Type"
            options={TASK_TYPE_OPTIONS}
            selected={filters.type}
            labels={TASK_TYPE_LABEL}
            onSelect={(type) => onChange({ type: type === filters.type ? undefined : type })}
          />
          <ChoiceRow<Priority>
            label="Priority"
            options={PRIORITY_OPTIONS}
            selected={filters.priority}
            labels={PRIORITY_LABEL}
            onSelect={(priority) =>
              onChange({ priority: priority === filters.priority ? undefined : priority })
            }
          />
          <ChoiceRow<TaskFilters['sort']>
            label="Sort by"
            options={SORT_OPTIONS}
            selected={filters.sort}
            labels={{
              dueAt_asc: 'Due soonest',
              dueAt_desc: 'Due latest',
              priority_asc: 'Priority (low → high)',
              priority_desc: 'Priority (high → low)',
              createdAt_asc: 'Newest created',
              createdAt_desc: 'Oldest created',
            }}
            onSelect={(sort) => onChange({ sort })}
          />
        </ScrollView>
        <View
          style={[
            styles.doneRow,
            { padding: tokens.spacing[4], borderTopColor: tokens.colors.outlineVariant },
          ]}
        >
          <View
            onTouchEnd={onDismiss}
            accessibilityRole="button"
            style={[
              styles.doneBtn,
              {
                backgroundColor: tokens.colors.primary,
                borderRadius: tokens.radius.md,
                minHeight: tokens.touchTarget,
              },
            ]}
          >
            <Text
              variant="labelLarge"
              style={{ color: tokens.colors.onPrimary, fontWeight: '600' }}
            >
              Apply
            </Text>
            <Ionicons name="checkmark" size={18} color={tokens.colors.onPrimary} />
          </View>
        </View>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  modal: {
    justifyContent: 'flex-end',
    margin: 0,
  },
  sheet: {
    maxHeight: '85%',
  },
  grabber: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
  },
  doneRow: {
    borderTopWidth: 1,
  },
  doneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
