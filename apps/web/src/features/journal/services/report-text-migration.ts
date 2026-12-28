import type { createPool } from '@postlude/db/connections';
import { Schema } from 'effect';

import {
  readReportDocument,
  reportPlainText,
  reportTextVersion,
} from '../day-report-reader.ts';
import { rewriteBatchSize, rewriteInBatches } from './rewrite-in-batches.ts';

const decodeRows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({ date: Schema.String, document: Schema.Unknown }),
  ),
);

/**
 * Writes each stored report's text again where an earlier version of
 * `reportPlainText` wrote it, so a boot with nothing to do reads no document.
 * A text from a later version, which a rollback leaves behind, stays as it is.
 */
export const rewriteReportTexts = (
  pool: ReturnType<typeof createPool>,
): Promise<void> =>
  rewriteInBatches(
    pool,
    async (client) => {
      const result = await client.query(
        `
        select entry_date as date, report_document as document
        from agent_area
        where report_text_version < $1
        order by entry_date limit $2 for update
      `,
        [reportTextVersion, rewriteBatchSize],
      );
      return decodeRows(result.rows);
    },
    (client, { date, document }) =>
      client.query(
        `update agent_area set report_text = $1, report_text_version = $2
         where entry_date = $3`,
        [
          reportPlainText(readReportDocument(document)),
          reportTextVersion,
          date,
        ],
      ),
  );
