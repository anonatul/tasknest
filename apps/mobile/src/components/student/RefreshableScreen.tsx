import type { ReactNode } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTokens } from '@/lib/theme/theme';

interface RefreshableScreenProps {
  children: ReactNode;
  refreshing: boolean;
  onRefresh: () => void;
  style?: StyleProp<ViewStyle>;
}

export function RefreshableScreen({
  children,
  refreshing,
  onRefresh,
  style,
}: RefreshableScreenProps) {
  const tokens = useTokens();
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: tokens.colors.background }, style]}>
      <ScrollView
        contentContainerStyle={{ padding: tokens.spacing[4] }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={tokens.colors.primary}
            colors={[tokens.colors.primary]}
          />
        }
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
