/** A written day as Insights counts it, and how many words it holds. */

import { type JournalDate, journalDateAt } from './journal-day.ts';
import type { EntrySummary } from './schemas/entry-summary.ts';

/** One written day without the prose bodies, as the streaks count it. */
export type ActivityDay = {
  readonly date: JournalDate;
  readonly journalWords: number;
  readonly scriptureWords: number;
  /** The morning section was used: a passage noted, notes written, or both. */
  readonly hasScripture: boolean;
  /** The evening section was first used on the day it is about. */
  readonly journalWrittenOnTheDay: boolean;
  /** The scripture section was first used on the day it is about. */
  readonly scriptureUsedOnTheDay: boolean;
};

/**
 * A stored day as Insights counts it. Whether each section was first used
 * on its own day is decided against the journal's zone, which the server knows
 * and a browser carried abroad doesn't.
 */
export const activityDayOf =
  (timeZone: string) =>
  (summary: EntrySummary): ActivityDay => ({
    date: summary.date,
    journalWords: summary.journalWordCount,
    scriptureWords: summary.scriptureWordCount,
    hasScripture: summary.hasScripture,
    journalWrittenOnTheDay:
      summary.journalFirstUsedAt !== null &&
      journalDateAt(summary.journalFirstUsedAt, timeZone) === summary.date,
    scriptureUsedOnTheDay:
      summary.scriptureFirstUsedAt !== null &&
      journalDateAt(summary.scriptureFirstUsedAt, timeZone) === summary.date,
  });

/** The two word counts a day is weighed by. */
export type WordCounts = Pick<ActivityDay, 'journalWords' | 'scriptureWords'>;

/** How much was written on a day: all of it, both sections. */
export const dayWords = (day: WordCounts): number =>
  day.journalWords + day.scriptureWords;
