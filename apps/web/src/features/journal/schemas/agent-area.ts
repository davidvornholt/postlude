/**
 * What agents add to a journal day: the /wrap columns, which /wrap writes
 * through the CLI, and the agent's texts, which only the Postlude server
 * writes: the day in brief and, on a Sunday, the note on the week.
 *
 * The two are separate shapes because they have separate readers. The CLI
 * reads and writes the /wrap columns only, and its database role can't read
 * those texts at all.
 */

import { Schema } from 'effect';
import {
  type DayMetrics,
  DayMetricsSchema,
  MetricsVersionSchema,
} from './day-metrics.ts';
import { ReportDocumentSchema } from './day-report-blocks.ts';
import { JournalDateSchema, RevisionSchema } from './entry.ts';

/** The most a stored report may take as JSON: a long day, with room to spare. */
export const reportDocumentByteLimit = 1_048_576;

export const reportDocumentBytes = (document: unknown): number =>
  new TextEncoder().encode(JSON.stringify(document)).byteLength;

const ReportDocument = ReportDocumentSchema.check(
  Schema.makeFilter(
    (document) => reportDocumentBytes(document) <= reportDocumentByteLimit,
    {
      identifier: 'ReportDocumentSize',
      expected: `a document of at most ${reportDocumentByteLimit} bytes as JSON`,
    },
  ),
);

const modelNameLengthLimit = 200;

const ModelName = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(modelNameLengthLimit),
);

/** At most this many corrected threads, and as many corrected windows, per day. */
const correctionsPerKind = 500;
const threadIdLengthLimit = 200;
const windowTitleLengthLimit = 1000;
const areaIdLengthLimit = 200;

const AreaId = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(areaIdLengthLimit),
);

const correctionsBy = (keys: string, keyLengthLimit: number) =>
  Schema.Record(Schema.String, AreaId).check(
    Schema.isMaxProperties(correctionsPerKind),
    Schema.makeFilter(
      (corrections: Readonly<Record<string, string>>) =>
        Object.keys(corrections).every((key) => key.length <= keyLengthLimit),
      {
        identifier: 'CorrectionKeyLength',
        expected: `${keys} of at most ${keyLengthLimit} characters`,
      },
    ),
  );

/**
 * The areas the wrapping agent moved threads and windows to: an area id by
 * thread id, and one by exact window title (`area_corrections` in the schema).
 */
const AreaCorrectionsInput = Schema.Struct({
  threads: correctionsBy('thread ids', threadIdLengthLimit),
  windows: correctionsBy('window titles', windowTitleLengthLimit),
});

/** The area corrections as stored, read like the other columns without the input's bounds. */
const AreaCorrectionsSchema = Schema.Struct({
  threads: Schema.Record(Schema.String, Schema.String),
  windows: Schema.Record(Schema.String, Schema.String),
});

const measuredFields = {
  dayMetrics: DayMetricsSchema,
  metricsVersion: MetricsVersionSchema,
};

/**
 * The version is given twice, once inside the metrics, and the two must agree,
 * so the version stored beside the metrics is always their own.
 */
const matchingMetricsVersion = Schema.makeFilter(
  (input: {
    readonly dayMetrics: DayMetrics;
    readonly metricsVersion: number;
  }) => input.dayMetrics.metricsVersion === input.metricsVersion,
  {
    identifier: 'MatchingMetricsVersion',
    expected: 'a metricsVersion equal to dayMetrics.metricsVersion',
  },
);

/** What `postlude agent-area put` reads on stdin. */
export const WrapPutSchema = Schema.Struct({
  ...measuredFields,
  reportDocument: ReportDocument,
  reportModel: ModelName,
  areaCorrections: AreaCorrectionsInput,
}).check(matchingMetricsVersion);

export type WrapPut = Schema.Schema.Type<typeof WrapPutSchema>;

/**
 * What `postlude agent-area remeasure` reads on stdin: the day measured again
 * under newer definitions, which replace only its metrics.
 */
export const WrapRemeasureSchema = Schema.Struct(measuredFields).check(
  matchingMetricsVersion,
);

export type WrapRemeasure = Schema.Schema.Type<typeof WrapRemeasureSchema>;

/**
 * The /wrap columns of one day. Every field is null until /wrap writes the day,
 * and the area corrections stay null for days stored before they were kept.
 *
 * The report is a document, held as stored: the page reads it block by block
 * (`day-report-reader.ts`), so a document from a newer /wrap still shows.
 */
export const WrapAreaSchema = Schema.Struct({
  date: JournalDateSchema,
  dayMetrics: Schema.NullOr(DayMetricsSchema),
  metricsVersion: Schema.NullOr(MetricsVersionSchema),
  reportDocument: Schema.NullOr(Schema.Json),
  reportModel: Schema.NullOr(Schema.String),
  reportGeneratedAt: Schema.NullOr(Schema.Date),
  areaCorrections: Schema.NullOr(AreaCorrectionsSchema),
});

export type WrapArea = Schema.Schema.Type<typeof WrapAreaSchema>;

export const WrapAreaFromRow = WrapAreaSchema.pipe(
  Schema.encodeKeys({
    date: 'entry_date',
    dayMetrics: 'day_metrics',
    metricsVersion: 'metrics_version',
    reportDocument: 'report_document',
    reportModel: 'report_model',
    reportGeneratedAt: 'report_generated_at',
    areaCorrections: 'area_corrections',
  }),
);

