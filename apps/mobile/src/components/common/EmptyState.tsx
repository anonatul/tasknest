import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { Surface, Text } from 'react-native-paper';

import { useTokens } from '@/lib/theme/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

interface EmptyStateProps {
  icon: IoniconName;
  title: string;
  message?: string;
}

export function EmptyState({ icon, title, message }: EmptyStateProps) {
  const tokens = useTokens();
  return (
    <Surface
      mode="flat"
      elevation={0}
      style={[
        styles.card,
        {
          backgroundColor: tokens.colors.surfaceVariant,
          borderRadius: tokens.radius.md,
          padding: tokens.spacing[6],
          gap: tokens.spacing[3],
        },
      ]}
    >
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={32} color={tokens.colors.primary} />
      </View>
      <Text variant="titleMedium" style={{ color: tokens.colors.onSurface, textAlign: 'center' }}>
        {title}
      </Text>
      {message ? (
        <Text
          variant="bodyMedium"
          style={{ color: tokens.colors.onSurfaceVariant, textAlign: 'center' }}
        >
          {message}
        </Text>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    paddingVertical: 36,
  },
  iconWrap: {
    marginBottom: 8,
  },
});
