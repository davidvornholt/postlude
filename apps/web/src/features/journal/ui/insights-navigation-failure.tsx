import { ActionLink } from '#/shared/ui/action-link.tsx';

import { journalDateLabel } from '../day-label.ts';
import type { JournalDate } from '../journal-day.ts';

type InsightsNavigationFailureProps = {
  readonly date: JournalDate;
  readonly onOpen: () => void;
};

export const InsightsNavigationFailure = ({
  date,
  onOpen,
}: InsightsNavigationFailureProps) => (
  // A filled ground, as every notice has, so it is found under the bar by a
  // reader who pressed Insights and is looking at the page they were on.
  <p
    className="border border-critical bg-critical-subtle px-4 py-3 text-ink text-sm"
    role="alert"
  >
    Insights stayed closed because changes from{' '}
    <ActionLink
      variant="quiet"
      onClick={onOpen}
      params={{ date }}
      to="/day/$date"
    >
      {journalDateLabel(date)}
    </ActionLink>{' '}
    could not be saved. Open that day to recover the draft, then try Insights
    again.
  </p>
);
