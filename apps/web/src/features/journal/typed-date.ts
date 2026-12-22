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

/** Two digits, or nothing for a part that has not been typed: "", "0". */
const partOf = (digits: string | undefined): string | undefined =>
  digits === undefined || digits === '' || digits === '0'
    ? undefined
    : digits.padStart(twoDigits, '0');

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
  const typed = text.trim();
  if (begun.test(typed)) {
    return { kind: 'unfinished' };
  }
  const parts = (yearFirst.exec(typed) ?? dayFirst.exec(typed))?.groups;
  if (parts?.year === undefined) {
    return problem('Write the year first, as in 2025-03-17.');
  }
  const { year } = parts;
  const monthDigits = partOf(parts.month);
  const dayDigits = partOf(parts.day);
  const tooEarly = `Your journal starts in ${journalMonthLabel(earliest)}.`;
  if (year < earliest.slice(0, yearDigits)) {
    return problem(tooEarly);
  }
  if (monthDigits === undefined) {
    return { kind: 'year', year: Number(year) };
  }
  const month = `${year}-${monthDigits}`;
  if (!isJournalMonth(month)) {
    return problem('A year has only the months 01 to 12.');
  }
  if (month < earliest) {
    return problem(tooEarly);
  }
  if (dayDigits === undefined) {
    return { kind: 'month', month };
  }
  const date = `${month}-${dayDigits}`;
  return isJournalDate(date)
    ? { kind: 'day', date }
    : problem(
        `${journalMonthLabel(month)} has only ${datesInMonth(month).length} days.`,
        month,
      );
};

const yearRunningOn = /^(?<year>\d{4})(?=\d)/u;
const oneDigitMonth = /^(?<year>\d{4})-(?<month>\d)-/u;
const monthRunningOn = /^(?<month>\d{4}-\d{2})(?=\d)/u;

/**
 * The text with its hyphens put in, so a date can be typed as digits alone.
 * Only typing at the end is completed. Text that got shorter is being taken
 * back, and a hyphen put in again would stand in the way.
 */
export const withHyphens = (previous: string, next: string): string => {
  if (next.length <= previous.length || next.includes('.')) {
    return next;
  }
  return next
    .replaceAll('/', '-')
    .replace(yearRunningOn, '$<year>-')
    .replace(oneDigitMonth, '$<year>-0$<month>-')
    .replace(monthRunningOn, '$<month>-');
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
      return typed.month ?? current;
    default:
      return current;
  }
};

/** The month's name without its year, for a button beside the year's. */
export const shortMonthName = (month: JournalMonth): string => {
  const shortLength = 3;
  return monthName(parseJournalDate(`${month}-01`).month).slice(0, shortLength);
};
