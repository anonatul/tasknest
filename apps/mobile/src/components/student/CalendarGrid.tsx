import type { CalendarItem } from '@tasknest/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { buildCalendarGrid, WEEKDAY_HEADERS } from '@/features/student/date';
import { useTokens } from '@/lib/theme/theme';

interface CalendarGridProps {
  year: number;
  month: number;
  itemsByDay: Record<number, CalendarItem[]>;
  onOpenTask?: (item: CalendarItem) => void;
}

export function CalendarGrid({ year, month, itemsByDay, onOpenTask }: CalendarGridProps) {
  const tokens = useTokens();
  const todayKey = todayCellKey();
  const cells = buildCalendarGrid(year, month);

  return (
    <View
      style={{
        backgroundColor: tokens.colors.surface,
        borderRadius: tokens.radius.md,
        padding: tokens.spacing[3],
      }}
    >
      <View style={styles.weekRow}>
        {WEEKDAY_HEADERS.map((day) => (
          <Text
            key={day}
            variant="labelMedium"
            style={[styles.weekday, { color: tokens.colors.onSurfaceVariant }]}
          >
            {day}
          </Text>
        ))}
      </View>
      <View style={styles.grid}>
        {cells.map((cell) => {
          const items = cell.inMonth ? (itemsByDay[cell.date.getDate()] ?? []) : [];
          const isToday = cell.inMonth && cell.key === todayKey;
          const marked = items.length > 0;
          return (
            <Pressable
              key={cell.key}
              accessibilityRole={marked ? 'button' : undefined}
              accessibilityLabel={
                marked
                  ? `${cell.date.toDateString()} — ${items.length} deadline${items.length > 1 ? 's' : ''}`
                  : undefined
              }
              disabled={!marked}
              onPress={() => {
                if (marked) onOpenTask?.(items[0] as CalendarItem);
              }}
              style={({ pressed }) => [
                styles.cell,
                {
                  opacity: cell.inMonth ? (pressed ? 0.7 : 1) : 0.25,
                },
              ]}
            >
              <View
                style={[
                  styles.dayBox,
                  isToday && {
                    backgroundColor: tokens.colors.primaryContainer,
                    borderRadius: tokens.radius.full,
                  },
                ]}
              >
                <Text
                  variant="labelMedium"
                  style={{
                    color: cell.inMonth ? tokens.colors.onSurface : tokens.colors.onSurfaceVariant,
                    fontWeight: isToday || marked ? '700' : '400',
                  }}
                >
                  {cell.date.getDate()}
                </Text>
              </View>
              <View style={[styles.markers, { gap: tokens.spacing[1] }]}>
                {items.slice(0, 3).map((item) => (
                  <View
                    key={item.taskId}
                    style={[
                      styles.marker,
                      {
                        backgroundColor: isOverdue(item.dueAt)
                          ? tokens.colors.error
                          : tokens.colors.primary,
                      },
                    ]}
                  />
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function isOverdue(iso: string): boolean {
  const due = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (Number.isNaN(due.getTime())) return false;
  return due < today;
}

function todayCellKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
}

const styles = StyleSheet.create({
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: '14.2857%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBox: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markers: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 6,
    marginTop: 2,
  },
  marker: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
});
