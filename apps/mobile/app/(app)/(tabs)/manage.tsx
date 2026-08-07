import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from 'react-native-paper';
import type { TaskStatus } from '@tasknest/shared';

import { EmptyState } from '@/components/common/EmptyState';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { StaleBanner } from '@/components/student/StaleBanner';
import { TaskListSkeleton } from '@/components/student/Skeleton';
import { TaskRow } from '@/components/teacher/TaskRow';
import { useTeacherTasks } from '@/features/teacher/queries';
import { createTaskHref, taskProgressHref } from '@/features/teacher/routes';
import { usePullRefresh } from '@/features/student/useNetwork';
import { useTokens } from '@/lib/theme/theme';

type StatusFilter = 'ALL' | TaskStatus;

const STATUS_FILTERS: readonly { key: StatusFilter; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'OPEN', label: 'Open' },
  { key: 'CLOSED', label: 'Closed' },
];

export default function ManageScreen() {
  const tokens = useTokens();
  const [status, setStatus] = useState<StatusFilter>('ALL');

  const params = useMemo(() => ({ status: status === 'ALL' ? undefined : status }), [status]);

  const query = useTeacherTasks(params);
  const { refreshing, handleRefresh } = usePullRefresh(query.refetch);

  const items = useMemo(() => query.data?.pages.flatMap((page) => page.items) ?? [], [query.data]);
  const initialLoading = query.isPending && query.dataUpdatedAt === 0;
  const hasStatusFilter = status !== 'ALL';

  const loadMore = () => {
    if (query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage();
    }
  };

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: tokens.colors.background }]}>
      <View style={[styles.header, { paddingHorizontal: tokens.spacing[4] }]}>
        <View style={styles.titleRow}>
          <View style={styles.titleWrap}>
            <ScreenHeader title="Manage" subtitle="Tasks you've published." />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="New task"
            onPress={() => router.push(createTaskHref())}
            style={[
              styles.fab,
              {
                backgroundColor: tokens.colors.primary,
                borderRadius: tokens.radius.full,
              },
            ]}
          >
            <Ionicons name="add" size={24} color={tokens.colors.onPrimary} />
          </Pressable>
        </View>

        <View style={[styles.filterRow, { gap: tokens.spacing[2] }]}>
          {STATUS_FILTERS.map((filter) => {
            const active = status === filter.key;
            return (
              <Pressable
                key={filter.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setStatus(filter.key)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active
                      ? tokens.colors.primaryContainer
                      : tokens.colors.surfaceVariant,
                    borderColor: active ? tokens.colors.primary : tokens.colors.outlineVariant,
                    borderRadius: tokens.radius.full,
                  },
                ]}
              >
                <TextLabel active={active} label={filter.label} />
              </Pressable>
            );
          })}
        </View>

        <View style={{ marginTop: tokens.spacing[3] }}>
          <StaleBanner
            isInitialLoading={initialLoading}
            isFetching={query.isFetching}
            hadError={query.isError}
            dataUpdatedAt={query.dataUpdatedAt}
          />
        </View>
      </View>

      {initialLoading ? (
        <View style={{ paddingHorizontal: tokens.spacing[4], paddingTop: tokens.spacing[2] }}>
          <TaskListSkeleton />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, items.length === 0 && styles.listEmpty]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void handleRefresh()}
              tintColor={tokens.colors.primary}
              colors={[tokens.colors.primary]}
            />
          }
          onEndReachedThreshold={0.4}
          onEndReached={loadMore}
          ListEmptyComponent={
            <EmptyState
              icon={hasStatusFilter ? 'filter-outline' : 'briefcase-outline'}
              title={hasStatusFilter ? 'No tasks in this state' : 'No tasks yet'}
              message={
                hasStatusFilter
                  ? 'Try switching to another status filter.'
                  : 'Tap + to publish your first task, attach files and track progress.'
              }
            />
          }
          ListFooterComponent={
            query.isFetchingNextPage ? (
              <ActivityIndicator
                size="small"
                color={tokens.colors.primary}
                style={{ marginVertical: tokens.spacing[4] }}
              />
            ) : null
          }
          renderItem={({ item }) => (
            <View style={{ marginBottom: tokens.spacing[3] }}>
              <TaskRow task={item} onPress={() => router.push(taskProgressHref(item.id))} />
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

function TextLabel({ active, label }: { active: boolean; label: string }) {
  const tokens = useTokens();
  return (
    <View style={styles.textLabel}>
      <Text
        variant="labelMedium"
        style={{ color: active ? tokens.colors.onPrimaryContainer : tokens.colors.onSurface }}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { paddingTop: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  titleWrap: { flex: 1 },
  fab: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  filterRow: { flexDirection: 'row', marginTop: 4 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1 },
  textLabel: { minHeight: 18, justifyContent: 'center' },
  listContent: { padding: 16, paddingTop: 8 },
  listEmpty: { flexGrow: 1, justifyContent: 'center' },
});
