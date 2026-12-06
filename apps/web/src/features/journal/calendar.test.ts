import { describe, expect, it } from 'bun:test';

import {
  calendarWeekdayIndex,
  calendarWeeks,
  datesInMonth,
  firstDateOfMonth,
  frontWeeks,
  isJournalMonth,
  isJournalYear,
  journalMonthLabel,
  journalYearOf,
  monthsInYear,
  shiftJournalMonth,
} from './calendar.ts';

const sundayColumn = 6;
const decemberDayCount = 31;
const novemberDayCount = 30;
const daysPerWeek = 7;
const novemberWeekCount = 6;
const februaryWeekCount = 4;
const saturdayColumn = 5;
const monthsPerYear = 12;

describe('journal calendar months', () => {
  it('validates and names supported months', () => {
    expect(isJournalMonth('2026-08')).toBe(true);
    expect(isJournalMonth('2026-13')).toBe(false);
    expect(isJournalMonth('26-08')).toBe(false);
    expect(journalMonthLabel('2026-08')).toBe('August 2026');
  });

  it('moves between years without leaving the supported calendar', () => {
    expect(shiftJournalMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftJournalMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftJournalMonth('0001-01', -1)).toBeUndefined();
    expect(shiftJournalMonth('9999-12', 1)).toBeUndefined();
  });

  it('lists leap days and places Monday in the first column', () => {
    const dates = datesInMonth('2024-02');
    expect(firstDateOfMonth('2024-02')).toBe('2024-02-01');
    expect(dates.at(-1)).toBe('2024-02-29');
    expect(calendarWeekdayIndex('2026-08-24')).toBe(0);
    expect(calendarWeekdayIndex('2026-08-30')).toBe(sundayColumn);
  });

  it('lists the final supported month without stepping past its last day', () => {
    const dates = datesInMonth('9999-12');

    expect(dates).toHaveLength(decemberDayCount);
    expect(dates.at(-1)).toBe('9999-12-31');
  });

  it('draws a month as whole Monday-to-Sunday weeks', () => {
    const weeks = calendarWeeks('2026-11');
    const [first] = weeks;
    const last = weeks.at(-1);

    // November 2026 starts on a Sunday and ends on a Monday.
    expect(weeks.every((week) => week.length === daysPerWeek)).toBe(true);
    expect(
      first?.slice(0, sundayColumn).every((day) => day === undefined),
    ).toBe(true);
    expect(first?.[sundayColumn]).toBe('2026-11-01');
    expect(last?.[0]).toBe('2026-11-30');
    expect(last?.slice(1).every((day) => day === undefined)).toBe(true);
    expect(weeks.flat().filter((day) => day !== undefined)).toHaveLength(
      novemberDayCount,
    );
  });

  it('fills a front out to whole weeks with the neighbouring months’ days', () => {
    const weeks = frontWeeks('2026-11');

    // November 2026 starts on a Sunday and ends on a Monday.
    expect(weeks).toHaveLength(novemberWeekCount);
    expect(weeks.every((week) => week.length === daysPerWeek)).toBe(true);
    expect(weeks[0]).toEqual([
      '2026-10-26',
      '2026-10-27',
      '2026-10-28',
      '2026-10-29',
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
    ]);
    expect(weeks.at(-1)?.[0]).toBe('2026-11-30');
    expect(weeks.at(-1)?.at(-1)).toBe('2026-12-06');
  });

  it('adds no week to a front whose month fills whole weeks', () => {
    // February 2027 starts on a Monday and has 28 days.
    const weeks = frontWeeks('2027-02');

    expect(weeks).toHaveLength(februaryWeekCount);
    expect(weeks[0]?.[0]).toBe('2027-02-01');
    expect(weeks.at(-1)?.at(-1)).toBe('2027-02-28');
  });

  it('ends the last supported front on the last supported day', () => {
    const last = frontWeeks('9999-12').at(-1);

    // The journal's last day is a Friday, so two cells after it stay empty.
    expect(last?.slice(0, saturdayColumn).at(-1)).toBe('9999-12-31');
    expect(last?.slice(saturdayColumn)).toEqual([undefined, undefined]);
    expect(frontWeeks('0001-01')[0]?.[0]).toBe('0001-01-01');
  });

  it('lists a year’s months and knows which years the journal can hold', () => {
    const months = monthsInYear(2026);

    expect(months).toHaveLength(monthsPerYear);
    expect(months[0]).toBe('2026-01');
    expect(months.at(-1)).toBe('2026-12');
    expect(monthsInYear(1)[0]).toBe('0001-01');
    expect(journalYearOf('2026-08-19')).toBe(2026);
    expect(isJournalYear(2026)).toBe(true);
    expect(isJournalYear(0)).toBe(false);
    expect(isJournalYear(10_000)).toBe(false);
    expect(isJournalYear(2026.5)).toBe(false);
  });
});
