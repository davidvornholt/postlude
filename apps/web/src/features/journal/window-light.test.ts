import { expect, it } from 'bun:test';

import { litSlats, windowLookOf, windowSlats } from './window-light.ts';

it('lights one slat for any writing and one more for every 75 words', () => {
  expect(litSlats(0)).toBe(0);
  expect(litSlats(1)).toBe(1);
  expect(litSlats(75)).toBe(1);
  expect(litSlats(76)).toBe(2);
  expect(litSlats(300)).toBe(4);
});

it('never lights more slats than a window has', () => {
  expect(litSlats(526)).toBe(windowSlats);
  expect(litSlats(5000)).toBe(windowSlats);
});

it('leaves the window of a day without writing or rating dark', () => {
  expect(
    windowLookOf({ journalWords: 0, scriptureWords: 0, energy: null }),
  ).toEqual({ state: 'empty' });
});

it('counts the morning notes with the evening writing', () => {
  expect(
    windowLookOf({ journalWords: 70, scriptureWords: 10, energy: 'fresh' }),
  ).toEqual({ state: 'lit', light: 'high', slats: 2 });
});

it('shows a written day that was not rated in the grey light', () => {
  expect(
    windowLookOf({ journalWords: 200, scriptureWords: 0, energy: null }),
  ).toEqual({ state: 'lit', light: 'none', slats: 3 });
});

it('shows a day that was rated but not written with one slat lit', () => {
  expect(
    windowLookOf({ journalWords: 0, scriptureWords: 0, energy: 'drained' }),
  ).toEqual({ state: 'lit', light: 'low', slats: 1 });
});
