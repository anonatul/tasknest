import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { useTokens } from '@/lib/theme/theme';

interface TagProps {
  label: string;
  color: string;
}

export function Tag({ label, color }: TagProps) {
  const tokens = useTokens();
  return (
    <View
      style={[
        styles.tag,
        {
          backgroundColor: 'transparent',
          borderColor: color,
          borderRadius: tokens.radius.full,
          paddingHorizontal: tokens.spacing[2],
          paddingVertical: 2,
        },
      ]}
    >
      <Text
        variant="labelMedium"
        style={{ color, fontSize: 11, lineHeight: 14, fontWeight: '600' }}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
});
