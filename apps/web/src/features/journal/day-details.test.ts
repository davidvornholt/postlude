import { describe, expect, it } from 'bun:test';

import { ratingDetails, screenTimeDetails } from './day-details.ts';
import { sampleInsightsWeek } from './testing/insights-view.ts';

const { days, today } = sampleInsightsWeek;
const day = (date: string) => {
  const found = days.find((candidate) => candidate.date === date);
  if (found === undefined) {
    throw new Error(`The sample week has no ${date}.`);
  }
  return found;
};

describe('ratingDetails', () => {
  it('reads out each rating and whether the day was closed', () => {
    expect(ratingDetails(day('2026-10-26'), today)).toBe(
      'Energy: Fresh · Progress: A lot · Would repeat: Yes · Closed',
    );
    expect(ratingDetails(day('2026-10-29'), today)).toBe(
      'Energy: Okay · Progress: not rated · Would repeat: not rated · Not closed',
    );
  });

  it('says a day after today is still to come', () => {
    expect(ratingDetails(day('2026-10-31'), today)).toBe('Still to come');
  });
});

describe('screenTimeDetails', () => {
  it('reads out the screen time', () => {
    expect(screenTimeDetails(day('2026-10-26'), today)).toBe(
      '6 h 20 min at the screen',
    );
  });

  it('says what was not measured instead of reading it as zero', () => {
    expect(screenTimeDetails(day('2026-10-28'), today)).toBe('No report');
    expect(screenTimeDetails(day('2026-10-30'), today)).toBe(
      'Screen time not measured',
    );
    expect(screenTimeDetails(day('2026-10-31'), today)).toBe('Still to come');
  });
});
