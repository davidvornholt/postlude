import { createServerFn } from '@tanstack/react-start';
import { Effect } from 'effect';

import { sessionRequired } from '#/shared/auth/auth-middleware.ts';
import { frontWeeks, type JournalMonth, journalMonthOf } from '../calendar.ts';
import { clockTimeIn } from '../clock-time.ts';
import { type DayBrief, dayBriefFieldOf } from '../day-brief.ts';
import { formatJournalDate, type JournalDate } from '../journal-day.ts';
import {
  decodeCalendarQuery,
  decodeCalendarYearQuery,
} from '../schemas/calendar-query.ts';
import type { DayLight } from '../schemas/day-light.ts';
import type { EntryPreview } from '../schemas/entry-preview.ts';
import { archiveSnippet } from '../snippet.ts';
import type { WindowDay } from '../window-light.ts';
import { EntryRepository } from './entry-repository.ts';
import { currentJournalDate } from './journal-fns.ts';
import { runJournalEffect } from './journal-runtime.ts';

/** A day of the year's street: its window and nothing else. */
export type CalendarYearDay = WindowDay & {
  readonly date: JournalDate;
};

/** A day of a month's front: its window, and the line shown under the front. */
export type CalendarDay = CalendarYearDay & {
  /** The clock time the day was closed at, as "22:10"; absent while it is open. */
  readonly closedAt?: string;
  /** Whether anything is kept for the day: writing, or a passage or topic. */
  readonly hasEntry: boolean;
  /** Whether the morning noted a passage or a topic. */
  readonly hasScripture: boolean;
  readonly snippet: string;
  readonly brief?: DayBrief;
};

export type CalendarView = {
  /** The days with writing or a rating among the weeks the front shows. */
  readonly days: ReadonlyArray<CalendarDay>;
  readonly earliest: JournalDate | undefined;
  readonly month: JournalMonth;
  readonly today: JournalDate;
};

export type CalendarYearView = {
  /** The days of the year with writing or a rating. */
  readonly days: ReadonlyArray<CalendarYearDay>;
  readonly earliest: JournalDate | undefined;
  readonly today: JournalDate;
  readonly year: number;
};

/** Every day of the journal with writing or a rating, as its window alone. */
export type JournalStreetView = {
  readonly days: ReadonlyArray<CalendarYearDay>;
  readonly earliest: JournalDate | undefined;
  readonly today: JournalDate;
};

const hasScripture = (entry: EntryPreview | undefined): boolean =>
  entry !== undefined &&
  (entry.scriptureReference !== undefined ||
    entry.scriptureTopic !== undefined);

/**
 * A front's days, oldest first. A day is listed when it has an entry or a
 * rating, and it can have either without the other: a passage noted with no
 * words to count, or an evening rated with nothing written.
 */
const calendarDaysOf = (
  entries: ReadonlyArray<EntryPreview>,
  lights: ReadonlyArray<DayLight>,
  timeZone: string,
): ReadonlyArray<CalendarDay> => {
  const entryOn = new Map(entries.map((entry) => [entry.date, entry]));
  const lightOn = new Map(lights.map((light) => [light.date, light]));
  const dates = [...new Set([...entryOn.keys(), ...lightOn.keys()])].sort();
  return dates.map((date) => {
    const entry = entryOn.get(date);
    const light = lightOn.get(date);
    const closedAt = light?.closedAt ?? null;
    return {
      date,
      journalWords: entry?.journalWordCount ?? light?.journalWords ?? 0,
      scriptureWords: entry?.scriptureWordCount ?? light?.scriptureWords ?? 0,
      energy: light?.energy ?? null,
      ...(closedAt === null
        ? {}
        : { closedAt: clockTimeIn(closedAt, timeZone) }),
      hasEntry: entry !== undefined,
      hasScripture: hasScripture(entry),
      snippet: entry === undefined ? '' : archiveSnippet(entry),
      ...(entry === undefined ? {} : dayBriefFieldOf(entry)),
    };
  });
};

export const readCalendarFn = createServerFn({ method: 'GET' })
  .middleware([sessionRequired])
  .validator((input: unknown) => decodeCalendarQuery(input ?? {}))
  .handler(({ data }): Promise<CalendarView> => {
    const today = currentJournalDate();
    const month =
      data.month ?? journalMonthOf(data.day === undefined ? today : data.day);
    // The front shows whole weeks, so it reads the neighbouring months' days
    // that fill its first and last row as well.
    const shown = frontWeeks(month)
      .flat()
      .filter((date) => date !== undefined);
    const [from] = shown;
    const to = shown.at(-1);
    if (from === undefined || to === undefined) {
      throw new Error('The calendar month has no days.');
    }

    return runJournalEffect(
      Effect.gen(function* () {
        const entries = yield* EntryRepository;
        // Read when the function runs rather than when this module is
        // imported, so a route can be loaded where no environment is set.
        const { env } = yield* Effect.promise(() => import('#/shared/env.ts'));
        const calendar = yield* entries.readCalendar({ from, to, today });
        return {
          today,
          month,
          earliest: calendar.earliest,
          days: calendarDaysOf(
            calendar.entries,
            calendar.lights,
            env.JOURNAL_TIME_ZONE,
          ),
        };
      }),
    );
  });

const firstMonthOfYear = 1;
const lastMonthOfYear = 12;
const lastDayOfDecember = 31;

const yearDayOf = ({
  date,
  journalWords,
  scriptureWords,
  energy,
}: DayLight): CalendarYearDay => ({
  date,
  journalWords,
  scriptureWords,
  energy,
});

export const readCalendarYearFn = createServerFn({ method: 'GET' })
  .middleware([sessionRequired])
  .validator((input: unknown) => decodeCalendarYearQuery(input))
  .handler(({ data: { year } }): Promise<CalendarYearView> => {
    const today = currentJournalDate();
    const from = formatJournalDate({ year, month: firstMonthOfYear, day: 1 });
    const to = formatJournalDate({
      year,
      month: lastMonthOfYear,
      day: lastDayOfDecember,
    });

    return runJournalEffect(
      Effect.gen(function* () {
        const entries = yield* EntryRepository;
        const calendar = yield* entries.readCalendarYear({ from, to, today });
        return {
          today,
          year,
          earliest: calendar.earliest,
          days: calendar.lights.map(yearDayOf),
        };
      }),
    );
  });

const firstJournalDate = formatJournalDate({
  year: 1,
  month: firstMonthOfYear,
  day: 1,
});

/**
 * The whole journal as windows, from its first day to today, for the street
 * the search page stands on. It reads what a year's street reads, a few
 * numbers a day and no prose, so every year of it stays small.
 */
export const readJournalStreetFn = createServerFn({ method: 'GET' })
  .middleware([sessionRequired])
  .handler((): Promise<JournalStreetView> => {
    const today = currentJournalDate();
    return runJournalEffect(
      Effect.gen(function* () {
        const entries = yield* EntryRepository;
        const calendar = yield* entries.readCalendarYear({
          from: firstJournalDate,
          to: today,
          today,
        });
        return {
          today,
          earliest: calendar.earliest,
          days: calendar.lights.map(yearDayOf),
        };
      }),
    );
  });
