/**
 * What the browser journeys start from: the journal's owner, sessions for
 * them, and made-up days, written to the suite's own database. Entries go
 * through `EntryRepository.save`, the path the writing page takes, so their
 * word counts and search columns are what the app would store; ratings and
 * what /wrap and the agent note added have no derived columns, so they are
 * inserted as they are.
 */

import { makeSignature } from 'better-auth/crypto';
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql';
import {
  readReportDocument,
  reportPlainText,
  reportTextVersion,
} from '../src/features/journal/day-report-reader.ts';
import type { JournalDate } from '../src/features/journal/journal-day.ts';
import type { DayMetrics } from '../src/features/journal/schemas/day-metrics.ts';
import {
  currentRatingVersion,
  type Energy,
  type Progress,
  type RepeatDay,
} from '../src/features/journal/schemas/day-rating.ts';
import type { ReportDocument } from '../src/features/journal/schemas/day-report-blocks.ts';
import { EntryRepository } from '../src/features/journal/services/entry-repository.ts';
import { authSecret } from './addresses.ts';

const ownerId = 'browser-journeys-owner';
/** The GitHub account the app lets in; public, and only good with the suite's secret. */
export const allowedAccountId = '157214705';

export type SeedDay = {
  readonly date: JournalDate;
  readonly entry?: {
    readonly journalMarkdown?: string;
    readonly scriptureMarkdown?: string;
    readonly scriptureReference?: string;
    /**
     * An ISO instant the entry was written at, which Insights and the streaks
     * read; the time of the seeding where not given.
     */
    readonly writtenAt?: string;
  };
  readonly rating?: {
    readonly energy: Energy | null;
    readonly progress: Progress | null;
    readonly repeatDay: RepeatDay | null;
    /** An ISO instant, or nothing for a day still open. */
    readonly closedAt?: string;
  };
  readonly report?: {
    readonly metrics: DayMetrics;
    readonly document: ReportDocument;
    /** An ISO instant. */
    readonly generatedAt: string;
  };
  readonly note?:
    | {
        readonly status: 'ready';
        readonly weekNote?: string | null;
        /** A note on the day, from before agents wrote one a week. */
        readonly dayNote?: string;
        readonly brief: string;
        readonly model: string;
        readonly basedOnRevision: number;
        readonly generatedAt: string;
      }
    | {
        readonly status: 'failed';
        readonly error: string;
        readonly requestedAt: string;
      };
};

export const seedOwner = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`
    insert into "user" (id, name, email)
    values (${ownerId}, 'Browser journeys', 'browser@example.test')
  `;
  yield* sql`
    insert into account (id, account_id, provider_id, user_id)
    values (${ownerId}, ${allowedAccountId}, 'github', ${ownerId})
  `;
});

/** A new session for the owner, as the value of the cookie that carries it. */
export const startSession = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const token = crypto.randomUUID();
  yield* sql`
    insert into session (id, token, user_id, expires_at)
    values (${token}, ${token}, ${ownerId}, now() + interval '1 day')
  `;
  const signature = yield* Effect.promise(() =>
    makeSignature(token, authSecret),
  );
  return { token, cookie: `${token}.${signature}` };
});

/** Ends a session the way an expiry would, so the next request finds none. */
export const endSession = (token: string) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`delete from session where id = ${token}`;
  });

const reportColumnsOf = (report: SeedDay['report']) =>
  report === undefined
    ? {
        metrics: null,
        metricsVersion: null,
        document: null,
        text: null,
        textVersion: null,
        model: null,
        generatedAt: null,
      }
    : {
        metrics: JSON.stringify(report.metrics),
        metricsVersion: report.metrics.metricsVersion,
        document: JSON.stringify(report.document),
        text: reportPlainText(readReportDocument(report.document)),
        textVersion: reportTextVersion,
        model: 'Browser journeys model',
        generatedAt: report.generatedAt,
      };

