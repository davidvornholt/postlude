import {
  formatJournalDate,
  type JournalDate,
  journalDateWeekday,
  latestJournalDate,
  parseJournalDate,
  shiftJournalDate,
} from './journal-day.ts';
import { journalMonthLabel as monthName } from './journal-labels.ts';

export type JournalMonth = string;

const monthPattern = /^(?<year>\d{4})-(?<month>\d{2})$/u;
const firstMonth = 1;
const lastMonth = 12;
const firstDay = 1;
const lastYear = 9999;
const monthPrefixLength = 7;
const daysPerWeek = 7;
const mondayOffset = 6;

export const isJournalMonth = (value: string): boolean => {
  const parts = monthPattern.exec(value)?.groups;
  if (parts === undefined) {
    return false;
  }
  const year = Number(parts.year);
  const month = Number(parts.month);
  return (
    year >= 1 && year <= lastYear && month >= firstMonth && month <= lastMonth
  );
};

export const journalMonthOf = (date: JournalDate): JournalMonth =>
  date.slice(0, monthPrefixLength);

export const isJournalYear = (year: number): boolean =>
  Number.isInteger(year) && year >= 1 && year <= lastYear;

export const journalYearOf = (date: JournalDate): number =>
  parseJournalDate(date).year;

/** The twelve months of a year, January first. */
export const monthsInYear = (year: number): ReadonlyArray<JournalMonth> =>
  Array.from({ length: lastMonth }, (_unused, index) =>
    journalMonthOf(
      formatJournalDate({ year, month: index + firstMonth, day: firstDay }),
    ),
  );

export const journalMonthLabel = (month: JournalMonth): string => {
  if (!isJournalMonth(month)) {
    throw new TypeError(`Not a journal month: ${month}`);
  }
  const [yearText, monthText] = month.split('-');
  return `${monthName(Number(monthText))} ${Number(yearText)}`;
};

export const firstDateOfMonth = (month: JournalMonth): JournalDate => {
  if (!isJournalMonth(month)) {
    throw new TypeError(`Not a journal month: ${month}`);
  }
  const [yearText, monthText] = month.split('-');
  return formatJournalDate({
    year: Number(yearText),
    month: Number(monthText),
    day: firstDay,
  });
};

export const shiftJournalMonth = (
  month: JournalMonth,
  distance: number,
): JournalMonth | undefined => {
  const first = firstDateOfMonth(month);
  const { year, month: number } = parseJournalDate(first);
  const offset = year * lastMonth + number - firstMonth + distance;
  const shiftedYear = Math.floor(offset / lastMonth);
  const shiftedMonth = (offset % lastMonth) + firstMonth;
  if (shiftedYear < 1 || shiftedYear > lastYear) {
    return undefined;
  }
  return journalMonthOf(
    formatJournalDate({
      year: shiftedYear,
      month: shiftedMonth,
      day: firstDay,
    }),
  );
};

export const datesInMonth = (
  month: JournalMonth,
): ReadonlyArray<JournalDate> => {
  const first = firstDateOfMonth(month);
  const dates: Array<JournalDate> = [];
  let date = first;
  while (journalMonthOf(date) === month) {
    dates.push(date);
    if (date === latestJournalDate) {
      break;
    }
    date = shiftJournalDate(date, 1);
  }
  return dates;
};

/** Monday is the first column, matching the calendar the writer uses. */
export const calendarWeekdayIndex = (date: JournalDate): number =>
  (journalDateWeekday(date) + mondayOffset) % daysPerWeek;

/**
 * The month as the weeks a calendar draws it: Monday to Sunday, with the days
 * outside the month left empty so every row has seven cells.
 */
export const calendarWeeks = (
  month: JournalMonth,
): ReadonlyArray<ReadonlyArray<JournalDate | undefined>> => {
  const dates = datesInMonth(month);
  const leading = new Array<undefined>(
    calendarWeekdayIndex(dates[0] ?? firstDateOfMonth(month)),
  ).fill(undefined);
  const cells: Array<JournalDate | undefined> = [...leading, ...dates];
  while (cells.length % daysPerWeek !== 0) {
    cells.push(undefined);
  }
  return Array.from({ length: cells.length / daysPerWeek }, (_unused, index) =>
    cells.slice(index * daysPerWeek, (index + 1) * daysPerWeek),
  );
};

/**
 * The month as its house front shows it: every week the month touches, Monday
 * to Sunday, with the neighbouring months' days filling out the first and the
 * last row. A cell is empty only after the last day the journal can hold.
 */
export const frontWeeks = (
  month: JournalMonth,
): ReadonlyArray<ReadonlyArray<JournalDate | undefined>> => {
  const dates = datesInMonth(month);
  const first = dates[0] ?? firstDateOfMonth(month);
  const leading = calendarWeekdayIndex(first);
  const count = Math.ceil((leading + dates.length) / daysPerWeek) * daysPerWeek;
  const cells: Array<JournalDate | undefined> = [];
  let date: JournalDate | undefined = shiftJournalDate(first, -leading);
  while (cells.length < count) {
    cells.push(date);
    date =
      date === undefined || date === latestJournalDate
        ? undefined
        : shiftJournalDate(date, 1);
  }
  return Array.from({ length: count / daysPerWeek }, (_unused, index) =>
    cells.slice(index * daysPerWeek, (index + 1) * daysPerWeek),
  );
};
