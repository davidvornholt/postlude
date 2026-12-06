/**
 * The evenings' visible text, read for the word findings of Insights.
 *
 * It is the text `search-document.ts` stores for search: what the entry shows,
 * as written, without its Markdown. Insights reads every evening up to the
 * day it is asked about, because whether a word is new can only be said
 * against everything written before. The text never leaves the server: the
 * findings turn it into counts and the few words they name
 * (`findings/word-index.ts`).
 */

import { Context, Effect, Layer, Schema } from 'effect';
import { SqlClient } from 'effect/sql';

import { journalReadError } from '../errors/journal-errors.ts';
import type { JournalDate } from '../journal-day.ts';
import { JournalDateSchema } from '../schemas/entry.ts';

const EveningTextFromRow = Schema.Struct({
  date: JournalDateSchema,
  text: Schema.String,
}).pipe(Schema.encodeKeys({ date: 'entry_date', text: 'journal_search_text' }));

const decodeTexts = Schema.decodeUnknownEffect(
  Schema.Array(EveningTextFromRow),
);

export class EveningTexts extends Context.Service<EveningTexts>()(
  'journal/EveningTexts',
  {
    make: Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;

      /** Every written evening up to and including `to`, oldest first. */
      const listThrough = (to: JournalDate) =>
        sql`
          select entry_date, journal_search_text
          from entry
          where entry_date <= ${to}
            and journal_word_count > 0
          order by entry_date
        `.pipe(Effect.flatMap(decodeTexts), Effect.mapError(journalReadError));

      return { listThrough } as const;
    }),
  },
) {
  static readonly layer = Layer.effect(EveningTexts, EveningTexts.make);
}
