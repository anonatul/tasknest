import { EmptyState } from '@/components/common/EmptyState';
import { Screen } from '@/components/common/Screen';
import { ScreenHeader } from '@/components/common/ScreenHeader';

export default function ManageScreen() {
  return (
    <Screen>
      <ScreenHeader title="Manage" subtitle="Your classes at a glance." />
      <EmptyState
        icon="briefcase-outline"
        title="No classes yet"
        message="Publish tasks, attach files and track progress here (M18)."
      />
    </Screen>
  );
}
