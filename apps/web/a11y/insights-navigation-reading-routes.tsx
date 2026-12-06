import { type AnyRoute, createRoute } from '@tanstack/react-router';

import { journalMonthOf } from '../src/features/journal/calendar.ts';
import type { CalendarQueryParams } from '../src/features/journal/schemas/calendar-query.ts';
import { decodeCalendarQuery } from '../src/features/journal/schemas/calendar-query.ts';
import type {
  CalendarView,
  CalendarYearView,
} from '../src/features/journal/services/calendar-fns.ts';
import { CalendarPage } from '../src/features/journal/ui/calendar-page.tsx';
import { YearStreet } from '../src/features/journal/ui/year-street.tsx';
import { pageTitle } from '../src/shared/ui/page-title.ts';
import type { InsightsNavigationFixtureConfig } from './insights-navigation-fixture-contract.ts';

type ReadingRoutesInput = {
  readonly appRoute: AnyRoute;
  readonly config: InsightsNavigationFixtureConfig;
};

/** The one written day of the fixture's journal. */
const written = {
  date: '2026-08-19',
  energy: 'fresh',
  journalWords: 42,
  scriptureWords: 0,
} as const;
const writtenYear = 2026;

const calendarViewOn = (
  config: InsightsNavigationFixtureConfig,
  query: CalendarQueryParams,
): CalendarView => {
  const currentMonth = journalMonthOf(config.today);
  const month =
    query.month ??
    (query.day === undefined ? currentMonth : journalMonthOf(query.day));
  return {
    days:
      month === currentMonth
        ? [
            {
              ...written,
              closedAt: '22:10',
              hasEntry: true,
              hasScripture: false,
              snippet: 'A selected calendar memory.',
            },
          ]
        : [],
    earliest: '2026-08-01',
    month,
    today: config.today,
  };
};

const calendarYearViewOn = (
  config: InsightsNavigationFixtureConfig,
  year: number,
): CalendarYearView => ({
  days: year === writtenYear ? [written] : [],
  earliest: '2026-08-01',
  today: config.today,
  year,
});

export const createReadingNavigationRoutes = ({
  appRoute,
  config,
}: ReadingRoutesInput): ReadonlyArray<AnyRoute> => {
  // As the app's own route does: a year in the address is that year's street,
  // and without one the address is a month's front.
  const calendarRoute = createRoute({
    component: () => {
      const search = calendarRoute.useSearch();
      const calendar = calendarRoute.useLoaderData();
      return calendar.at === 'street' ? (
        <YearStreet cameFrom={search.month} view={calendar.view} />
      ) : (
        <CalendarPage requestedDay={search.day} view={calendar.view} />
      );
    },
    getParentRoute: () => appRoute,
    head: () => ({ meta: [{ title: pageTitle('Calendar') }] }),
    loader: ({ deps }: { readonly deps: CalendarQueryParams }) =>
      deps.year === undefined
        ? { at: 'front' as const, view: calendarViewOn(config, deps) }
        : {
            at: 'street' as const,
            view: calendarYearViewOn(config, deps.year),
          },
    loaderDeps: ({ search }) => search,
    path: '/calendar',
    validateSearch: decodeCalendarQuery,
  });
  return [calendarRoute];
};
