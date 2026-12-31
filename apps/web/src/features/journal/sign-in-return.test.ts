import { expect, it } from 'bun:test';

import {
  dayOfPath,
  dayOfSearch,
  signInHref,
  signInReturnPath,
} from './sign-in-return.ts';

it('leads back to the day that was left, and to today otherwise', () => {
  const date = dayOfPath('/day/2026-12-30');
  expect(signInHref(date)).toBe('/login?date=2026-12-30');
  expect(signInReturnPath(dayOfSearch({ date: '2026-12-30' }))).toBe(
    '/day/2026-12-30',
  );
  expect(signInHref(dayOfPath('/calendar'))).toBe('/login');
  expect(signInReturnPath(undefined)).toBe('/');
});

it('follows nothing but a date', () => {
  for (const date of ['//example.com', '../export', '2026-02-30', '', 7]) {
    expect(dayOfSearch({ date })).toBeUndefined();
  }
  expect(dayOfSearch(null)).toBeUndefined();
  expect(dayOfPath('/day/2026-02-30')).toBeUndefined();
});
