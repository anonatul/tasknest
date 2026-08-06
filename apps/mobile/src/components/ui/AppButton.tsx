import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Text } from 'react-native-paper';

import { useTokens } from '@/lib/theme/theme';

interface AppButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  label: string;
  loading?: boolean;
  variant?: 'filled' | 'outline';
  style?: StyleProp<ViewStyle>;
}

export function AppButton({
  label,
  loading = false,
  disabled,
  variant = 'filled',
  style,
  onPress,
  ...rest
}: AppButtonProps) {
  const tokens = useTokens();
  const isFilled = variant === 'filled';
  const backgroundColor = isFilled ? tokens.colors.primary : 'transparent';
  const textColor = isFilled ? tokens.colors.onPrimary : tokens.colors.primary;

  return (
    <Pressable
      {...rest}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled === true || loading, busy: loading }}
      disabled={disabled === true || loading}
      onPress={onPress}
      style={({ pressed }) => [
        {
          backgroundColor,
          borderColor: tokens.colors.primary,
          borderWidth: isFilled ? 0 : 1,
          borderRadius: tokens.radius.md,
          minHeight: tokens.touchTarget,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: tokens.spacing[2],
          paddingHorizontal: tokens.spacing[4],
          opacity: disabled === true ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={textColor} /> : null}
      <Text variant="labelLarge" style={{ color: textColor, fontWeight: '600' }}>
        {label}
      </Text>
    </Pressable>
  );
}
