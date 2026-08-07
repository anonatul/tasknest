import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/common/ScreenHeader';
import { EmptyState } from '@/components/common/EmptyState';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { FilterSheet } from '@/components/student/FilterSheet';
import { StaleBanner } from '@/components/student/StaleBanner';
import { TaskListSkeleton } from '@/components/student/Skeleton';
import { TaskListItemCard } from '@/components/student/TaskListItem';
import {
  createDefaultFilters,
  filtersToParams,
  DEFAULT_SORT,
  type TaskFilters,
} from '@/features/student/filters';
import { useTasks } from '@/features/student/queries';
import { taskDetailHref } from '@/features/student/routes';
import { usePullRefresh } from '@/features/student/useNetwork';
import { useTokens } from '@/lib/theme/theme';

export default function TasksScreen() {
  const tokens = useTokens();
  const [filters, setFilters] = useState<TaskFilters>(createDefaultFilters);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [searchDraft, setSearchDraft] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(searchDraft), 300);
    return () => clearTimeout(id);
  }, [searchDraft]);

  const params = useMemo(
    () => filtersToParams({ ...filters, q: debouncedQ }),
    [filters, debouncedQ],
  );

  const query = useTasks(params);
  const { refreshing, handleRefresh } = usePullRefresh(query.refetch);

  const items = useMemo(() => query.data?.pages.flatMap((page) => page.items) ?? [], [query.data]);
  const initialLoading = query.isPending && query.dataUpdatedAt === 0;
  const hasActiveFilters =
    filters.status !== undefined ||
    filters.type !== undefined ||
    filters.priority !== undefined ||
    filters.sort !== DEFAULT_SORT ||
    debouncedQ.trim().length > 0;

  const patchFilters = (patch: Partial<TaskFilters>) =>
    setFilters((prev) => ({ ...prev, ...patch }));

  const loadMore = () => {
    if (query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage();
    }
  };

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: tokens.colors.background }]}>
      <View style={[styles.header, { paddingHorizontal: tokens.spacing[4] }]}>
        <ScreenHeader title="Tasks" subtitle="Everything assigned to you." />
        <View style={[styles.searchRow, { gap: tokens.spacing[2] }]}>
          <View style={styles.searchWrap}>
            <Ionicons
              name="search"
              size={18}
              color={tokens.colors.onSurfaceVariant}
              style={styles.searchIcon}
            />
            <AppTextInput
              accessibilityLabel="Search tasks"
              placeholder="Search tasks"
              autoCorrect={false}
              value={searchDraft}
              onChangeText={setSearchDraft}
              style={[styles.searchInput, { paddingLeft: tokens.spacing[8] }]}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open filters"
            onPress={() => setSheetVisible(true)}
            style={[
              styles.filterBtn,
              {
                borderColor: hasActiveFilters
                  ? tokens.colors.primary
                  : tokens.colors.outlineVariant,
                borderRadius: tokens.radius.md,
                backgroundColor: hasActiveFilters ? tokens.colors.primaryContainer : 'transparent',
              },
            ]}
          >
            <Ionicons
              name="options-outline"
              size={20}
              color={hasActiveFilters ? tokens.colors.onPrimaryContainer : tokens.colors.onSurface}
            />
          </Pressable>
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
              icon={hasActiveFilters ? 'filter-outline' : 'checkbox-outline'}
              title={hasActiveFilters ? 'No tasks match your filters' : 'No tasks yet'}
              message={
                hasActiveFilters
                  ? 'Try clearing filters or searching for something else.'
                  : 'Tasks assigned to you will appear here.'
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
              <TaskListItemCard task={item} onPress={() => router.push(taskDetailHref(item.id))} />
            </View>
          )}
        />
      )}

      <FilterSheet
        visible={sheetVisible}
        onDismiss={() => setSheetVisible(false)}
        filters={filters}
        onChange={patchFilters}
        onClear={() => setFilters((prev) => ({ ...createDefaultFilters(), q: prev.q }))}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  header: {
    paddingTop: 8,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchWrap: {
    flex: 1,
    position: 'relative',
    justifyContent: 'center',
  },
  searchIcon: {
    position: 'absolute',
    left: 16,
    zIndex: 1,
  },
  searchInput: {
    flex: 1,
  },
  filterBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  listContent: {
    padding: 16,
    paddingTop: 8,
  },
  listEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
});
