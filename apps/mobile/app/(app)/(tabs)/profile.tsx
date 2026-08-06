import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Surface, Text } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { AppButton } from '@/components/ui/AppButton';
import { useTokens } from '@/lib/theme/theme';
import { logout } from '@/services/auth';
import { useAuthStore } from '@/store/auth';

export default function ProfileScreen() {
  const tokens = useTokens();
  const user = useAuthStore((state) => state.user);
  const [signingOut, setSigningOut] = useState(false);

  const onLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <Screen>
      <ScreenHeader title="Profile" subtitle="Your account details." />
      <Surface
        mode="flat"
        elevation={0}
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
        <Text variant="titleLarge" style={{ color: tokens.colors.onSurface }}>
          {user?.fullName ?? 'Signing in…'}
        </Text>
        <Text variant="bodyMedium" style={{ color: tokens.colors.onSurfaceVariant }}>
          {user?.email}
        </Text>
        <View
          style={[
            styles.role,
            { backgroundColor: tokens.colors.primaryContainer, borderRadius: tokens.radius.sm },
          ]}
        >
          <Text
            variant="labelMedium"
            style={{ color: tokens.colors.onPrimaryContainer, fontWeight: '600' }}
          >
            {user?.role ?? '—'}
          </Text>
        </View>
      </Surface>

      <AppButton
        label="Sign out"
        variant="outline"
        loading={signingOut}
        onPress={() => void onLogout()}
        style={styles.logout}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingVertical: 20,
  },
  role: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 4,
  },
  logout: {
    marginTop: 24,
  },
});
