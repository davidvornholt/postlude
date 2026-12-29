/**
 * The agent area of a journal day, and the date-range overview built on it.
 *
 * The /wrap columns are read and written through `agent-area-wrap.ts` for both
 * the CLI and the page. Every query the CLI reaches stays inside what the
 * `postlude_agent` role was granted: the /wrap columns of `agent_area`, and
 * reads of `entry` and `day_rating`. The agent note's columns are read and
 * written only by the server's own role, through the methods below whose names
 * say "note".
 */

import { Context, Effect, Layer, Schema } from 'effect';
import { SqlClient } from 'effect/sql';
import {
  JournalValidationError,
  journalReadError,
  journalWriteError,
} from '../errors/journal-errors.ts';
import { StoredAgentNoteFromRow } from '../schemas/agent-area.ts';
import { DayOverviewFromRow, dayRangeLimit } from '../schemas/day-overview.ts';
import { EarliestDateFromRow, JournalDateSchema } from '../schemas/entry.ts';
import {
  listOutdatedWith,
  putWrapWith,
  readWrapWith,
  remeasureWith,
} from './agent-area-wrap.ts';

const decodeNoteRows = Schema.decodeUnknownEffect(
  Schema.Array(StoredAgentNoteFromRow),
);
const decodeEarliestDates = Schema.decodeUnknownEffect(
  Schema.Array(EarliestDateFromRow),
);
const decodeOverviewRows = Schema.decodeUnknownEffect(
  Schema.Array(DayOverviewFromRow),
);
const RequestRow = Schema.Struct({ request: Schema.String });
const decodeRequestRows = Schema.decodeUnknownEffect(Schema.Array(RequestRow));
const BriefRow = Schema.Struct({
  date: JournalDateSchema,
  brief: Schema.String,
  /**
   * Whether the brief was written from the day as it stands. A day closed
   * again keeps its last brief until a new one is ready, and its ratings may
   * have changed even where its writing didn't.
   */
  current: Schema.Boolean,
}).pipe(Schema.encodeKeys({ date: 'entry_date', brief: 'agent_note_brief' }));
const decodeBriefRows = Schema.decodeUnknownEffect(Schema.Array(BriefRow));

export const dayRangeMessage = `Give a range whose start is not after its end and that spans at most ${dayRangeLimit} days.`;

/** The first day up to `today` with a rating or a /wrap report. */
const readEarliestRatedOrMeasured =
  (sql: SqlClient.SqlClient) => (today: string) =>
    sql`
      select min(entry_date) as entry_date
      from (
        select entry_date
        from day_rating
        where energy is not null
          or progress is not null
          or repeat_day is not null
        union all
        select entry_date from agent_area where day_metrics is not null
      ) as stored
      where entry_date <= ${today}
    `.pipe(
      Effect.flatMap(decodeEarliestDates),
      Effect.map((rows) => rows[0]?.date ?? undefined),
      Effect.mapError(journalReadError),
    );

/**
 * Identifies one request for a note: the time it was made, as the database
 * prints it, to the microsecond. Each request for a day is later than the one
 * before, so no two share a token.
 */
export type NoteRequest = string;

/** What a finished note generation stores. */
export type GeneratedNote = {
  /** The note on the week, which only its Sunday has. */
  readonly weekNote: string | null;
  readonly brief: string;
  readonly model: string;
  /** The entry revision the texts were written from. */
  readonly basedOnRevision: number;
};

