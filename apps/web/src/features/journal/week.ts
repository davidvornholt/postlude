/**
 * The week that holds a day, as the floor of windows above its room shows it,
 * and where a step of a week from that day lands.
 *
 * A week runs Monday to Sunday and carries its ISO number, as it does on
 * Insights (`insights-range.ts`).
 */

import { weekStartOf } from './insights-range.ts';
import {
  daysBetweenJournalDates,
  earliestJournalDate,
  type JournalDate,
  latestJournalDate,
  shiftJournalDate,
} from './journal-day.ts';
import type { Energy } from './schemas/day-rating.ts';

export const daysPerWeek = 7;

/** One day of a week as its window needs it, read with the day being opened. */
export type WeekDay = {
  readonly date: JournalDate;
  readonly journalWords: number;
  readonly scriptureWords: number;
  readonly energy: Energy | null;
  readonly closed: boolean;
};

/**
 * The dates of the week that holds `date`, Monday first. The last week of the
 * journal's calendar ends where the calendar does, so it has fewer than seven.
 */
export const weekDatesOf = (date: JournalDate): ReadonlyArray<JournalDate> => {
  const dates: Array<JournalDate> = [];
  let day = weekStartOf(date);
  for (let index = 0; index < daysPerWeek; index += 1) {
    dates.push(day);
    if (day === latestJournalDate) {
      break;
    }
    day = shiftJournalDate(day, 1);
  }
  return dates;
};

/**
 * Where a step of one week from `date` lands, or undefined when no week lies
 * there. It lands on the same weekday. No step leads past today: where the
 * same weekday has not begun, the step lands on today instead, and the week
 * that holds today has no next week at all.
 */
export const weekStepOf = (
  date: JournalDate,
  direction: -1 | 1,
  today: JournalDate,
): JournalDate | undefined => {
  if (direction < 0) {
    if (daysBetweenJournalDates(earliestJournalDate, date) < daysPerWeek) {
      return;
    }
    const back = shiftJournalDate(date, -daysPerWeek);
    return back > today ? today : back;
  }
  if (date >= today || weekStartOf(date) === weekStartOf(today)) {
    return;
  }
  // Today is in a later week, so it is at most the same weekday a week on.
  return daysBetweenJournalDates(date, today) < daysPerWeek
    ? today
    : shiftJournalDate(date, daysPerWeek);
};
