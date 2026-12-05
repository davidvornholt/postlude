import { Effect, Schema } from 'effect';
import type { SqlClient } from 'effect/sql';

import { journalReadError } from '../errors/journal-errors.ts';
import type { JournalDate } from '../journal-day.ts';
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

export type CalendarRead = {
  readonly earliest: JournalDate | undefined;
  readonly entries: ReadonlyArray<EntryPreview>;
};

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

export const makeCalendarReader =
  (sql: SqlClient.SqlClient) =>
  ({ from, to, today }: CalendarReadRequest) =>
    inRepeatableReadSnapshot(
      sql,
      Effect.gen(function* () {
        const earliest = yield* earliestCalendarDate(sql, today);
        const entries = yield* listCalendarEntriesBetween(sql, from, to);
        return { earliest, entries } satisfies CalendarRead;
      }),
    ).pipe(Effect.mapError(journalReadError));
