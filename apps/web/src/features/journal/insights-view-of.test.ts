import { describe, expect, it } from 'bun:test';

import {
  allTimeOf,
  blankDay,
  sampleInsightsView,
  sampleJournal,
} from './testing/insights-view.ts';
import {
  sampleInsightsMonth,
  sampleInsightsWeek,
  sampleWeekJournal,
} from './testing/insights-week-month.ts';

const today = '2026-08-26';
const journal = sampleJournal(today, 900, 20_260_826);

describe('the summary of a range', () => {
  it('counts the days that have begun, the written ones and their words', () => {
    expect(sampleInsightsWeek.summary).toEqual({
      elapsed: 5,
      written: 3,
      words: 640 + 90 + 410 + 220,
      energy: { drained: 1, okay: 2, fresh: 1 },
      unrated: 0,
    });
  });

  it('counts a written day without an energy rating as unrated', () => {
    const view = sampleInsightsView(
      [
        ...sampleWeekJournal.slice(0, 4),
        { ...blankDay('2026-10-30'), journalWords: 50, text: 'Regal' },
      ],
      { kind: 'week', start: '2026-10-26' },
      '2026-10-30',
    );
    expect(view.summary.written).toBe(4);
    expect(view.summary.unrated).toBe(1);
  });

  it('covers a whole year and the whole journal', () => {
    const year = sampleInsightsView(
      journal,
      { kind: 'year', year: 2025 },
      today,
    );
    expect(year.summary).toMatchObject({ elapsed: 365, written: 174 });
    const all = sampleInsightsView(journal, allTimeOf(journal, today), today);
    expect(all.summary).toMatchObject({ elapsed: 900, written: 461 });
    expect(all.earliest).toBe('2024-03-10');
  });
});

describe('the days the page draws', () => {
  it('sends every day of a week and of a month, stored or not', () => {
    expect(sampleInsightsWeek.days.map((day) => day.date)).toEqual([
      '2026-10-26',
      '2026-10-27',
      '2026-10-28',
      '2026-10-29',
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
    ]);
    expect(sampleInsightsWeek.days[0]).toEqual({
      date: '2026-10-26',
      journalWords: 640,
      scriptureWords: 90,
      energy: 'fresh',
      progress: 'a_lot',
      repeatDay: 'yes',
      closed: true,
      closeMinute: sampleWeekJournal[0]?.closeMinute ?? null,
    });
    expect(sampleInsightsWeek.days[6]).toMatchObject({
      journalWords: 0,
      energy: null,
      closed: false,
    });
    expect(sampleInsightsMonth.days).toHaveLength(31);
  });

  it('sends no single day of a year or of all time', () => {
    const year = sampleInsightsView(
      journal,
      { kind: 'year', year: 2026 },
      today,
    );
    expect(year.days).toEqual([]);
    expect(
      sampleInsightsView(journal, allTimeOf(journal, today), today).days,
    ).toEqual([]);
  });

  it('sends none of the day metrics and none of the text', () => {
    const sent = JSON.stringify(sampleInsightsWeek.days);
    expect(sent.includes('metrics')).toBe(false);
    expect(sent.includes('Werkstatt')).toBe(false);
  });
});

describe('an empty journal', () => {
  it('has a summary of nothing, no findings and nothing to download', () => {
    const view = sampleInsightsView([], { kind: 'year', year: 2026 }, today);
    expect(view.earliest).toBe(undefined);
    expect(view.summary).toMatchObject({ written: 0, words: 0 });
    expect(view.findings).toEqual([]);
    expect(view.standouts).toEqual([]);
    expect(view.exportAvailable).toBe(false);
  });
});
