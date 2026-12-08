/**
 * The queries on the /wrap columns of the agent area, which
 * `AgentAreaRepository` offers to the CLI and the page. Each stays inside what
 * the `postlude_agent` role was granted on `agent_area`.
 */

import { Effect, Schema } from 'effect';
import type { SqlClient } from 'effect/sql';
import {
  readReportDocument,
  reportPlainText,
  reportTextVersion,
} from '../day-report-reader.ts';
import {
  JournalValidationError,
  journalReadError,
  journalWriteError,
} from '../errors/journal-errors.ts';
import {
  emptyWrapArea,
  WrapAreaFromRow,
  type WrapPut,
  type WrapRemeasure,
} from '../schemas/agent-area.ts';
import { MetricsVersionSchema } from '../schemas/day-metrics.ts';
import { JournalDateSchema } from '../schemas/entry.ts';

const decodeWrapRows = Schema.decodeUnknownEffect(
  Schema.Array(WrapAreaFromRow),
);
const MeasuredDayRow = Schema.Struct({
  date: JournalDateSchema,
  metricsVersion: MetricsVersionSchema,
}).pipe(
  Schema.encodeKeys({ date: 'entry_date', metricsVersion: 'metrics_version' }),
);
const decodeMeasuredDays = Schema.decodeUnknownEffect(
  Schema.Array(MeasuredDayRow),
);

export const metricsDayMismatchMessage =
  'dayMetrics.day must be the date the command was given.';
export const noMetricsMessage = (date: string) =>
  `No metrics are stored for ${date}, so there are none to replace. Store the day with agent-area put.`;
export const notOutdatedMessage = (
  date: string,
  stored: number,
  given: number,
) =>
  `The metrics stored for ${date} were measured under version ${stored}, which is not lower than ${given}, so they stay as they are.`;

const wrapColumns = (sql: SqlClient.SqlClient) =>
  sql.literal(
    'entry_date, day_metrics, metrics_version, report_document, report_model, report_generated_at, area_corrections',
  );

const sameDay = (date: string, input: WrapPut | WrapRemeasure) =>
  input.dayMetrics.day === date
    ? Effect.void
    : Effect.fail(
        new JournalValidationError({ message: metricsDayMismatchMessage }),
      );

export const readWrapWith = (sql: SqlClient.SqlClient) => (date: string) =>
  sql`
    select ${wrapColumns(sql)}
    from agent_area
    where entry_date = ${date}
  `.pipe(
    Effect.flatMap(decodeWrapRows),
    Effect.map((rows) => rows[0] ?? emptyWrapArea(date)),
    Effect.mapError(journalReadError),
  );

/**
 * Replaces the /wrap columns of a day together, and nothing else in its
 * row. The report's time is the database clock's, not the caller's.
 */
export const putWrapWith =
  (sql: SqlClient.SqlClient) => (date: string, input: WrapPut) =>
    Effect.gen(function* () {
      yield* sameDay(date, input);
      const reportText = reportPlainText(
        readReportDocument(input.reportDocument),
      );
      const rows = yield* sql`
        insert into agent_area (
          entry_date, day_metrics, metrics_version, report_document, report_text,
          report_text_version, report_model, report_generated_at, area_corrections
        )
        values (
          ${date},
          ${JSON.stringify(input.dayMetrics)}::jsonb,
          ${input.metricsVersion},
          ${JSON.stringify(input.reportDocument)}::jsonb,
          ${reportText},
          ${reportTextVersion},
          ${input.reportModel},
          now(),
          ${JSON.stringify(input.areaCorrections)}::jsonb
        )
        on conflict (entry_date) do update set
          day_metrics = excluded.day_metrics,
          metrics_version = excluded.metrics_version,
          report_document = excluded.report_document,
          report_text = ${reportText},
          report_text_version = ${reportTextVersion},
          report_model = excluded.report_model,
          report_generated_at = excluded.report_generated_at,
          area_corrections = excluded.area_corrections
        returning ${wrapColumns(sql)}
      `.pipe(
        Effect.flatMap(decodeWrapRows),
        Effect.mapError(journalWriteError),
      );
      const [stored] = rows;
      return stored === undefined
        ? yield* journalWriteError('The agent area returned no row.')
        : stored;
    });

/** The days whose metrics were measured under a version below `version`, oldest first. */
export const listOutdatedWith =
  (sql: SqlClient.SqlClient) => (version: number) =>
    sql`
      select entry_date, metrics_version
      from agent_area
      where metrics_version < ${version}
      order by entry_date
    `.pipe(
      Effect.flatMap(decodeMeasuredDays),
      Effect.mapError(journalReadError),
    );

/**
 * Replaces a day's metrics and their version, and nothing else in its row,
 * when the day holds metrics measured under a lower version. The update itself
 * checks the version, so two runs can't interleave and an older /wrap never
 * replaces newer metrics. A refusal reads the day again only to say why.
 */
export const remeasureWith =
  (sql: SqlClient.SqlClient) => (date: string, input: WrapRemeasure) =>
    Effect.gen(function* () {
      yield* sameDay(date, input);
      const [replaced] = yield* sql`
        update agent_area set
          day_metrics = ${JSON.stringify(input.dayMetrics)}::jsonb,
          metrics_version = ${input.metricsVersion}
        where entry_date = ${date} and metrics_version < ${input.metricsVersion}
        returning entry_date, old.metrics_version as metrics_version
      `.pipe(
        Effect.flatMap(decodeMeasuredDays),
        Effect.mapError(journalWriteError),
      );
      if (replaced !== undefined) {
        return {
          date,
          metricsVersion: input.metricsVersion,
          previousMetricsVersion: replaced.metricsVersion,
        };
      }
      const [stored] = yield* sql`
        select entry_date, metrics_version
        from agent_area
        where entry_date = ${date} and metrics_version is not null
      `.pipe(
        Effect.flatMap(decodeMeasuredDays),
        Effect.mapError(journalReadError),
      );
      return yield* new JournalValidationError({
        message:
          stored === undefined
            ? noMetricsMessage(date)
            : notOutdatedMessage(
                date,
                stored.metricsVersion,
                input.metricsVersion,
              ),
      });
    });
