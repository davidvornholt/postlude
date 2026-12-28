import { expect, it } from 'bun:test';
import { Effect } from 'effect';

import { withTemporaryDatabase } from '../testing/temporary-database.ts';
import { wordCountVersion } from '../word-count.ts';
import { migrateJournalDatabase } from './journal-migration.ts';
import { rewriteBatchSize } from './rewrite-in-batches.ts';

const databaseUpgradeTimeout = 30_000;

// More days than one batch holds, so the migration has to come back.
const days = Array.from({ length: rewriteBatchSize + 2 }, (_, index) =>
  new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10),
);

it(
  'counts the days an earlier word count counted again, once, and changes nothing else',
  async () => {
    await withTemporaryDatabase(async (upgrade) => {
      await Effect.runPromise(migrateJournalDatabase(upgrade));
      await upgrade.query(
        `insert into entry (
          entry_date, journal_markdown, journal_word_count, scripture_markdown,
          scripture_word_count, word_count_version, revision,
          journal_search_text, scripture_search_text,
          scripture_reference_search_text, search_token_text,
          search_projection_revision, search_evidence_revision, updated_at
        )
        select day::date, '- [ ] buy milk', 4, null, 0, 1, 3, '', '', '', '',
          3, 3, '2026-03-01'
        from unnest($1::text[]) as day`,
        [days],
      );
      await Effect.runPromise(migrateJournalDatabase(upgrade));

      const counted = await upgrade.query(`
        select distinct journal_word_count as journal,
          scripture_word_count as scripture, word_count_version as version,
          revision, updated_at = '2026-03-01' as untouched
        from entry
      `);
      expect(counted.rows).toEqual([
        {
          journal: 2,
          scripture: 0,
          version: wordCountVersion,
          revision: 3,
          untouched: true,
        },
      ]);

      await upgrade.query('update entry set journal_word_count = 9');
      await Effect.runPromise(migrateJournalDatabase(upgrade));
      const kept = await upgrade.query(
        'select distinct journal_word_count as journal from entry',
      );
      expect(kept.rows).toEqual([{ journal: 9 }]);
    });
  },
  databaseUpgradeTimeout,
);
