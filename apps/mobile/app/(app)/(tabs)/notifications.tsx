import { EmptyState } from '@/components/common/EmptyState';
import { Screen } from '@/components/common/Screen';
import { ScreenHeader } from '@/components/common/ScreenHeader';

export default function NotificationsScreen() {
  return (
    <Screen>
      <ScreenHeader title="Alerts" subtitle="Teacher updates & reminders." />
      <EmptyState
        icon="notifications-outline"
        title="You're all caught up"
        message="Your in-app feed and push loop arrive with M19."
      />
    </Screen>
  );
}
