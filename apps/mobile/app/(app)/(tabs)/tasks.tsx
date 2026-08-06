import { EmptyState } from '@/components/common/EmptyState';
import { Screen } from '@/components/common/Screen';
import { ScreenHeader } from '@/components/common/ScreenHeader';

export default function TasksScreen() {
  return (
    <Screen>
      <ScreenHeader title="Tasks" subtitle="Everything assigned to you." />
      <EmptyState
        icon="checkbox-outline"
        title="No tasks to show"
        message="Your task list with filters, search and status chips ships with M17."
      />
    </Screen>
  );
}
