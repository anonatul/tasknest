import { EmptyState } from '@/components/common/EmptyState';
import { Screen } from '@/components/common/Screen';
import { ScreenHeader } from '@/components/common/ScreenHeader';

export default function DashboardScreen() {
  return (
    <Screen>
      <ScreenHeader title="Dashboard" subtitle="What needs your attention today." />
      <EmptyState
        icon="sunny-outline"
        title="Nothing due right now"
        message="Pending, due-today and upcoming tasks will land here once the tasks API is wired (M17)."
      />
    </Screen>
  );
}
