/**
 * The time of day an instant falls at, as the journal's own zone reads it:
 * "07:05", on a 24-hour clock. The zone is the journal's rather than the
 * device's, like the journal day itself (`journal-day.ts`), so the server and
 * every device write the same time for the same instant.
 */

import { type JournalDate, journalDateAt } from './journal-day.ts';

export const clockTimeIn = (instant: Date, timeZone: string): string => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${read('hour')}:${read('minute')}`;
};

/**
 * Since when a day has been closed: "Since 22:41" when it was closed on its
 * own journal day, which runs until four the next morning, and with the date
 * as well, "Since December 5, 2026, 08:03", when it was closed later.
 */
export const closedSinceLabel = (
  closedAt: Date,
  timeZone: string,
  day: JournalDate,
): string => {
  const time = clockTimeIn(closedAt, timeZone);
  if (journalDateAt(closedAt, timeZone) === day) {
    return `Since ${time}`;
  }
  const date = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(closedAt);
  return `Since ${date}, ${time}`;
};
