/**
 * When an agent is asked to write, and what becomes of the answer.
 *
 * Closing a day asks for its day in brief, and closing a Sunday for the note on
 * the week with it. Asking for a new one on a closed day does the same. The two
 * are asked for, written and stored together, so "the note" in this module
 * stands for both. Either request marks the day's note pending and returns at
 * once; the note is written after the response has gone, by
 * `AgentNoteGenerator`, and stored only if no newer request for the day came in
 * meanwhile. A failure is stored too, with its message, so the page never waits
 * on a note that isn't coming. The previous note stays on the row through all
 * of this, until a new one replaces it.
 *
 * Reopening a day doesn't touch its note. Editing the entry afterwards makes
 * the note stale rather than removing it, and closing the day again asks for a
 * new one. A week's note also goes stale when another day of its week is
 * written on or closed after it was asked for.
 */

import { Cause, Clock, Context, Effect, Layer } from 'effect';
import { SqlClient } from 'effect/sql';

import { dayReportForNote } from '../day-report-for-note.ts';
import {
  AgentNoteGenerationError,
  JournalValidationError,
  journalWriteError,
} from '../errors/journal-errors.ts';
import { closedDayNeededMessage } from '../evening-messages.ts';
import { shiftJournalDate } from '../journal-day.ts';
import { agentNoteViewOf } from '../schemas/agent-area.ts';
import { emptyJournalEntry } from '../schemas/entry.ts';
import { daysPerWeek, endsWeek } from '../week.ts';
import {
  AgentAreaRepository,
  type NoteRequest,
} from './agent-area-repository.ts';
import {
  AgentNoteGenerator,
  type AgentNoteInput,
  agentNoteTimeout,
  type WeekInput,
  weekNoteEarlierDays,
} from './agent-note-generator.ts';
import { DayRatingRepository } from './day-rating-repository.ts';
import { EntryRepository } from './entry-repository.ts';
import { inRepeatableReadSnapshot } from './read-snapshot.ts';

export const timedOutMessage =
  'The agent took too long, so it was stopped. Ask again to retry.';
export const unexpectedFailureMessage =
  'The agent could not finish writing. Ask again to retry.';

/**
 * What the page says about a note that failed. Only the generator's own
 * message is shown as it is; any other failure may carry a statement or a
 * connection string, so it gets the generic message.
 */
const failureMessageOf = (error: unknown) => {
  if (error instanceof AgentNoteGenerationError) {
    return error.message;
  }
  return Cause.isTimeoutError(error)
    ? timedOutMessage
    : unexpectedFailureMessage;
};

/** How a note's writing is started once its request is stored. */
type Launch = (write: Effect.Effect<void>) => Effect.Effect<void>;

/** In production: after the response, on a fiber nothing waits for. */
const inBackground: Launch = (write) =>
  Effect.forkDetach(write).pipe(Effect.asVoid);

/**
 * In tests: before the request returns, inside the test's transaction, so the
 * result can be read back and is rolled back with everything else.
 */
const awaited: Launch = (write) => write;

/**
 * Closes the day and stores the request for its note in one transaction. A day
 * that closed without its request would count as closed already when the writer
 * tries again, and never get its note.
 */
const closeWithRequest = (
  sql: SqlClient.SqlClient,
  ratings: DayRatingRepository['Service'],
  areas: AgentAreaRepository['Service'],
) =>
  Effect.fnUntraced(
    function* (date: string) {
      const { rating, closedNow } = yield* ratings.close(date);
      const request = closedNow
        ? yield* areas.markNotePending(date)
        : undefined;
      return { rating, request };
    },
    sql.withTransaction,
    Effect.catchTag('SqlError', (error) =>
      Effect.fail(journalWriteError(error)),
    ),
  );

/** The week that ends with `date`, and the weeks before it. */
const weekEndingWith =
  (
    areas: AgentAreaRepository['Service'],
    entries: EntryRepository['Service'],
  ) =>
  (date: string) => {
    const monday = shiftJournalDate(date, 1 - daysPerWeek);
    const from = shiftJournalDate(monday, -weekNoteEarlierDays);
    const to = shiftJournalDate(date, -1);
    return Effect.gen(function* () {
      const briefs = yield* areas.listBriefs(from, to);
      // A brief of this week goes in beside its day's writing, so one that the
      // day has moved past would contradict it.
      const briefOf = new Map(
        briefs
          .filter((row) => row.current || row.date < monday)
          .map((row) => [row.date, row.brief]),
      );
      const earlier = (yield* areas.listDays(from, to)).map((day) => ({
        ...day,
        brief: briefOf.get(day.date) ?? null,
      }));
      const days = yield* Effect.forEach(
        earlier.filter((day) => day.date >= monday),
        (day) =>
          entries.read(day.date).pipe(
            Effect.map((entry) => ({
              ...day,
              journalMarkdown: entry?.journalMarkdown ?? '',
            })),
          ),
      );
      return {
        days,
        daysBefore: earlier.filter((day) => day.date < monday),
      } satisfies WeekInput;
    });
  };

