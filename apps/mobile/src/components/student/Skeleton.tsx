import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View, type ViewStyle } from 'react-native';

import { useTokens } from '@/lib/theme/theme';

export function SkeletonLine({ style }: { style?: ViewStyle }) {
  const tokens = useTokens();
  const [opacity] = useState(() => new Animated.Value(0.4));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.4,
          duration: 800,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        {
          height: 14,
          borderRadius: tokens.radius.sm,
          backgroundColor: tokens.colors.surfaceVariant,
          opacity,
        },
        style,
      ]}
    />
  );
}

export function TaskListSkeleton() {
  const tokens = useTokens();
  return (
    <View style={{ gap: tokens.spacing[3] }}>
      {[0, 1, 2].map((i) => (
        <View
          key={i}
          style={{
            backgroundColor: tokens.colors.surfaceVariant,
            borderRadius: tokens.radius.md,
            padding: tokens.spacing[4],
            gap: tokens.spacing[2],
          }}
        >
          <SkeletonLine style={{ width: '40%', height: 18 }} />
          <SkeletonLine style={{ width: '90%', height: 20 }} />
          <SkeletonLine style={{ width: '55%' }} />
        </View>
      ))}
    </View>
  );
}

export function StatSkeleton() {
  const tokens = useTokens();
  return (
    <View style={styles.row}>
      {[0, 1, 2].map((i) => (
        <View
          key={i}
          style={[
            styles.card,
            {
              backgroundColor: tokens.colors.surfaceVariant,
              borderRadius: tokens.radius.md,
              padding: tokens.spacing[4],
              gap: tokens.spacing[2],
            },
          ]}
        >
          <SkeletonLine style={{ width: '60%', height: 24 }} />
          <SkeletonLine style={{ width: '80%' }} />
        </View>
      ))}
    </View>
  );
}

export function DetailSkeleton() {
  const tokens = useTokens();
  return (
    <View style={{ gap: tokens.spacing[3] }}>
      <SkeletonLine style={{ width: '50%', height: 20 }} />
      <SkeletonLine style={{ width: '90%', height: 28 }} />
      <SkeletonLine style={{ width: '100%', height: 16 }} />
      <SkeletonLine style={{ width: '100%', height: 16 }} />
      <SkeletonLine style={{ width: '70%', height: 16 }} />
      {[0, 1].map((i) => (
        <View
          key={i}
          style={{
            backgroundColor: tokens.colors.surfaceVariant,
            borderRadius: tokens.radius.md,
            padding: tokens.spacing[4],
            gap: tokens.spacing[2],
          }}
        >
          <SkeletonLine style={{ width: '40%' }} />
          <SkeletonLine style={{ width: '80%', height: 18 }} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  card: {
    flexBasis: '30%',
    flexGrow: 1,
    minHeight: 96,
  },
});
