import { describe, expect, it } from 'bun:test';

import { dayMinuteAt } from './insights-clock.ts';
import { insightsDayOf } from './insights-day.ts';
import type { DayOverview } from './schemas/day-overview.ts';
import type { EntrySummary } from './schemas/entry-summary.ts';
import { sampleDayMetrics, testTimeZone } from './testing/evening-view.ts';

const date = '2026-06-12';

const overview: DayOverview = {
  date,
  journalWordCount: 412,
  scriptureWordCount: 40,
  rating: {
    energy: 'fresh',
    progress: 'solid',
    repeatDay: 'yes',
    ratingVersion: 1,
  },
  closedAt: new Date('2026-06-12T22:29:00+02:00'),
  dayMetrics: sampleDayMetrics(date),
  metricsVersion: 2,
};

const summary: EntrySummary = {
  date,
  journalWordCount: 412,
  journalFirstUsedAt: new Date('2026-06-12T21:05:00+02:00'),
  scriptureWordCount: 40,
  scriptureFirstUsedAt: new Date('2026-06-12T07:10:00+02:00'),
  hasScripture: true,
  scriptureBook: 'Psalms',
};

describe('insightsDayOf', () => {
  it('puts a day together from its overview and its entry summary', () => {
    expect(insightsDayOf(overview, summary, testTimeZone)).toMatchObject({
      date,
      journalWords: 412,
      scriptureWords: 40,
      hasScripture: true,
      scriptureBook: 'Psalms',
      energy: 'fresh',
      progress: 'solid',
      repeatDay: 'yes',
      closed: true,
      closeMinute: dayMinuteAt(22, 29),
      writeMinute: dayMinuteAt(21, 5),
      morningMinute: dayMinuteAt(7, 10),
      metrics: { metricsVersion: 2, activeMinutes: 412 },
    });
  });

  it('gives a day closed or filled in later no time of its own', () => {
    const later = insightsDayOf(
      { ...overview, closedAt: new Date('2026-06-13T16:00:00+02:00') },
      {
        ...summary,
        journalFirstUsedAt: new Date('2026-06-14T21:00:00+02:00'),
      },
      testTimeZone,
    );
    expect(later.closed).toBe(true);
    expect(later.closeMinute).toBe(null);
    expect(later.writeMinute).toBe(null);
    expect(later.journalWords).toBe(412);
  });

  it('counts nothing for a day without an entry summary', () => {
    const rated = insightsDayOf(
      { ...overview, closedAt: null, dayMetrics: null },
      undefined,
      testTimeZone,
    );
    expect(rated).toMatchObject({
      journalWords: 0,
      scriptureWords: 0,
      hasScripture: false,
      scriptureBook: null,
      energy: 'fresh',
      closed: false,
      closeMinute: null,
      writeMinute: null,
      morningMinute: null,
      metrics: null,
    });
  });
});
