import { TextInput, type TextInputProps } from 'react-native';

import { useTokens } from '@/lib/theme/theme';

export function AppTextInput({ style, ...rest }: TextInputProps) {
  const tokens = useTokens();
  return (
    <TextInput
      {...rest}
      placeholderTextColor={tokens.colors.onSurfaceDisabled}
      selectionColor={tokens.colors.primary}
      style={[
        {
          color: tokens.colors.onSurface,
          backgroundColor: tokens.colors.surfaceVariant,
          borderRadius: tokens.radius.md,
          borderWidth: 1,
          borderColor: tokens.colors.outlineVariant,
          minHeight: tokens.touchTarget,
          paddingHorizontal: tokens.spacing[4],
          paddingVertical: tokens.spacing[3],
          fontSize: tokens.typography.bodyLarge,
        },
        style,
      ]}
    />
  );
}
