import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTokens } from '@/lib/theme/theme';

interface ScreenProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  scroll?: boolean;
}

export function Screen({ children, style, scroll = true }: ScreenProps) {
  const tokens = useTokens();
  const background = {
    flex: 1,
    backgroundColor: tokens.colors.background,
  };
  const content = {
    padding: tokens.spacing[4],
  };

  if (!scroll) {
    return (
      <SafeAreaView style={[background, style]}>
        <View style={[content, styles.fill]}>{children}</View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[background, style]}>
      <ScrollView
        contentContainerStyle={content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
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
