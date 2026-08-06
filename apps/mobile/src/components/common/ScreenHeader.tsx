import { Text } from 'react-native-paper';

import { useTokens } from '@/lib/theme/theme';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
}

export function ScreenHeader({ title, subtitle }: ScreenHeaderProps) {
  const tokens = useTokens();
  return (
    <Text
      variant="headlineSmall"
      style={{
        color: tokens.colors.onBackground,
        fontWeight: '700',
        marginBottom: tokens.spacing[4],
      }}
    >
      {title}
      {subtitle ? (
        <Text
          variant="bodyMedium"
          style={{
            color: tokens.colors.onSurfaceVariant,
            fontWeight: '400',
          }}
        >
          {'\n'}
          {subtitle}
        </Text>
      ) : null}
    </Text>
  );
}
