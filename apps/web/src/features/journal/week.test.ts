import { expect, it } from 'bun:test';

import {
  earliestJournalDate,
  latestJournalDate,
  shiftJournalDate,
} from './journal-day.ts';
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
 * Today is what one comes back to its week for, so a step into that week never
 * lands on one of its days ahead, from either side.
 */
it("lands on today where the same weekday of today's week has not begun", () => {
  expect(weekStepOf('2026-08-21', 1, today)).toBe(today);
  expect(weekStepOf('2026-08-23', 1, today)).toBe(today);
  expect(weekStepOf('2026-09-03', -1, today)).toBe(today);
  expect(weekStepOf('2026-09-01', -1, today)).toBe('2026-08-25');
});

it("steps on from today's week and through the weeks ahead to the same weekday", () => {
  expect(weekStepOf(today, 1, today)).toBe('2026-09-02');
  expect(weekStepOf('2026-08-24', 1, today)).toBe('2026-08-31');
  expect(weekStepOf('2026-08-27', 1, today)).toBe('2026-09-03');
  expect(weekStepOf('2026-09-30', 1, today)).toBe('2026-10-07');
  expect(weekStepOf('2026-09-30', -1, today)).toBe('2026-09-23');
  expect(weekStepOf('2026-08-27', -1, today)).toBe('2026-08-20');
});

it('has no next week within the last seven days of the journal calendar', () => {
  const lastWithNext = shiftJournalDate(latestJournalDate, -7);

  expect(weekStepOf(latestJournalDate, 1, today)).toBeUndefined();
  expect(
    weekStepOf(shiftJournalDate(lastWithNext, 1), 1, today),
  ).toBeUndefined();
  expect(weekStepOf(lastWithNext, 1, today)).toBe(latestJournalDate);
});

it('has no previous week within the first seven days of the journal calendar', () => {
  expect(weekStepOf(earliestJournalDate, -1, today)).toBeUndefined();
  expect(weekStepOf('0001-01-07', -1, today)).toBeUndefined();
  expect(weekStepOf('0001-01-08', -1, today)).toBe(earliestJournalDate);
});