export const emptyWrapArea = (date: string): WrapArea => ({
  date,
  dayMetrics: null,
  metricsVersion: null,
  reportDocument: null,
  reportModel: null,
  reportGeneratedAt: null,
  areaCorrections: null,
});

export const StoredNoteStatusSchema = Schema.Literals([
  'pending',
  'ready',
  'failed',
]);

/**
 * The agent note columns as stored, with the entry revision beside them.
 *
 * `dayNote` is the note on the day that agents wrote before the week's note
 * took its place. The oldest of those days have no brief.
 */
export const StoredAgentNoteFromRow = Schema.Struct({
  status: Schema.NullOr(StoredNoteStatusSchema),
  weekNote: Schema.NullOr(Schema.String),
  dayNote: Schema.NullOr(Schema.String),
  brief: Schema.NullOr(Schema.String),
  model: Schema.NullOr(Schema.String),
  basedOnRevision: Schema.NullOr(RevisionSchema),
  error: Schema.NullOr(Schema.String),
  requestedAt: Schema.NullOr(Schema.Date),
  generatedAt: Schema.NullOr(Schema.Date),
  entryRevision: RevisionSchema,
  /** Whether another day of the week got its brief after the week's note was asked for. */
  weekMovedOn: Schema.Boolean,
}).pipe(
  Schema.encodeKeys({
    status: 'agent_note_status',
    weekNote: 'agent_week_note',
    dayNote: 'agent_note',
    brief: 'agent_note_brief',
    model: 'agent_note_model',
    basedOnRevision: 'agent_note_revision',
    error: 'agent_note_error',
    requestedAt: 'agent_note_requested_at',
    generatedAt: 'agent_note_generated_at',
    entryRevision: 'entry_revision',
    weekMovedOn: 'week_moved_on',
  }),
);

export type StoredAgentNote = Schema.Schema.Type<typeof StoredAgentNoteFromRow>;

/** How long writing a day's texts may take before it is stopped and counts as failed. */
export const agentNoteTimeoutMinutes = 20;

/**
 * A request still pending this long after it was made was lost, most likely to
 * a restart while the agent was writing: the timeout would have ended it
 * otherwise.
 */
const abandonedGraceMinutes = 5;
const abandonedAfterMinutes = agentNoteTimeoutMinutes + abandonedGraceMinutes;
const millisecondsPerMinute = 60_000;
const abandonedAfterMs = abandonedAfterMinutes * millisecondsPerMinute;

export const abandonedNoteMessage =
  'The agent was interrupted before it finished. Ask again to retry.';

/**
 * What the page shows about a day's agent texts. The brief and, on a Sunday,
 * the week's note are written together, so they share one status.
 *
 * - `none`: nothing was ever asked for.
 * - `pending`: an agent is writing.
 * - `ready`: the texts are current.
 * - `stale`: the texts are there, but the entry changed after they were
 *   written, or `weekMovedOn` says another day of the week did.
 * - `failed`: the last attempt failed; `error` says why, for the page to show.
 *
 * A pending, stale, or failed view still carries the last texts the day had,
 * if any, with the model and revision they were written from.
 */
export const AgentNoteViewSchema = Schema.Struct({
  checkAfterMs: Schema.optional(Schema.Number),
  status: Schema.Literals(['none', 'pending', 'ready', 'stale', 'failed']),
  weekNote: Schema.NullOr(Schema.String),
  dayNote: Schema.NullOr(Schema.String),
  brief: Schema.NullOr(Schema.String),
  model: Schema.NullOr(Schema.String),
  basedOnRevision: Schema.NullOr(RevisionSchema),
  entryRevision: RevisionSchema,
  weekMovedOn: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  requestedAt: Schema.NullOr(Schema.Date),
  generatedAt: Schema.NullOr(Schema.Date),
});

export type AgentNoteView = Schema.Schema.Type<typeof AgentNoteViewSchema>;

const viewStatusOf = (
  stored: StoredAgentNote,
  now: Date,
): AgentNoteView['status'] => {
  switch (stored.status) {
    case null:
      return 'none';
    case 'pending':
      return stored.requestedAt !== null &&
        now.getTime() - stored.requestedAt.getTime() > abandonedAfterMs
        ? 'failed'
        : 'pending';
    case 'ready':
      return stored.weekMovedOn ||
        (stored.basedOnRevision !== null &&
          stored.entryRevision > stored.basedOnRevision)
        ? 'stale'
        : 'ready';
    default:
      return 'failed';
  }
};

export const agentNoteViewOf = (
  stored: StoredAgentNote,
  now: Date,
): AgentNoteView => {
  const status = viewStatusOf(stored, now);
  return {
    status,
    // Use the server clock. A lost job cannot send a completion event.
    ...(status === 'pending' && stored.requestedAt !== null
      ? {
          checkAfterMs:
            stored.requestedAt.getTime() + abandonedAfterMs - now.getTime() + 1,
        }
      : {}),
    weekNote: stored.weekNote,
    dayNote: stored.dayNote,
    brief: stored.brief,
    model: stored.model,
    basedOnRevision: stored.basedOnRevision,
    entryRevision: stored.entryRevision,
    weekMovedOn: stored.weekMovedOn,
    error:
      status === 'failed' && stored.status === 'pending'
        ? abandonedNoteMessage
        : stored.error,
    requestedAt: stored.requestedAt,
    generatedAt: stored.generatedAt,
  };
};
