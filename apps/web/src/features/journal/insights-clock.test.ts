import { describe, expect, it } from 'bun:test';

import {
  clockLabel,
  dayMinuteAt,
  dayMinuteOf,
  minutesPerDay,
} from './insights-clock.ts';

const berlin = 'Europe/Berlin';

describe('dayMinuteAt', () => {
  it('counts from 04:00, so the small hours come after the evening', () => {
    expect(dayMinuteAt(4)).toBe(0);
    expect(dayMinuteAt(22)).toBe(18 * 60);
    expect(dayMinuteAt(0, 30)).toBe(20 * 60 + 30);
    expect(dayMinuteAt(3, 59)).toBe(minutesPerDay - 1);
    expect(dayMinuteAt(0, 30)).toBeGreaterThan(dayMinuteAt(23));
  });
});

describe('dayMinuteOf', () => {
  it('reads an instant on the journal’s clock, not the server’s', () => {
    const instant = new Date('2026-06-12T20:29:00Z');
    expect(dayMinuteOf(instant, '2026-06-12', berlin)).toBe(
      dayMinuteAt(22, 29),
    );
    expect(dayMinuteOf(instant, '2026-06-12', 'UTC')).toBe(dayMinuteAt(20, 29));
  });

  it('keeps the hours after midnight with the evening before', () => {
    expect(
      dayMinuteOf(new Date('2026-06-13T01:35:00+02:00'), '2026-06-12', berlin),
    ).toBe(dayMinuteAt(1, 35));
  });

  it('has no time for an instant that fell on another journal day', () => {
    const nextAfternoon = new Date('2026-06-13T15:00:00+02:00');
    expect(dayMinuteOf(nextAfternoon, '2026-06-12', berlin)).toBe(null);
    const beforeTheDayBegan = new Date('2026-06-12T03:59:00+02:00');
    expect(dayMinuteOf(beforeTheDayBegan, '2026-06-12', berlin)).toBe(null);
    expect(dayMinuteOf(beforeTheDayBegan, '2026-06-11', berlin)).toBe(
      dayMinuteAt(3, 59),
    );
  });

  it('follows the zone through the change of clocks', () => {
    // Summer time ends on October 25, 2026, and 22:00 is 22:00 on both sides.
    expect(
      dayMinuteOf(new Date('2026-10-24T22:00:00+02:00'), '2026-10-24', berlin),
    ).toBe(dayMinuteAt(22));
    expect(
      dayMinuteOf(new Date('2026-10-25T22:00:00+01:00'), '2026-10-25', berlin),
    ).toBe(dayMinuteAt(22));
  });
});

describe('clockLabel', () => {
  it('says a count of minutes as the time of day', () => {
    expect(clockLabel(0)).toBe('04:00');
    expect(clockLabel(dayMinuteAt(22, 29))).toBe('22:29');
    expect(clockLabel(dayMinuteAt(0, 5))).toBe('00:05');
    expect(clockLabel(dayMinuteAt(22, 29) - 0.4)).toBe('22:29');
  });
});
