import { expect, it } from 'bun:test';

import { earliestJournalDate, latestJournalDate } from './journal-day.ts';
import { weekDatesOf, weekStepOf } from './week.ts';

const today = '2026-08-26';

it('lists the week that holds a day from its Monday to its Sunday', () => {
  const week = [
    '2026-08-24',
    '2026-08-25',
    '2026-08-26',
    '2026-08-27',
    '2026-08-28',
    '2026-08-29',
    '2026-08-30',
  ];

  expect(weekDatesOf('2026-08-24')).toEqual(week);
  expect(weekDatesOf(today)).toEqual(week);
  expect(weekDatesOf('2026-08-30')).toEqual(week);
});

it('carries a week across the turn of a month and of a year', () => {
  expect(weekDatesOf('2027-01-01')).toEqual([
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
  ]);
});

it('ends the last week where the journal calendar ends', () => {
  const week = weekDatesOf(latestJournalDate);

  expect(week.at(-1)).toBe(latestJournalDate);
  expect(new Set(week).size).toBe(week.length);
});

it('steps a week back to the same weekday', () => {
  expect(weekStepOf(today, -1, today)).toBe('2026-08-19');
  expect(weekStepOf('2026-08-17', -1, today)).toBe('2026-08-10');
});

it('steps a week on to the same weekday while that day has begun', () => {
  expect(weekStepOf('2026-08-10', 1, today)).toBe('2026-08-17');
  expect(weekStepOf('2026-08-19', 1, today)).toBe(today);
});

/*
 * No step leads past today. From the week before today's, a weekday that has
 * not come yet in today's week lands on today instead, so the next week is
 * still reachable from every day of the week before it.
 */
it('lands on today where the same weekday of the next week has not begun', () => {
  expect(weekStepOf('2026-08-21', 1, today)).toBe(today);
  expect(weekStepOf('2026-08-23', 1, today)).toBe(today);
});

it('has no next week from the week that holds today, or from a day ahead of it', () => {
  expect(weekStepOf(today, 1, today)).toBeUndefined();
  expect(weekStepOf('2026-08-24', 1, today)).toBeUndefined();
  expect(weekStepOf('2026-08-27', 1, today)).toBeUndefined();
  expect(weekStepOf('2026-09-30', 1, today)).toBeUndefined();
});

/*
 * A day ahead of today is reached by its address or the keyboard. A step back
 * from it never lands on another day that has not begun.
 */
it('steps back from a day ahead to the same weekday, or to today where that is ahead too', () => {
  expect(weekStepOf('2026-08-27', -1, today)).toBe('2026-08-20');
  expect(weekStepOf('2026-09-30', -1, today)).toBe(today);
});

it('has no previous week within the first seven days of the journal calendar', () => {
  expect(weekStepOf(earliestJournalDate, -1, today)).toBeUndefined();
  expect(weekStepOf('0001-01-07', -1, today)).toBeUndefined();
  expect(weekStepOf('0001-01-08', -1, today)).toBe(earliestJournalDate);
});
