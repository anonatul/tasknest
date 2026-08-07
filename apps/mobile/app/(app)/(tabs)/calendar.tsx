import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { ScreenHeader } from '@/components/common/ScreenHeader';
import { EmptyState } from '@/components/common/EmptyState';
import { CalendarGrid } from '@/components/student/CalendarGrid';
import { StaleBanner } from '@/components/student/StaleBanner';
import { RefreshableScreen } from '@/components/student/RefreshableScreen';
import { StatSkeleton } from '@/components/student/Skeleton';
import { useCalendar } from '@/features/student/queries';
import { taskDetailHref } from '@/features/student/routes';
import { usePullRefresh } from '@/features/student/useNetwork';
import { formatMonthTitle } from '@/features/student/date';
import { useTokens } from '@/lib/theme/theme';

export default function CalendarScreen() {
  const tokens = useTokens();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const query = useCalendar({ year, month });
  const { refreshing, handleRefresh } = usePullRefresh(query.refetch);

  const { data } = query;
  const itemsByDay = useMemo(() => {
    const map: Record<number, NonNullable<typeof data>['items']> = {};
    for (const item of data?.items ?? []) {
      const day = new Date(item.dueAt).getDate();
      (map[day] ??= []).push(item);
    }
    return map;
  }, [data]);

  const isLoading = query.isPending && query.dataUpdatedAt === 0;
  const isEmpty = !isLoading && query.data !== undefined && query.data.items.length === 0;

  const stepMonth = (delta: number) => {
    const date = new Date(year, month + delta, 1);
    setYear(date.getFullYear());
    setMonth(date.getMonth());
  };

  return (
    <RefreshableScreen refreshing={refreshing} onRefresh={() => void handleRefresh()}>
      <ScreenHeader title="Calendar" subtitle="Deadlines month by month." />
      <StaleBanner
        isInitialLoading={isLoading}
        isFetching={query.isFetching}
        hadError={query.isError}
        dataUpdatedAt={query.dataUpdatedAt}
      />

      <View style={[styles.nav, { marginBottom: tokens.spacing[3] }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={() => stepMonth(-1)}
          style={[styles.navBtn, { borderRadius: tokens.radius.full, padding: tokens.spacing[2] }]}
        >
          <Ionicons name="chevron-back" size={20} color={tokens.colors.onSurface} />
        </Pressable>
        <Text variant="titleMedium" style={{ color: tokens.colors.onSurface, fontWeight: '600' }}>
          {formatMonthTitle(year, month)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          onPress={() => stepMonth(1)}
          style={[styles.navBtn, { borderRadius: tokens.radius.full, padding: tokens.spacing[2] }]}
        >
          <Ionicons name="chevron-forward" size={20} color={tokens.colors.onSurface} />
        </Pressable>
      </View>

      {isLoading ? (
        <StatSkeleton />
      ) : isEmpty ? (
        <EmptyState
          icon="calendar-outline"
          title="Nothing scheduled this month"
          message="Tap a marked day to open that task's deadline."
        />
      ) : (
        <CalendarGrid
          year={year}
          month={month}
          itemsByDay={itemsByDay}
          onOpenTask={(item) => router.push(taskDetailHref(item.taskId))}
        />
      )}
    </RefreshableScreen>
  );
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  navBtn: {
    borderWidth: 1,
  },
});
