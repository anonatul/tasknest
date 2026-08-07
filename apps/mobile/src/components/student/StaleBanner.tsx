import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { useTokens } from '@/lib/theme/theme';

const STALE_THRESHOLD_MS = 5 * 60 * 1000;

interface StaleBannerProps {
  isInitialLoading?: boolean;
  isFetching?: boolean;
  hadError?: boolean;
  dataUpdatedAt?: number;
}

type BannerState = 'loading' | 'offline' | 'refreshing' | 'stale' | null;

function resolveState(props: StaleBannerProps): BannerState {
  const { isInitialLoading, isFetching, hadError, dataUpdatedAt } = props;
  if (isInitialLoading) return 'loading';
  if (hadError) return 'offline';
  if (isFetching) return 'refreshing';
  if (
    typeof dataUpdatedAt === 'number' &&
    dataUpdatedAt > 0 &&
    Date.now() - dataUpdatedAt > STALE_THRESHOLD_MS
  ) {
    return 'stale';
  }
  return null;
}

export function StaleBanner(props: StaleBannerProps) {
  const tokens = useTokens();
  const state = resolveState(props);

  if (state === null || state === 'loading') return null;

  const config =
    state === 'offline'
      ? {
          icon: 'cloud-offline-outline' as const,
          message: 'Offline — showing your last saved view',
        }
      : state === 'refreshing'
        ? { icon: 'sync-outline' as const, message: 'Refreshing…' }
        : { icon: 'cloud-done-outline' as const, message: 'Showing cached view' };

  const tint = tokens.colors.warning;

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.banner,
        {
          backgroundColor: tokens.colors.surfaceVariant,
          borderRadius: tokens.radius.sm,
          marginBottom: tokens.spacing[3],
          paddingVertical: tokens.spacing[2],
          paddingHorizontal: tokens.spacing[3],
        },
      ]}
    >
      <Ionicons name={config.icon} size={16} color={tint} />
      <Text variant="labelMedium" style={{ color: tint, flexShrink: 1 }}>
        {config.message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
