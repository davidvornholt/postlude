/**
 * Which days of a made-up journal were written, and how much.
 *
 * The run-and-gap shape comes from a two-state walk — writing tends to continue
 * and a lapse tends to last a few days — because a flat coin toss per day
 * produces neither a streak nor an empty week, which are the two things
 * Insights most needs to show. A Friday evening is mostly spent out, whatever
 * the run, so the weekdays differ too. The preview sample data writes its
 * history along it.
 */

import type { WordCounts } from '../activity.ts';
import {
  type JournalDate,
  journalDateWeekday,
  shiftJournalDate,
} from '../journal-day.ts';
import { seededRandom } from './sample-random.ts';

const continueChance = 0.72;
const returnChance = 0.3;
const minimumWords = 80;
const wordSpread = 820;
const scriptureChance = 0.55;
const scriptureWords = 40;
/** As `journalDateWeekday` numbers it. */
const friday = 5;
/** Most Friday evenings are spent out, so Fridays are written least. */
const fridayOutChance = 0.6;

/** One written day of the made-up journal, without its prose. */
export type ActivityDay = WordCounts & {
  readonly date: JournalDate;
  /** The morning section was used: a passage noted, notes written, or both. */
  readonly hasScripture: boolean;
};

/** `dayCount` days ending on `today`, walked backwards from it. */
export const sampleJournal = (
  today: JournalDate,
  dayCount: number,
  seed: number,
): ReadonlyArray<ActivityDay> => {
  const random = seededRandom(seed);
  const days: Array<ActivityDay> = [];
  let writing = true;
  for (let index = dayCount - 1; index >= 0; index -= 1) {
    writing = random() < (writing ? continueChance : returnChance);
    const date = shiftJournalDate(today, -index);
    const out =
      journalDateWeekday(date) === friday && random() < fridayOutChance;
    if (writing && !out) {
      days.push({
        date,
        journalWords: minimumWords + Math.floor(random() * wordSpread),
        scriptureWords: random() < scriptureChance ? scriptureWords : 0,
        hasScripture: random() < scriptureChance,
      });
    }
  }
  return days;
};
