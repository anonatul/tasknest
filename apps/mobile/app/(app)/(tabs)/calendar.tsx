import { EmptyState } from '@/components/common/EmptyState';
import { Screen } from '@/components/common/Screen';
import { ScreenHeader } from '@/components/common/ScreenHeader';

export default function CalendarScreen() {
  return (
    <Screen>
      <ScreenHeader title="Calendar" subtitle="Deadlines month by month." />
      <EmptyState
        icon="calendar-outline"
        title="Nothing scheduled"
        message="Deadline markers will render here once the calendar endpoint is wired (M17)."
      />
    </Screen>
  );
}
