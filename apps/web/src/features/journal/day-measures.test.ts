import { describe, expect, it } from 'bun:test';

import {
  comparableDays,
  comparisonVersion,
  measuresOf,
  sentMailCount,
} from './day-measures.ts';
import { dayMinuteAt } from './insights-clock.ts';
import { sampleDayMetrics, testTimeZone } from './testing/evening-view.ts';
import { unratedDay } from './testing/insights-view.ts';
import { sampleWeekJournal } from './testing/insights-week-month.ts';

/** The hand-made week, whose Monday was measured under an older version. */
const days = sampleWeekJournal.map(({ date, report }) => ({
  date,
  metrics: report === null ? null : measuresOf(report, testTimeZone),
}));

describe('measuresOf', () => {
  const report = sampleDayMetrics('2026-08-10');

  it('reads the first and last activity as times of the journal day', () => {
    const measures = measuresOf(report, testTimeZone);
    expect(measures.firstMinute).toBe(dayMinuteAt(7, 12));
    expect(measures.lastMinute).toBe(dayMinuteAt(22, 40));
  });

  it('keeps activity after midnight on the day it belongs to', () => {
    const measures = measuresOf(
      { ...report, lastActivityAt: '2026-08-11T02:30:00+02:00' },
      testTimeZone,
    );
    expect(measures.lastMinute).toBe(dayMinuteAt(2, 30));
    expect(measures.lastMinute).toBeGreaterThan(dayMinuteAt(23, 59));
  });

  it('has no time for activity that was not measured or lies on another day', () => {
    const measures = measuresOf(
      {
        ...report,
        firstActivityAt: null,
        lastActivityAt: '2026-08-11T05:00:00+02:00',
      },
      testTimeZone,
    );
    expect(measures.firstMinute).toBe(null);
    expect(measures.lastMinute).toBe(null);
  });

  it('shows no areas for a day whose active time was not measured', () => {
    expect(measuresOf(report, testTimeZone).areas).toEqual(report.categories);
    expect(
      measuresOf({ ...report, activeMinutes: null }, testTimeZone).areas,
    ).toEqual([]);
  });

  it('carries the numbers and counts the mail of every mailbox', () => {
    expect(measuresOf(report, testTimeZone)).toMatchObject({
      metricsVersion: 2,
      activeMinutes: 412,
      offComputerMinutes: 190,
      appointmentMinutes: 60,
      landedPrs: 3,
      sentMail: 4,
    });
  });
});

describe('metrics versions', () => {
  it('compares only the days measured under the newest version', () => {
    expect(comparisonVersion(days)).toBe(2);
    expect(comparableDays(days).map((day) => day.date)).toEqual([
      '2026-10-27',
      '2026-10-29',
      '2026-10-30',
    ]);
  });

  it('has nothing to compare when no day has a report', () => {
    const empty = [unratedDay('2026-10-26'), unratedDay('2026-10-27')];
    expect(comparisonVersion(empty)).toBe(undefined);
    expect(comparableDays(empty)).toEqual([]);
  });
});

describe('sentMailCount', () => {
  it('adds every mailbox', () => {
    expect(
      sentMailCount({
        ...sampleDayMetrics('2026-10-27'),
        sentMails: [
          { mailbox: 'Work', count: 4 },
          { mailbox: 'Home', count: 0 },
        ],
      }),
    ).toBe(4);
  });

  it('measured nothing when a mailbox was not read or none was', () => {
    const day = sampleDayMetrics('2026-10-27');
    expect(
      sentMailCount({
        ...day,
        sentMails: [
          { mailbox: 'Work', count: 4 },
          { mailbox: 'Home', count: null },
        ],
      }),
    ).toBe(null);
    expect(sentMailCount({ ...day, sentMails: [] })).toBe(null);
  });
});
