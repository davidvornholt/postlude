import { createFileRoute } from '@tanstack/react-router';
import {
  eveningActions,
  readEveningWithDay,
} from '#/features/journal/services/evening-fns.ts';
import {
  readEntry,
  readTodayJournalDay,
  saveDraft,
} from '#/features/journal/services/journal-fns.ts';
import { readWeekWithDay } from '#/features/journal/services/week-fns.ts';
import { DayPage } from '#/features/journal/ui/day-page.tsx';
import { pageTitle } from '#/shared/ui/page-title.ts';

/**
 * Today, at the plain address.
 *
 * Which day "today" is comes from the server, not from this route: it asks for
 * a day without naming one and the server answers with its own clock, under the
 * 04:00 rule. That is what keeps a phone opened at half past midnight on the
 * same page as the laptop it was left on.
 *
 * The page sets the shared frame itself rather than taking one from the shell,
 * because the day's room has to run edge to edge and cannot escape a frame the
 * shell has already closed around it.
 */
const TodayRoute = () => {
  const { anniversaries, entry, today, evening, week } = Route.useLoaderData();
  return (
    <DayPage
      anniversaries={anniversaries}
      entry={entry}
      evening={evening}
      eveningActions={eveningActions}
      readEntry={readEntry}
      save={saveDraft}
      today={today}
      week={week}
    />
  );
};

export const Route = createFileRoute('/_app/')({
  // Which day today is comes back with the entry, so the evening and the
  // week around it are read after.
  loader: async () => {
    const day = await readTodayJournalDay();
    const [evening, week] = await Promise.all([
      readEveningWithDay(day.entry.date),
      readWeekWithDay(day.entry.date),
    ]);
    return { ...day, evening, week };
  },
  component: TodayRoute,
  head: () => ({ meta: [{ title: pageTitle('Today') }] }),
});
