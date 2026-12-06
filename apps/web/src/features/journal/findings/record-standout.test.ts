import { describe, expect, it } from 'bun:test';

import { blankDay, sampleInsightsView } from '../testing/insights-view.ts';

const today = '2026-08-26';
const recordWeek = { kind: 'week', start: '2026-08-17' } as const;
const earlierEntries = [120, 340, 210, 480, 150, 260, 390, 199, 310, 500];

const entry = (date: string, journalWords: number) => ({
  ...blankDay(date),
  journalWords,
});

/** The standouts of a week whose Tuesday holds the journal's longest entry. */
const standoutsOf = (earlier: ReadonlyArray<number>, record: number) =>
  sampleInsightsView(
    [
      ...earlier.map((words, index) =>
        entry(`2026-07-${String(index + 1).padStart(2, '0')}`, words),
      ),
      entry('2026-08-18', record),
    ],
    recordWeek,
    today,
  ).standouts;

describe('a record among what stands out', () => {
  it('leaves out a record that rests on one earlier entry', () => {
    expect(standoutsOf([99], 100)).not.toContain('records');
  });

  it('leaves out a record that beats the earlier longest by a word', () => {
    expect(standoutsOf(earlierEntries, 501)).not.toContain('records');
  });

  it('lists a record far beyond many earlier entries', () => {
    expect(standoutsOf(earlierEntries, 900)).toContain('records');
  });
});
