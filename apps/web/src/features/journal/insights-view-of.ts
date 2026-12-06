/**
 * The Insights view of one range, worked out from the journal's stored days
 * and its evenings' text. The server function and the fixtures both build the
 * page's data here, so a test reads the same answers the page shows.
 */

import { dayWords } from './activity.ts';
import { blankDay } from './findings/context.ts';
import { findingsOf } from './findings/findings.ts';
import { type EveningText, wordIndexOf } from './findings/word-index.ts';
import { type InsightsRange, rangeDates } from './insights-range.ts';
import type {
  InsightsDay,
  InsightsView,
  RangeSummary,
  SheetDay,
} from './insights-view.ts';
import type { JournalDate } from './journal-day.ts';

export type InsightsSource = {
  readonly range: InsightsRange;
  readonly today: JournalDate;
  readonly earliest: JournalDate | undefined;
  /** Every day anything is stored for, up to today. */
  readonly journal: ReadonlyArray<InsightsDay>;
  /** Every written evening's text, up to today. */
  readonly texts: ReadonlyArray<EveningText>;
  readonly exportAvailable: boolean;
};

const summaryOf = (days: ReadonlyArray<InsightsDay>): RangeSummary => {
  const written = days.filter((day) => dayWords(day) > 0);
  const ratedAt = (energy: InsightsDay['energy']) =>
    days.filter((day) => day.energy === energy).length;
  return {
    elapsed: days.length,
    written: written.length,
    words: written.reduce((total, day) => total + dayWords(day), 0),
    energy: {
      drained: ratedAt('drained'),
      okay: ratedAt('okay'),
      fresh: ratedAt('fresh'),
    },
    unrated: written.filter((day) => day.energy === null).length,
  };
};

const sheetDayOf = (day: InsightsDay): SheetDay => ({
  date: day.date,
  journalWords: day.journalWords,
  scriptureWords: day.scriptureWords,
  energy: day.energy,
  progress: day.progress,
  repeatDay: day.repeatDay,
  closed: day.closed,
  closeMinute: day.closeMinute,
});

export const insightsViewOf = ({
  range,
  today,
  earliest,
  journal,
  texts,
  exportAvailable,
}: InsightsSource): InsightsView => {
  const byDate = new Map(journal.map((day) => [day.date, day]));
  const on = (date: JournalDate) => byDate.get(date) ?? blankDay(date);
  const dates = rangeDates(range);
  const drawn = range.kind === 'week' || range.kind === 'month';
  return {
    range,
    today,
    earliest,
    summary: summaryOf(dates.filter((date) => date <= today).map(on)),
    days: drawn ? dates.map((date) => sheetDayOf(on(date))) : [],
    ...findingsOf({ range, today, journal, words: wordIndexOf(texts) }),
    exportAvailable,
  };
};
