import { Schema } from 'effect';

import { EnergySchema } from './day-rating.ts';
import { JournalDateSchema, WordCountSchema } from './entry.ts';

/**
 * One day as its window needs it: how much was written, how the day was
 * rated, and when it was closed. Neither the prose nor the other ratings are
 * here, so a whole year of these is small enough to draw a street from.
 */
export const DayLightFromRow = Schema.Struct({
  date: JournalDateSchema,
  journalWords: WordCountSchema,
  scriptureWords: WordCountSchema,
  energy: Schema.NullOr(EnergySchema),
  closedAt: Schema.NullOr(Schema.Date),
}).pipe(
  Schema.encodeKeys({
    date: 'entry_date',
    journalWords: 'journal_word_count',
    scriptureWords: 'scripture_word_count',
    closedAt: 'closed_at',
  }),
);

export type DayLight = Schema.Schema.Type<typeof DayLightFromRow>;
