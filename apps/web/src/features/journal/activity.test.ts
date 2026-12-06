import { expect, it } from 'bun:test';

import { type ActivityDay, dayWords } from './activity.ts';

it('weighs a day by both of the sections it holds', () => {
  const journalWords = 300;
  const scriptureWords = 40;
  const both: ActivityDay = {
    date: '2026-08-26',
    journalWords,
    scriptureWords,
    hasScripture: true,
    journalWrittenOnTheDay: true,
    scriptureUsedOnTheDay: true,
  };
  expect(dayWords(both)).toBe(journalWords + scriptureWords);
});
