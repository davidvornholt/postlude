/**
 * The run Insights states in words: the consecutive evenings the writer is on
 * now.
 *
 * Today never breaks a run. The evening it is the page for has not finished, so
 * a run that reaches yesterday is still the run the writer is on; only a run
 * that stopped before yesterday is over.
 *
 * Nothing here reads a clock: today arrives as an argument, and the dates
 * arrive already narrowed to the evenings written on the day itself, because
 * that comparison needs the configured zone and this module has no business
 * knowing one.
 */

import { type JournalDate, shiftJournalDate } from './journal-day.ts';

/**
 * The length of the run the writer is on now, which may be zero. The dates are
 * expected in calendar order and without duplicates, which is what a query
 * keyed by day returns. A date after today is ignored rather than trusted:
 * planned future writing has a page of its own, but it must not report a run
 * the writer is not on yet.
 */
export const currentStreakOf = (
  dates: ReadonlyArray<JournalDate>,
  today: JournalDate,
): number => {
  let length = 0;
  let last: JournalDate | undefined;
  for (const date of dates) {
    if (date <= today) {
      length =
        last !== undefined && shiftJournalDate(last, 1) === date
          ? length + 1
          : 1;
      last = date;
    }
  }
  return last === today || last === shiftJournalDate(today, -1) ? length : 0;
};
