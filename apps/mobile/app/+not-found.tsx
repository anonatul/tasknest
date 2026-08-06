import { Link } from 'expo-router';
import { Text } from 'react-native-paper';

import { EmptyState } from '@/components/common/EmptyState';
import { Screen } from '@/components/common/Screen';
import { ROUTES } from '@/constants/routes';
import { useTokens } from '@/lib/theme/theme';
import { useAuthStore } from '@/store/auth';

export default function NotFoundScreen() {
  const signedIn = useAuthStore((state) => state.status === 'signedIn');
  const tokens = useTokens();
  return (
    <Screen>
      <EmptyState
        icon="map-outline"
        title="Screen not found"
        message="This route does not exist (yet)."
      />
      <Link href={signedIn ? ROUTES.dashboard : ROUTES.login} style={{ alignSelf: 'center' }}>
        <Text variant="labelLarge" style={{ color: tokens.colors.primary }}>
          Go back
        </Text>
      </Link>
    </Screen>
  );
}
