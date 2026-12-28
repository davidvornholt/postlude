// biome-ignore-all lint/style/useNamingConvention: the test compares whole rows by their column names.

import { expect, it } from 'bun:test';
import { Effect } from 'effect';

import { withTemporaryDatabase } from '../testing/temporary-database.ts';
import { migrateJournalDatabase } from './journal-migration.ts';

const databaseUpgradeTimeout = 30_000;

it(
  'corrects the stored counts that are wrong and changes nothing else',
  async () => {
    await withTemporaryDatabase(async (upgrade) => {
      await Effect.runPromise(migrateJournalDatabase(upgrade));
      await upgrade.query(`
        insert into entry (
          entry_date, journal_markdown, journal_word_count, scripture_markdown,
          scripture_word_count, revision, journal_search_text,
          scripture_search_text, scripture_reference_search_text,
          search_token_text, search_projection_revision,
          search_evidence_revision, updated_at
        )
        select day, journal, journal_words, scripture, scripture_words,
          3, '', '', '', '', 3, 3, '2026-03-01'
        from (values
          ('2026-01-01'::date, '- [ ] buy milk', 4, null, 0),
          ('2026-01-02', 'Right already', 2, '- [x] read on', 3),
          ('2026-01-03', 'Right already', 2, 'And here', 2)
        ) as days (day, journal, journal_words, scripture, scripture_words)
      `);
      const everything = async () =>
        (await upgrade.query('select * from entry order by entry_date')).rows;
      const [first, second, third] = await everything();

      await Effect.runPromise(migrateJournalDatabase(upgrade));

      expect(await everything()).toEqual([
        { ...first, journal_word_count: 2 },
        { ...second, scripture_word_count: 2 },
        third,
      ]);
    });
  },
  databaseUpgradeTimeout,
);
