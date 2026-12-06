import { readAfterSettlingBrowserAutosaves } from './browser-autosaves.ts';
import type {
  CalendarQueryParams,
  CalendarYearQueryParams,
} from './schemas/calendar-query.ts';
import type {
  CalendarView,
  CalendarYearView,
} from './services/calendar-fns.ts';

export const readCalendarRoute = (
  input: CalendarQueryParams,
): Promise<CalendarView> =>
  readAfterSettlingBrowserAutosaves(async () => {
    const { readCalendarFn } = await import('./services/calendar-fns.ts');
    return readCalendarFn({ data: input });
  });

export const readCalendarYearRoute = (
  input: CalendarYearQueryParams,
): Promise<CalendarYearView> =>
  readAfterSettlingBrowserAutosaves(async () => {
    const { readCalendarYearFn } = await import('./services/calendar-fns.ts');
    return readCalendarYearFn({ data: input });
  });
