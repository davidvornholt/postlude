import { Effect, Schema } from 'effect';
import type { SqlClient } from 'effect/sql';

import { journalReadError } from '../errors/journal-errors.ts';
import type { JournalDate } from '../journal-day.ts';
import { type DayLight, DayLightFromRow } from '../schemas/day-light.ts';
import { EarliestDateFromRow } from '../schemas/entry.ts';
import {
  type EntryPreview,
  EntryPreviewFromRow,
} from '../schemas/entry-preview.ts';
import { exportableStoredEntry } from './entry-content-sql.ts';
import { inRepeatableReadSnapshot } from './read-snapshot.ts';

const exactParseOptions = { onExcessProperty: 'error' } as const;
const decodeEntries = Schema.decodeUnknownEffect(
  Schema.Array(EntryPreviewFromRow),
  exactParseOptions,
);
const decodeEarliestDates = Schema.decodeUnknownEffect(
  Schema.Array(EarliestDateFromRow),
);
const decodeDayLights = Schema.decodeUnknownEffect(
  Schema.Array(DayLightFromRow),
  exactParseOptions,
);

export type CalendarRead = {
  readonly earliest: JournalDate | undefined;
  readonly entries: ReadonlyArray<EntryPreview>;
  /** What each day's window shows, for the days that were written or rated. */
  readonly lights: ReadonlyArray<DayLight>;
};

export type CalendarYearRead = Omit<CalendarRead, 'entries'>;

export type CalendarReadRequest = {
  readonly from: JournalDate;
  readonly to: JournalDate;
  readonly today: JournalDate;
};

const earliestCalendarDate = (sql: SqlClient.SqlClient, today: JournalDate) =>
  sql`
    select min(entry_date) as entry_date
    from entry
    where ${exportableStoredEntry(sql)}
      and entry_date <= ${today}
  `.pipe(
    Effect.flatMap(decodeEarliestDates),
    Effect.map((rows) => rows[0]?.date ?? undefined),
  );

const listCalendarEntriesBetween = (
  sql: SqlClient.SqlClient,
  from: JournalDate,
  to: JournalDate,
) =>
  sql`
    select
      entry_date,
      journal_markdown,
      journal_word_count,
      revision,
      scripture_markdown,
      scripture_word_count,
      scripture_book,
      scripture_chapter,
      scripture_verse_start,
      scripture_verse_end,
      scripture_topic,
      agent_note_brief
    from entry
      left join agent_area using (entry_date)
    where entry_date between ${from} and ${to}
      and ${exportableStoredEntry(sql)}
    order by entry_date
  `.pipe(Effect.flatMap(decodeEntries));

/**
 * Every day in a range that was written or rated, oldest first, as its window
 * shows it. Writing and ratings are stored apart and either can be there
 * without the other, so the two are joined from both sides: a day that was
 * rated and never written still lights its window.
 */
const listDayLightsBetween = (
  sql: SqlClient.SqlClient,
  from: JournalDate,
  to: JournalDate,
) =>
  sql`
    select
      entry_date,
      coalesce(written.journal_word_count, 0) as journal_word_count,
      coalesce(written.scripture_word_count, 0) as scripture_word_count,
      rated.energy,
      rated.closed_at
    from (
      select entry_date, journal_word_count, scripture_word_count
      from entry
      where entry_date between ${from} and ${to}
        and (journal_word_count > 0 or scripture_word_count > 0)
    ) as written
    full join (
      select entry_date, energy, closed_at
      from day_rating
      where entry_date between ${from} and ${to}
        and energy is not null
    ) as rated using (entry_date)
    order by entry_date
  `.pipe(Effect.flatMap(decodeDayLights));

/** A month's front: the days' windows, and their writing for the line under them. */
export const makeCalendarReader =
  (sql: SqlClient.SqlClient) =>
  ({ from, to, today }: CalendarReadRequest) =>
    inRepeatableReadSnapshot(
      sql,
      Effect.gen(function* () {
        const earliest = yield* earliestCalendarDate(sql, today);
        const entries = yield* listCalendarEntriesBetween(sql, from, to);
        const lights = yield* listDayLightsBetween(sql, from, to);
        return { earliest, entries, lights } satisfies CalendarRead;
      }),
    ).pipe(Effect.mapError(journalReadError));

/**
 * A year's street: the days' windows alone. No prose is read, because a year
 * of entries is a lot of writing to fetch in order to draw its windows.
 */
export const makeCalendarYearReader =
  (sql: SqlClient.SqlClient) =>
  ({ from, to, today }: CalendarReadRequest) =>
    inRepeatableReadSnapshot(
      sql,
      Effect.gen(function* () {
        const earliest = yield* earliestCalendarDate(sql, today);
        const lights = yield* listDayLightsBetween(sql, from, to);
        return { earliest, lights } satisfies CalendarYearRead;
      }),
    ).pipe(Effect.mapError(journalReadError));
