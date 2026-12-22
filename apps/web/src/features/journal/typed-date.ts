/**
 * What a reader means by a date they type, or have typed so far.
 *
 * The year comes first, "2025-03-17", because that reads one way only: written
 * with the month or the day first, March 4 and April 3 look the same. The
 * German order is told apart by its dots, "17.3.2025", so it is read as well.
 * A date can stop after its year or its month, and then means all of it.
 */

import {
  datesInMonth,
  isJournalMonth,
  type JournalMonth,
  journalMonthLabel,
  journalMonthOf,
} from './calendar.ts';
import {
  isJournalDate,
  type JournalDate,
  parseJournalDate,
} from './journal-day.ts';
import { journalMonthLabel as monthName } from './journal-labels.ts';

/** What the calendar can go to: a year, a month, or a day in its month. */
export type DateTarget =
  | { readonly kind: 'year'; readonly year: number }
  | { readonly kind: 'month'; readonly month: JournalMonth }
  | { readonly kind: 'day'; readonly date: JournalDate };

export type TypedDate =
  | DateTarget
  /** Nothing yet, or too little to tell. */
  | { readonly kind: 'unfinished' }
  | {
      readonly kind: 'problem';
      readonly message: string;
      /** The month it is about, when the text names one. */
      readonly month: JournalMonth | undefined;
    };

/** How a date is written, as the field's mask shows it. */
export const typedDatePattern = 'YYYY-MM-DD';

const yearFirst =
  /^(?<year>\d{4})(?:-(?<month>\d{0,2})(?:-(?<day>\d{0,2}))?)?$/u;
const dayFirst = /^(?<day>\d{1,2})\.(?<month>\d{1,2})\.(?<year>\d{4})$/u;
const begun = /^(?:\d{0,3}|\d{1,2}\.(?:\d{1,2}(?:\.\d{0,3})?)?)$/u;

const twoDigits = 2;
const yearDigits = 4;

/** A year as it is typed: "2025". */
export const yearText = (year: number): string =>
  String(year).padStart(yearDigits, '0');

/** Whether a part at the end of the text is still to be typed: "", "0". */
const isAwaited = (digits: string | undefined): boolean =>
  digits === undefined || digits === '' || digits === '0';

const twoDigitsOf = (digits = ''): string => digits.padStart(twoDigits, '0');

const yearRunningOn = /^(?<year>\d{4})(?=\d)/u;
const oneDigitMonth = /^(?<year>\d{4})-(?<month>\d)-/u;
const monthRunningOn = /^(?<month>\d{4}-\d{2})(?=\d)/u;

/**
 * The text with its hyphens put in and without space around it, so a date can
 * be typed as digits alone or pasted as it was copied. The field leaves out
 * this step while text is being taken back, because a hyphen put in again
 * would stand in the way.
 */
export const withHyphens = (text: string): string => {
  const trimmed = text.trim();
  return trimmed.includes('.')
    ? trimmed
    : trimmed
        .replaceAll('/', '-')
        .replace(yearRunningOn, '$<year>-')
        .replace(oneDigitMonth, '$<year>-0$<month>-')
        .replace(monthRunningOn, '$<month>-');
};

const problem = (message: string, month?: JournalMonth): TypedDate => ({
  kind: 'problem',
  message,
  month,
});

/** Reads what stands in the field. `earliest` is the journal's first month. */
export const readTypedDate = (
  text: string,
  earliest: JournalMonth,
): TypedDate => {
  const typed = withHyphens(text);
  if (begun.test(typed)) {
    return { kind: 'unfinished' };
  }
  const yearLed = yearFirst.exec(typed)?.groups;
  const parts = yearLed ?? dayFirst.exec(typed)?.groups;
  if (parts?.year === undefined) {
    return problem('Write the date like 2025-03-17.');
  }
  const { year, month: monthDigits, day: dayDigits } = parts;
  const tooEarly = `Your journal starts in ${journalMonthLabel(earliest)}.`;
  if (year < earliest.slice(0, yearDigits)) {
    return problem(tooEarly);
  }
  if (dayDigits === undefined && isAwaited(monthDigits)) {
    return { kind: 'year', year: Number(year) };
  }
  const month = `${year}-${twoDigitsOf(monthDigits)}`;
  if (!isJournalMonth(month)) {
    return problem('A year has only the months 01 to 12.');
  }
  if (month < earliest) {
    return problem(tooEarly);
  }
  if (yearLed !== undefined && isAwaited(dayDigits)) {
    return { kind: 'month', month };
  }
  const date = `${month}-${twoDigitsOf(dayDigits)}`;
  return isJournalDate(date)
    ? { kind: 'day', date }
    : problem(
        `${journalMonthLabel(month)} has only the days 01 to ${datesInMonth(month).length}.`,
        month,
      );
};

/**
 * The month whose days the picker shows beside the text: the one it names, or
 * in a year alone the month the calendar stands at, and never one from before
 * the journal.
 */
export const monthShownFor = (
  typed: TypedDate,
  current: JournalMonth,
  earliest: JournalMonth,
): JournalMonth => {
  const fallback = current < earliest ? earliest : current;
  switch (typed.kind) {
    case 'day':
      return journalMonthOf(typed.date);
    case 'month':
      return typed.month;
    case 'year': {
      const month = `${yearText(typed.year)}${current.slice(yearDigits)}`;
      return month < earliest ? earliest : month;
    }
    case 'problem':
      return typed.month ?? fallback;
    default:
      return fallback;
  }
};

/** The month's name without its year, for a button beside the year's. */
export const shortMonthName = (month: JournalMonth): string => {
  const shortLength = 3;
  return monthName(parseJournalDate(`${month}-01`).month).slice(0, shortLength);
};
