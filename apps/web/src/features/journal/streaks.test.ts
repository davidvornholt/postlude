import { expect, it } from 'bun:test';

import { currentStreakOf } from './streaks.ts';

it('counts nothing as no run at all', () => {
  expect(currentStreakOf([], '2026-08-26')).toBe(0);
});

it('counts the run the writer is on when today is already written', () => {
  const run = ['2026-08-24', '2026-08-25', '2026-08-26'];
  expect(currentStreakOf(run, '2026-08-26')).toBe(run.length);
});

/*
 * The evening today is the page for has not finished. A run that reaches
 * yesterday is still the run the writer is on, and calling it broken at four in
 * the morning would tell them they had lost something they had not.
 */
it('keeps a run alive on a day that has not been written yet', () => {
  const streak = currentStreakOf(['2026-08-24', '2026-08-25'], '2026-08-26');
  expect(streak).toBe(2);
});

it('ends a run that stopped before yesterday', () => {
  const streak = currentStreakOf(['2026-08-22', '2026-08-23'], '2026-08-26');
  expect(streak).toBe(0);
});

/* A run has to survive the end of a month and the end of a year. */
it('counts across a month boundary and a leap day', () => {
  const run = ['2028-02-27', '2028-02-28', '2028-02-29', '2028-03-01'];
  expect(currentStreakOf(run, '2028-03-01')).toBe(run.length);
});

/*
 * A planned future day is readable, but it must not report a run the writer is
 * not on yet.
 */
it('ignores a day after today', () => {
  const streak = currentStreakOf(['2026-08-26', '2027-01-01'], '2026-08-26');
  expect(streak).toBe(1);
});
