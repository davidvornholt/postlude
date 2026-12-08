import { expect, it } from 'bun:test';

import { clockTimeIn, clockTimeOnDay, closedSinceLabel } from './clock-time.ts';

const berlin = 'Europe/Berlin';

it('reads an instant on the journal zone’s 24-hour clock', () => {
  // Summer time in Berlin is two hours ahead of UTC, winter time one.
  expect(clockTimeIn(new Date('2026-08-26T21:05:00.000Z'), berlin)).toBe(
    '23:05',
  );
  expect(clockTimeIn(new Date('2026-12-05T06:05:00.000Z'), berlin)).toBe(
    '07:05',
  );
  expect(clockTimeIn(new Date('2026-12-05T23:00:00.000Z'), berlin)).toBe(
    '00:00',
  );
});

it('reads the same instant differently in another zone', () => {
  const instant = new Date('2026-08-26T21:05:00.000Z');

  expect(clockTimeIn(instant, 'UTC')).toBe('21:05');
  expect(clockTimeIn(instant, 'America/New_York')).toBe('17:05');
});

it('reads the time of an instant only on its own journal day, which runs until four the next morning', () => {
  expect(
    clockTimeOnDay(new Date('2026-08-27T01:30:00.000Z'), berlin, '2026-08-26'),
  ).toBe('03:30');
  expect(
    clockTimeOnDay(new Date('2026-08-27T02:00:00.000Z'), berlin, '2026-08-26'),
  ).toBeUndefined();
  expect(
    clockTimeOnDay(new Date('2026-08-26T01:59:00.000Z'), berlin, '2026-08-26'),
  ).toBeUndefined();
});

it('gives only the time for a day closed on its own journal day', () => {
  expect(
    closedSinceLabel(
      new Date('2026-08-26T20:41:00.000Z'),
      berlin,
      '2026-08-26',
    ),
  ).toBe('Since 22:41');
});

/*
 * A journal day runs until four the next morning, so a day closed after
 * midnight was still closed on its own day.
 */
it('counts the small hours of the next morning as the day’s own', () => {
  expect(
    closedSinceLabel(
      new Date('2026-08-27T01:30:00.000Z'),
      berlin,
      '2026-08-26',
    ),
  ).toBe('Since 03:30');
});

it('adds the date for a day that was closed later', () => {
  expect(
    closedSinceLabel(
      new Date('2026-08-27T02:03:00.000Z'),
      berlin,
      '2026-08-26',
    ),
  ).toBe('Since August 27, 2026, 04:03');
  expect(
    closedSinceLabel(
      new Date('2026-12-05T07:03:00.000Z'),
      berlin,
      '2026-12-04',
    ),
  ).toBe('Since December 5, 2026, 08:03');
});
