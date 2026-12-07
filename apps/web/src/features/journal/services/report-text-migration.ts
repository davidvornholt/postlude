import type { createPool } from '@postlude/db/connections';
import { Schema } from 'effect';

import {
  readReportDocument,
  reportPlainText,
  reportTextVersion,
} from '../day-report-reader.ts';

type MigrationPool = ReturnType<typeof createPool>;

export const reportTextBatchSize = 50;

const decodeRows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({ date: Schema.String, document: Schema.Unknown }),
  ),
);

const rewriteBatch = async (pool: MigrationPool): Promise<number> => {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const result = await client.query(
      `
      select entry_date as date, report_document as document
      from agent_area
      where report_document is not null
        and coalesce(report_text_version, 1) < $1
      order by entry_date limit $2 for update
    `,
      [reportTextVersion, reportTextBatchSize],
    );
    const rows = decodeRows(result.rows);
    const updateRows = async (index: number): Promise<void> => {
      const row = rows[index];
      if (!row) {
        return;
      }
      await client.query(
        `update agent_area set report_text = $1, report_text_version = $2
         where entry_date = $3`,
        [
          reportPlainText(readReportDocument(row.document)),
          reportTextVersion,
          row.date,
        ],
      );
      await updateRows(index + 1);
    };
    await updateRows(0);
    await client.query('commit');
    return rows.length;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Writes each stored report's text again where an earlier version of
 * `reportPlainText` wrote it, a batch at a time, so the migration never locks
 * every report at once and a boot with nothing to do reads no document. A
 * text without a version is version 1, and a text from a later version, which
 * a rollback leaves behind, stays as it is.
 */
export const rewriteReportTexts = async (
  pool: MigrationPool,
): Promise<void> => {
  const count = await rewriteBatch(pool);
  if (count === reportTextBatchSize) {
    await rewriteReportTexts(pool);
  }
};