const noteColumnsOf = (note: SeedDay['note']) => {
  const ready = note?.status === 'ready' ? note : undefined;
  const failed = note?.status === 'failed' ? note : undefined;
  return {
    noteStatus: note?.status ?? null,
    weekNote: ready?.weekNote ?? null,
    dayNote: ready?.dayNote ?? null,
    brief: ready?.brief ?? null,
    noteModel: ready?.model ?? null,
    noteRevision: ready?.basedOnRevision ?? null,
    noteError: failed?.error ?? null,
    noteRequestedAt: failed?.requestedAt ?? ready?.generatedAt ?? null,
    noteGeneratedAt: ready?.generatedAt ?? null,
  };
};

const seedEntry = (date: JournalDate, entry: NonNullable<SeedDay['entry']>) =>
  Effect.gen(function* () {
    const entries = yield* EntryRepository;
    yield* entries.save({
      date,
      journalMarkdown: entry.journalMarkdown ?? '',
      scriptureMarkdown: entry.scriptureMarkdown ?? '',
      scriptureReference: entry.scriptureReference ?? '',
      baseRevision: 0,
    });
    if (entry.writtenAt !== undefined) {
      const sql = yield* SqlClient.SqlClient;
      // A section the save left unused stays unused.
      yield* sql`
        update entry set
          created_at = ${entry.writtenAt},
          journal_first_used_at = case
            when journal_first_used_at is null then null else ${entry.writtenAt}::timestamptz
          end,
          scripture_first_used_at = case
            when scripture_first_used_at is null then null else ${entry.writtenAt}::timestamptz
          end,
          updated_at = ${entry.writtenAt}
        where entry_date = ${date}
      `;
    }
  });

const seedRating = (
  date: JournalDate,
  rating: NonNullable<SeedDay['rating']>,
) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`
      insert into day_rating (
        entry_date, energy, progress, repeat_day, rating_version, closed_at, updated_at
      ) values (
        ${date}, ${rating.energy}, ${rating.progress}, ${rating.repeatDay},
        ${currentRatingVersion}, ${rating.closedAt ?? null}, now()
      )
    `;
  });

export const seedAgentArea = (day: SeedDay) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const area = { ...reportColumnsOf(day.report), ...noteColumnsOf(day.note) };
    yield* sql`
      insert into agent_area (
        entry_date, day_metrics, metrics_version, report_document, report_text,
        report_text_version, report_model, report_generated_at,
        agent_note_status, agent_note, agent_week_note, agent_note_brief, agent_note_model,
        agent_note_revision, agent_note_error, agent_note_requested_at,
        agent_note_generated_at
      ) values (
        ${day.date}, ${area.metrics}::jsonb, ${area.metricsVersion},
        ${area.document}::jsonb, ${area.text}, ${area.textVersion}, ${area.model},
        ${area.generatedAt}, ${area.noteStatus}, ${area.dayNote}, ${area.weekNote}, ${area.brief},
        ${area.noteModel}, ${area.noteRevision}, ${area.noteError},
        ${area.noteRequestedAt}, ${area.noteGeneratedAt}
      )
    `;
  });

/**
 * Whether anything is stored for the day. The day's lock is held until the
 * seeding transaction ends, so two workers seeding it at once wait in turn.
 */
const isSeeded = (date: JournalDate) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`select pg_advisory_xact_lock(hashtext(${`browser-seed ${date}`}))`;
    const rows = yield* sql<{ readonly seeded: boolean }>`
      select exists (select from entry where entry_date = ${date})
        or exists (select from day_rating where entry_date = ${date})
        or exists (select from agent_area where entry_date = ${date}) as seeded
    `;
    return rows[0]?.seeded === true;
  });

/**
 * Writes a day unless something is already stored for it, so a retried or
 * repeated journey can seed its days again. A day an earlier run changed
 * stays as that run left it.
 */
const seedDay = (day: SeedDay) =>
  Effect.gen(function* () {
    if (yield* isSeeded(day.date)) {
      return;
    }
    if (day.entry !== undefined) {
      yield* seedEntry(day.date, day.entry);
    }
    if (day.rating !== undefined) {
      yield* seedRating(day.date, day.rating);
    }
    if (day.report !== undefined || day.note !== undefined) {
      yield* seedAgentArea(day);
    }
  });

/** Writes the days, each in a transaction of its own. */
export const seedDays = (days: ReadonlyArray<SeedDay>) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* Effect.forEach(
      days,
      (day) => seedDay(day).pipe(sql.withTransaction),
      {
        discard: true,
      },
    );
  });
