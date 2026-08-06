import { EmptyState } from '@/components/common/EmptyState';
import { Screen } from '@/components/common/Screen';

export default function ChangePasswordScreen() {
  return (
    <Screen>
      <EmptyState
        icon="key-outline"
        title="Password change required"
        message="Your administrator reset your password. The change-password flow ships with the M16 auth milestone — please use the login step to proceed for now."
      />
    </Screen>
  );
}
