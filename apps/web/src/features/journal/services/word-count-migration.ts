import type { createPool } from '@postlude/db/connections';
import { Schema } from 'effect';

import { countJournalWords, wordCountVersion } from '../word-count.ts';
import { rewriteBatchSize, rewriteInBatches } from './rewrite-in-batches.ts';

const decodeRows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      date: Schema.String,
      journal: Schema.String,
      scripture: Schema.String,
    }),
  ),
);

/**
 * Counts each stored day again where an earlier version of `countJournalWords`
 * counted it. The day's revision stays, because its text is the same, and a
 * new one would refuse the next save of a page that is open.
 */
export const recountStoredWords = (
  pool: ReturnType<typeof createPool>,
): Promise<void> =>
  rewriteInBatches(
    pool,
    async (client) => {
      const result = await client.query(
        `
        select entry_date as date,
          coalesce(journal_markdown, '') as journal,
          coalesce(scripture_markdown, '') as scripture
        from entry
        where word_count_version < $1
        order by entry_date limit $2 for update
      `,
        [wordCountVersion, rewriteBatchSize],
      );
      return decodeRows(result.rows);
    },
    (client, { date, journal, scripture }) =>
      client.query(
        `update entry set journal_word_count = $1, scripture_word_count = $2,
           word_count_version = $3
         where entry_date = $4`,
        [
          countJournalWords(journal),
          countJournalWords(scripture),
          wordCountVersion,
          date,
        ],
      ),
  );