export class AgentAreaRepository extends Context.Service<AgentAreaRepository>()(
  'journal/AgentAreaRepository',
  {
    make: Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;

      /** Every day from `from` through `to`, including days with nothing stored. */
      const listDays = (from: string, to: string) =>
        Effect.gen(function* () {
          if (from > to) {
            return yield* new JournalValidationError({
              message: dayRangeMessage,
            });
          }
          return yield* sql`
            select
              days.day::date as entry_date,
              entry.journal_word_count,
              entry.scripture_word_count,
              day_rating.energy,
              day_rating.progress,
              day_rating.repeat_day,
              day_rating.rating_version,
              day_rating.closed_at,
              agent_area.day_metrics,
              agent_area.metrics_version
            from generate_series(${from}::date, ${to}::date, interval '1 day') as days(day)
            left join entry on entry.entry_date = days.day::date
            left join day_rating on day_rating.entry_date = days.day::date
            left join agent_area on agent_area.entry_date = days.day::date
            where ${to}::date - ${from}::date < ${dayRangeLimit}
            order by days.day
          `.pipe(
            Effect.flatMap(decodeOverviewRows),
            Effect.mapError(journalReadError),
            Effect.flatMap((days) =>
              days.length === 0
                ? Effect.fail(
                    new JournalValidationError({ message: dayRangeMessage }),
                  )
                : Effect.succeed(days),
            ),
          );
        });

      /** The days from `from` through `to` that have a day in brief, with it. */
      const listBriefs = (from: string, to: string) =>
        sql`
          select
            agent_area.entry_date,
            agent_area.agent_note_brief,
            agent_area.agent_note_status = 'ready'
              and agent_area.agent_note_revision = coalesce(entry.revision, 0) as current
          from agent_area
          left join entry on entry.entry_date = agent_area.entry_date
          where agent_area.entry_date between ${from} and ${to}
            and agent_area.agent_note_brief is not null
          order by agent_area.entry_date
        `.pipe(
          Effect.flatMap(decodeBriefRows),
          Effect.mapError(journalReadError),
        );

      /**
       * The stored note, with what tells whether it is stale: the entry's
       * current revision, and whether another day of the week was written on
       * or closed after the week's note was asked for, whatever became of its
       * brief.
       */
      const readNote = (date: string) =>
        sql`
          select
            agent_area.agent_note_status,
            agent_area.agent_week_note,
            agent_area.agent_note,
            agent_area.agent_note_brief,
            agent_area.agent_note_model,
            agent_area.agent_note_revision,
            agent_area.agent_note_error,
            agent_area.agent_note_requested_at,
            agent_area.agent_note_generated_at,
            coalesce((select revision from entry where entry_date = ${date}), 0) as entry_revision,
            agent_area.agent_week_note is not null and exists (
              select from day_rating as other
              where other.entry_date between day.entry_date - 6 and day.entry_date - 1
                and other.closed_at > agent_area.agent_note_requested_at
              union all
              select from entry as other
              where other.entry_date between day.entry_date - 6 and day.entry_date - 1
                and other.updated_at > agent_area.agent_note_requested_at
            ) as week_moved_on
          from (select ${date}::date as entry_date) as day
          left join agent_area on agent_area.entry_date = day.entry_date
        `.pipe(
          Effect.flatMap(decodeNoteRows),
          Effect.flatMap((rows) =>
            rows[0] === undefined
              ? Effect.fail('The note query returned no row.')
              : Effect.succeed(rows[0]),
          ),
          Effect.mapError(journalReadError),
        );

      /**
       * Marks a note as being written and returns the request's token. The
       * previous note stays until a new one replaces it. The token travels as
       * text because a JavaScript `Date` would drop its microseconds.
       */
      const markNotePending = (
        date: string,
      ): Effect.Effect<NoteRequest, ReturnType<typeof journalWriteError>> =>
        sql`
          insert into agent_area (entry_date, agent_note_status, agent_note_requested_at)
          values (${date}, 'pending', clock_timestamp())
          on conflict (entry_date) do update set
            agent_note_status = 'pending',
            agent_note_requested_at = greatest(
              excluded.agent_note_requested_at,
              agent_area.agent_note_requested_at + interval '1 microsecond'
            ),
            agent_note_error = null
          returning agent_note_requested_at::text as request
        `.pipe(
          Effect.flatMap(decodeRequestRows),
          Effect.flatMap((rows) =>
            rows[0] === undefined
              ? Effect.fail('The note request returned no row.')
              : Effect.succeed(rows[0].request),
          ),
          Effect.mapError(journalWriteError),
        );

      /**
       * Stores a finished note, if it is still the latest request for its day.
       * A newer request supersedes an older one, so a slow generation never
       * overwrites the result of a later one. Returns whether it was stored.
       */
      const recordNote = (
        date: string,
        request: NoteRequest,
        generated: GeneratedNote,
      ) =>
        sql`
          update agent_area set
            agent_note_status = 'ready',
            agent_week_note = ${generated.weekNote},
            agent_note_brief = ${generated.brief},
            agent_note_model = ${generated.model},
            agent_note_revision = ${generated.basedOnRevision},
            agent_note_error = null,
            agent_note_generated_at = now()
          where entry_date = ${date}
            and agent_note_status = 'pending'
            and agent_note_requested_at = ${request}::timestamptz
          returning entry_date
        `.pipe(
          Effect.map((rows) => rows.length === 1),
          Effect.mapError(journalWriteError),
        );

      /** Records why the latest request failed, keeping any previous note. */
      const recordNoteFailure = (
        date: string,
        request: NoteRequest,
        message: string,
      ) =>
        sql`
          update agent_area set
            agent_note_status = 'failed',
            agent_note_error = ${message}
          where entry_date = ${date}
            and agent_note_status = 'pending'
            and agent_note_requested_at = ${request}::timestamptz
          returning entry_date
        `.pipe(
          Effect.map((rows) => rows.length === 1),
          Effect.mapError(journalWriteError),
        );

      return {
        readWrap: readWrapWith(sql),
        putWrap: putWrapWith(sql),
        listOutdated: listOutdatedWith(sql),
        remeasure: remeasureWith(sql),
        earliestRatedOrMeasured: readEarliestRatedOrMeasured(sql),
        listDays,
        listBriefs,
        readNote,
        markNotePending,
        recordNote,
        recordNoteFailure,
      } as const;
    }),
  },
) {
  static readonly layer = Layer.effect(
    AgentAreaRepository,
    AgentAreaRepository.make,
  );
}
