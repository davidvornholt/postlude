/**
 * A time of a journal day as the minutes since the day began at 04:00.
 *
 * Counted that way, half past midnight comes after eleven at night, the way
 * the evening ran, so close times can be sorted, averaged and laid along an
 * axis without a break at midnight.
 *
 * The clock is read in the journal's configured zone, like the journal day
 * itself (`journal-day.ts`), and only on the server, which knows that zone.
 */

import {
  formatJournalDate,
  type JournalDate,
  journalDayBoundary,
  shiftJournalDate,
} from './journal-day.ts';

const minutesPerHour = 60;
const hoursPerDay = 24;
const clockDigits = 2;

export const minutesPerDay = hoursPerDay * minutesPerHour;

const boundaryMinute =
  journalDayBoundary.hour * minutesPerHour + journalDayBoundary.minute;

const formats = new Map<string, Intl.DateTimeFormat>();

const formatFor = (timeZone: string): Intl.DateTimeFormat => {
  const existing = formats.get(timeZone);
  if (existing !== undefined) {
    return existing;
  }
  const created = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  });
  formats.set(timeZone, created);
  return created;
};

/** The minutes since 04:00 a wall clock reads, on the journal day it is in. */
export const dayMinuteAt = (hour: number, minute = 0): number =>
  (hour * minutesPerHour + minute - boundaryMinute + minutesPerDay) %
  minutesPerDay;

/**
 * When in its journal day an instant fell, or null when it fell on another
 * day: a day closed the next afternoon has no close time of its own.
 */
export const dayMinuteOf = (
  instant: Date,
  date: JournalDate,
  timeZone: string,
): number | null => {
  const parts = new Map(
    formatFor(timeZone)
      .formatToParts(instant)
      .map((part) => [part.type, Number(part.value)]),
  );
  const hour = parts.get('hour') ?? 0;
  const minute = parts.get('minute') ?? 0;
  const calendarDate = formatJournalDate({
    year: parts.get('year') ?? 0,
    month: parts.get('month') ?? 0,
    day: parts.get('day') ?? 0,
  });
  const beforeBoundary = hour * minutesPerHour + minute < boundaryMinute;
  const journalDate = beforeBoundary
    ? shiftJournalDate(calendarDate, -1)
    : calendarDate;
  return journalDate === date ? dayMinuteAt(hour, minute) : null;
};

/** "22:29" for a count of minutes since 04:00. */
export const clockLabel = (dayMinute: number): string => {
  const clock = (Math.round(dayMinute) + boundaryMinute) % minutesPerDay;
  const hour = Math.floor(clock / minutesPerHour);
  const minute = clock % minutesPerHour;
  return `${String(hour).padStart(clockDigits, '0')}:${String(minute).padStart(clockDigits, '0')}`;
};
