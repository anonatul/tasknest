import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Surface, Text } from 'react-native-paper';

import { ScreenHeader } from '@/components/common/ScreenHeader';
import { EmptyState } from '@/components/common/EmptyState';
import { StatCard } from '@/components/student/StatCard';
import { StaleBanner } from '@/components/student/StaleBanner';
import { RefreshableScreen } from '@/components/student/RefreshableScreen';
import { StatSkeleton } from '@/components/student/Skeleton';
import { useDashboard } from '@/features/student/queries';
import { usePullRefresh } from '@/features/student/useNetwork';
import { formatDateTime } from '@/features/student/date';
import { useTokens } from '@/lib/theme/theme';

export default function DashboardScreen() {
  const tokens = useTokens();
  const query = useDashboard();
  const { refreshing, handleRefresh } = usePullRefresh(query.refetch);

  const isLoading = query.isPending && query.dataUpdatedAt === 0;
  const isEmpty =
    query.data !== undefined &&
    query.data.pending === 0 &&
    query.data.dueToday === 0 &&
    query.data.overdue === 0 &&
    query.data.upcoming === 0 &&
    query.data.unread === 0 &&
    query.data.latestAnnouncement === null;

  return (
    <RefreshableScreen refreshing={refreshing} onRefresh={() => void handleRefresh()}>
      <ScreenHeader title="Dashboard" subtitle="What needs your attention today." />
      <StaleBanner
        isInitialLoading={isLoading}
        isFetching={query.isFetching}
        hadError={query.isError}
        dataUpdatedAt={query.dataUpdatedAt}
      />

      {isLoading ? (
        <StatSkeleton />
      ) : isEmpty ? (
        <EmptyState
          icon="sunny-outline"
          title="Nothing due right now"
          message="Pending, due-today and upcoming tasks will appear here."
        />
      ) : (
        <>
          <View style={[styles.statGrid, { gap: tokens.spacing[3] }]}>
            <StatCard
              icon="alert-circle-outline"
              label="Overdue"
              value={query.data?.overdue ?? 0}
              color={tokens.colors.error}
            />
            <StatCard
              icon="today-outline"
              label="Due today"
              value={query.data?.dueToday ?? 0}
              color={tokens.colors.warning}
            />
            <StatCard
              icon="calendar-outline"
              label="Next 7 days"
              value={query.data?.upcoming ?? 0}
              color={tokens.colors.info}
            />
            <StatCard
              icon="layers-outline"
              label="Pending"
              value={query.data?.pending ?? 0}
              color={tokens.colors.primary}
            />
          </View>

          <View style={{ marginTop: tokens.spacing[5] }}>
            <View style={[styles.sectionTitle, { marginBottom: tokens.spacing[3] }]}>
              <Ionicons
                name="notifications-outline"
                size={18}
                color={tokens.colors.onSurfaceVariant}
              />
              <Text
                variant="titleMedium"
                style={{ color: tokens.colors.onSurface, fontWeight: '600' }}
              >
                {query.data?.unread ?? 0} unread alert{(query.data?.unread ?? 0) === 1 ? '' : 's'}
              </Text>
            </View>
          </View>

          {query.data?.latestAnnouncement ? (
            <Surface
              mode="flat"
              elevation={0}
              style={[
                styles.announcement,
                {
                  backgroundColor: tokens.colors.surfaceVariant,
                  borderRadius: tokens.radius.md,
                  padding: tokens.spacing[4],
                  marginTop: tokens.spacing[3],
                },
              ]}
            >
              <Text variant="labelMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
                Latest announcement
              </Text>
              <Text
                variant="titleMedium"
                style={{
                  color: tokens.colors.onSurface,
                  fontWeight: '600',
                  marginTop: tokens.spacing[1],
                }}
              >
                {query.data.latestAnnouncement.title}
              </Text>
              {query.data.latestAnnouncement.body ? (
                <Text
                  variant="bodyMedium"
                  numberOfLines={2}
                  style={{ color: tokens.colors.onSurfaceVariant, marginTop: tokens.spacing[1] }}
                >
                  {query.data.latestAnnouncement.body}
                </Text>
              ) : null}
              <Text
                variant="labelMedium"
                style={{ color: tokens.colors.onSurfaceVariant, marginTop: tokens.spacing[2] }}
              >
                {formatDateTime(query.data.latestAnnouncement.createdAt)}
              </Text>
            </Surface>
          ) : null}

          {query.data !== undefined && !isEmpty ? (
            <Text
              variant="labelMedium"
              style={{ color: tokens.colors.onSurfaceVariant, marginTop: tokens.spacing[4] }}
            >
              Swipe down to refresh.
            </Text>
          ) : null}
        </>
      )}
    </RefreshableScreen>
  );
}

const styles = StyleSheet.create({
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  announcement: {
    borderWidth: 1,
  },
});
