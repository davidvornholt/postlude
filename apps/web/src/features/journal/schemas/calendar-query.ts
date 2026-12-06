import { Schema } from 'effect';

import { isJournalMonth, isJournalYear } from '../calendar.ts';
import { JournalDateSchema } from './entry.ts';

export const JournalMonthSchema = Schema.String.check(
  Schema.makeFilter(isJournalMonth, { message: 'Invalid journal month' }),
);

export const JournalYearSchema = Schema.Number.check(
  Schema.makeFilter(isJournalYear, { message: 'Invalid journal year' }),
);

/**
 * Where the calendar is. A `year` shows that year's street, and a `month`
 * beside it is the front the reader came back from. Without a year, the
 * address is a month's front, with the `day` whose window is marked on it.
 */
export const CalendarQuery = Schema.Struct({
  day: Schema.optional(JournalDateSchema),
  month: Schema.optional(JournalMonthSchema),
  year: Schema.optional(JournalYearSchema),
});

export type CalendarQueryParams = Schema.Schema.Type<typeof CalendarQuery>;

export const decodeCalendarQuery = Schema.decodeUnknownSync(CalendarQuery);

export const CalendarYearQuery = Schema.Struct({ year: JournalYearSchema });

export type CalendarYearQueryParams = Schema.Schema.Type<
  typeof CalendarYearQuery
>;

export const decodeCalendarYearQuery =
  Schema.decodeUnknownSync(CalendarYearQuery);
