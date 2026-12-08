/**
 * The days of 2017 the calendar and reading journeys read. Every journey that
 * reads 2017 seeds all of them, so the year holds the same days whichever
 * journey runs first, and none of them writes there.
 */

import type * as playwright from '@playwright/test';

import type { JournalDate } from '../src/features/journal/journal-day.ts';
import { seedDays } from './sign-in.ts';

/** A day with words, scripture, and an okay day's energy. */
export const scriptureDay: JournalDate = '2017-08-18';
/** A closed day whose words make the foot's snippet. */
export const closedDay: JournalDate = '2017-08-19';
export const closedDaySnippet = 'A selected calendar memory.';
/** A day with words and no rating. */
export const unratedDay: JournalDate = '2017-08-20';
/** A rated day with no words. */
export const ratedOnlyDay: JournalDate = '2017-08-21';
/** An empty day of the month, which the journeys mark. */
export const markedDay: JournalDate = '2017-08-25';
/** A word only this journal's 2017 holds, for a search with an answer. */
export const uniqueWord = 'waymarkhollow';

export const seedYear2017 = (page: playwright.Page): Promise<void> =>
  seedDays(page, [
    {
      date: scriptureDay,
      entry: {
        journalMarkdown: 'Morning by the lake and a long walk.',
        scriptureMarkdown: 'The Lord is my shepherd.',
        scriptureReference: 'Psalm 23',
      },
      rating: { energy: 'okay', progress: 'solid', repeatDay: 'partly' },
    },
    {
      date: closedDay,
      entry: { journalMarkdown: closedDaySnippet },
      rating: {
        energy: 'fresh',
        progress: 'a_lot',
        repeatDay: 'yes',
        closedAt: '2017-08-19T20:10:00Z',
      },
    },
    {
      date: unratedDay,
      entry: {
        journalMarkdown: `Rain all day, and a ${uniqueWord} by the gate.`,
      },
    },
    {
      date: ratedOnlyDay,
      rating: { energy: 'drained', progress: 'little', repeatDay: 'no' },
    },
  ]);
