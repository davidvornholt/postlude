import type { createPool } from '@postlude/db/connections';
import { Schema } from 'effect';

import { countJournalWords } from '../word-count.ts';

const decodeRows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      date: Schema.String,
      revision: Schema.Number,
      journal: Schema.String,
      journalWords: Schema.Number,
      scripture: Schema.String,
      scriptureWords: Schema.Number,
    }),
  ),
);

/**
 * Corrects the stored counts that `countJournalWords` counts differently
 * today. It checks every day, which takes about 10 ms per hundred,
 * because a day that an older release saved during an update or after a
 * rollback looks like any other. The day's revision stays, because its text
 * is the same, and a new one would refuse the next save of an open page. A day
 * saved in the meantime has a new revision and is left alone.
 */
export const recountStoredWords = async (
  pool: ReturnType<typeof createPool>,
): Promise<void> => {
  const stored = await pool.query(`
    select entry_date as date, revision,
      coalesce(journal_markdown, '') as journal,
      journal_word_count as "journalWords",
      coalesce(scripture_markdown, '') as scripture,
      scripture_word_count as "scriptureWords"
    from entry
  `);
  const wrong = decodeRows(stored.rows).flatMap((day) => {
    const journalWords = countJournalWords(day.journal);
    const scriptureWords = countJournalWords(day.scripture);
    return journalWords === day.journalWords &&
      scriptureWords === day.scriptureWords
      ? []
      : [{ ...day, journalWords, scriptureWords }];
  });
  if (wrong.length === 0) {
    return;
  }
  await pool.query(
    `
    update entry set journal_word_count = counted.journal_words,
      scripture_word_count = counted.scripture_words
    from unnest($1::date[], $2::integer[], $3::integer[], $4::integer[])
      as counted (entry_date, revision, journal_words, scripture_words)
    where entry.entry_date = counted.entry_date
      and entry.revision = counted.revision
  `,
    [
      wrong.map(({ date }) => date),
      wrong.map(({ revision }) => revision),
      wrong.map(({ journalWords }) => journalWords),
      wrong.map(({ scriptureWords }) => scriptureWords),
    ],
  );
};
