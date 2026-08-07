import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { Surface, Text } from 'react-native-paper';

import { useTokens } from '@/lib/theme/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

interface StatCardProps {
  icon: IoniconName;
  label: string;
  value: number;
  color: string;
  onPress?: () => void;
}

export function StatCard({ icon, label, value, color, onPress }: StatCardProps) {
  const tokens = useTokens();
  return (
    <Surface
      mode="flat"
      elevation={0}
      onTouchEnd={onPress}
      style={[
        styles.card,
        {
          backgroundColor: tokens.colors.surfaceVariant,
          borderRadius: tokens.radius.md,
          padding: tokens.spacing[4],
        },
      ]}
    >
      <Ionicons name={icon} size={18} color={color} />
      <Text
        variant="headlineMedium"
        style={{ color: tokens.colors.onSurface, fontWeight: '700', marginTop: tokens.spacing[1] }}
      >
        {value}
      </Text>
      <Text variant="labelMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
        {label}
      </Text>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    flexBasis: '45%',
    flexGrow: 1,
    minWidth: 0,
  },
});