/** Everything the texts of `date` may be written from. */
const inputWith =
  (
    sql: SqlClient.SqlClient,
    ratings: DayRatingRepository['Service'],
    areas: AgentAreaRepository['Service'],
    entries: EntryRepository['Service'],
  ) =>
  (date: string) =>
    inRepeatableReadSnapshot(
      sql,
      Effect.all({
        entry: entries
          .read(date)
          .pipe(Effect.map((entry) => entry ?? emptyJournalEntry(date))),
        rating: ratings.read(date),
        wrap: areas.readWrap(date),
        week: endsWeek(date)
          ? weekEndingWith(areas, entries)(date)
          : Effect.succeed(null),
      }),
    ).pipe(
      Effect.map(
        (parts): AgentNoteInput => ({
          date,
          ...parts,
          dayReport: dayReportForNote(parts.wrap.reportDocument),
        }),
      ),
    );

const makeAgentNotes = (launch: Launch) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const areas = yield* AgentAreaRepository;
    const ratings = yield* DayRatingRepository;
    const entries = yield* EntryRepository;
    const generator = yield* AgentNoteGenerator;
    const close = closeWithRequest(sql, ratings, areas);
    const inputFor = inputWith(sql, ratings, areas, entries);

    const recordFailure = (
      date: string,
      request: NoteRequest,
      message: string,
    ) => areas.recordNoteFailure(date, request, message).pipe(Effect.asVoid);

    /**
     * Writes and stores one requested note. It can't fail: whatever goes wrong
     * is stored as the request's failure, and what can't even be stored is
     * logged.
     */
    const write = (date: string, request: NoteRequest): Effect.Effect<void> =>
      Effect.gen(function* () {
        const input = yield* inputFor(date);
        const draft = yield* generator
          .generate(input)
          .pipe(Effect.timeout(agentNoteTimeout));
        yield* areas.recordNote(date, request, {
          weekNote: draft.weekNote,
          brief: draft.brief,
          model: draft.model,
          basedOnRevision: input.entry.revision,
        });
      }).pipe(
        Effect.catch((error) =>
          Effect.logWarning('An agent note was not written.', error).pipe(
            Effect.andThen(
              recordFailure(date, request, failureMessageOf(error)),
            ),
          ),
        ),
        Effect.catchDefect((defect) =>
          Effect.logError('Writing an agent note died.', defect).pipe(
            Effect.andThen(
              recordFailure(date, request, unexpectedFailureMessage),
            ),
          ),
        ),
        Effect.catchCause((cause) =>
          Effect.logError('An agent note failure was not stored.', cause),
        ),
      );

    /** The note as the page shows it. */
    const read = (date: string) =>
      Effect.all([areas.readNote(date), Clock.currentTimeMillis]).pipe(
        Effect.map(([stored, now]) => agentNoteViewOf(stored, new Date(now))),
      );

    /**
     * Closes the day and asks for its note, both or neither. A day that was
     * closed already keeps the note it has; asking again is `regenerate`.
     */
    const closeDay = (date: string) =>
      Effect.gen(function* () {
        const { rating, request } = yield* close(date);
        // The note is written from what is committed, so only after that.
        if (request !== undefined) {
          yield* launch(write(date, request));
        }
        return { rating, agentNote: yield* read(date) };
      });

    /** Asks for a new note for a closed day, superseding any in progress. */
    const regenerate = (date: string) =>
      Effect.gen(function* () {
        const rating = yield* ratings.read(date);
        if (rating.closedAt === null) {
          return yield* new JournalValidationError({
            message: closedDayNeededMessage,
          });
        }
        const request = yield* areas.markNotePending(date);
        yield* launch(write(date, request));
        return yield* read(date);
      });

    return { read, closeDay, regenerate } as const;
  });

export class AgentNotes extends Context.Service<
  AgentNotes,
  Effect.Success<ReturnType<typeof makeAgentNotes>>
>()('journal/AgentNotes') {
  static readonly layer = Layer.effect(
    AgentNotes,
    makeAgentNotes(inBackground),
  );

  /** Writes each note before the request returns. For tests only. */
  static readonly layerAwaited = Layer.effect(
    AgentNotes,
    makeAgentNotes(awaited),
  );
}
