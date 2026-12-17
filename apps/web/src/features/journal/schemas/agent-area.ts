/**
 * What agents add to a journal day: the /wrap columns, which /wrap writes
 * through the CLI, and the agent note with its day in brief, which only the
 * Postlude server writes.
 *
 * The two are separate shapes because they have separate readers. The CLI
 * reads and writes the /wrap columns only, and its database role can't read
 * the note at all.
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
 * The agent note columns as stored, with the entry revision beside them. A
 * note written before briefs existed has no brief.
 */
export const StoredAgentNoteFromRow = Schema.Struct({
  status: Schema.NullOr(StoredNoteStatusSchema),
  note: Schema.NullOr(Schema.String),
  brief: Schema.NullOr(Schema.String),
  model: Schema.NullOr(Schema.String),
  basedOnRevision: Schema.NullOr(RevisionSchema),
  error: Schema.NullOr(Schema.String),
  requestedAt: Schema.NullOr(Schema.Date),
  generatedAt: Schema.NullOr(Schema.Date),
  entryRevision: RevisionSchema,
}).pipe(
  Schema.encodeKeys({
    status: 'agent_note_status',
    note: 'agent_note',
    brief: 'agent_note_brief',
    model: 'agent_note_model',
    basedOnRevision: 'agent_note_revision',
    error: 'agent_note_error',
    requestedAt: 'agent_note_requested_at',
    generatedAt: 'agent_note_generated_at',
    entryRevision: 'entry_revision',
  }),
);

export type StoredAgentNote = Schema.Schema.Type<typeof StoredAgentNoteFromRow>;

/** How long writing one note may take before it is stopped and counts as failed. */
export const agentNoteTimeoutMinutes = 20;

/**
 * A request still pending this long after it was made was lost, most likely to
 * a restart while the note was being written: the timeout would have ended it
 * otherwise.
 */
const abandonedGraceMinutes = 5;
const abandonedAfterMinutes = agentNoteTimeoutMinutes + abandonedGraceMinutes;
const millisecondsPerMinute = 60_000;
const abandonedAfterMs = abandonedAfterMinutes * millisecondsPerMinute;

export const abandonedNoteMessage =
  'The note was interrupted before it was finished. Ask for a new one to try again.';

/**
 * What the page shows about the note.
 *
 * - `none`: no note was ever asked for.
 * - `pending`: a note is being written.
 * - `ready`: the note is current.
 * - `stale`: the note is there, but the entry changed after it was written.
 * - `failed`: the last attempt failed; `error` says why, for the page to show.
 *
 * A pending, stale, or failed note still carries the last note it had, if any,
 * with its brief and the model and revision both were written from. The brief
 * shares the note's status.
 */
export const AgentNoteViewSchema = Schema.Struct({
  checkAfterMs: Schema.optional(Schema.Number),
  status: Schema.Literals(['none', 'pending', 'ready', 'stale', 'failed']),
  note: Schema.NullOr(Schema.String),
  brief: Schema.NullOr(Schema.String),
  model: Schema.NullOr(Schema.String),
  basedOnRevision: Schema.NullOr(RevisionSchema),
  entryRevision: RevisionSchema,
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
      return stored.basedOnRevision !== null &&
        stored.entryRevision > stored.basedOnRevision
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
    note: stored.note,
    brief: stored.brief,
    model: stored.model,
    basedOnRevision: stored.basedOnRevision,
    entryRevision: stored.entryRevision,
    error:
      status === 'failed' && stored.status === 'pending'
        ? abandonedNoteMessage
        : stored.error,
    requestedAt: stored.requestedAt,
    generatedAt: stored.generatedAt,
  };
};
