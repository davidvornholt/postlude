import { createFileRoute } from '@tanstack/react-router';
import { Option, Schema } from 'effect';

import {
  readCalendarRoute,
  readCalendarYearRoute,
} from '#/features/journal/browser-calendar-navigation.ts';
import { journalMonthOf } from '#/features/journal/calendar.ts';
import {
  CalendarQuery,
  type CalendarQueryParams,
} from '#/features/journal/schemas/calendar-query.ts';
import { CalendarPage } from '#/features/journal/ui/calendar-page.tsx';
import { YearStreet } from '#/features/journal/ui/year-street.tsx';
import { pageTitle } from '#/shared/ui/page-title.ts';

const decodeSearch = Schema.decodeUnknownOption(CalendarQuery);

const calendarSearch = (search: Record<string, unknown>): CalendarQueryParams =>
  Option.getOrElse(decodeSearch(search), (): CalendarQueryParams => ({}));

/**
 * The calendar at its two distances. A `year` in the address is that year's
 * street; without one it is a month's front. On the street, a `month` in the
 * address is the front the reader stepped back from, which the street marks
 * and does not load.
 */
const CalendarRoute = () => {
  const { day, month } = Route.useSearch();
  const calendar = Route.useLoaderData();
  return calendar.at === 'street' ? (
    <YearStreet cameFrom={month} view={calendar.view} />
  ) : (
    <CalendarPage requestedDay={day} view={calendar.view} />
  );
};

export const Route = createFileRoute('/_app/calendar')({
  validateSearch: calendarSearch,
  loaderDeps: ({ search }) =>
    search.year === undefined
      ? {
          month:
            search.month ??
            (search.day === undefined ? undefined : journalMonthOf(search.day)),
          year: undefined,
        }
      : { month: undefined, year: search.year },
  loader: async ({ deps }) =>
    deps.year === undefined
      ? {
          at: 'front' as const,
          view: await readCalendarRoute({ month: deps.month }),
        }
      : {
          at: 'street' as const,
          view: await readCalendarYearRoute({ year: deps.year }),
        },
  component: CalendarRoute,
  head: () => ({ meta: [{ title: pageTitle('Calendar') }] }),
});
