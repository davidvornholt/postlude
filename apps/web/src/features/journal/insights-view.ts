/**
 * A range of days as Insights reads them.
 *
 * `InsightsDay` is one day as the server knows it: how much was written, how
 * the day was rated, when it was closed and what /wrap measured. The findings
 * are worked out from those on the server, so `InsightsView`, which is what
 * travels to the browser, holds the answers and only the few days the page
 * draws one by one. Nothing that was written leaves the server except the
 * single words a finding names.
 */

import type { DayMeasures } from './day-measures.ts';
import type { Finding, FindingId } from './findings/finding.ts';
import type { InsightsRange } from './insights-range.ts';
import type { JournalDate } from './journal-day.ts';
import type { Energy, Progress, RepeatDay } from './schemas/day-rating.ts';

export type InsightsDay = {
  readonly date: JournalDate;
  readonly journalWords: number;
  readonly scriptureWords: number;
  /** Whether the morning noted a passage or a topic. */
  readonly hasScripture: boolean;
  /** The book of the morning's passage, by its canonical English name. */
  readonly scriptureBook: string | null;
  readonly energy: Energy | null;
  readonly progress: Progress | null;
  readonly repeatDay: RepeatDay | null;
  readonly closed: boolean;
  /**
   * When the day was closed, in minutes since it began at 04:00
   * (`insights-clock.ts`). Null while it is open, and when it was closed on a
   * later day, which says nothing about its evening.
   */
  readonly closeMinute: number | null;
  /** When the evening's entry was begun, if that was on the day itself. */
  readonly writeMinute: number | null;
  /** When the morning's notes were begun, if that was on the day itself. */
  readonly morningMinute: number | null;
  /** Null when /wrap stored no report for the day. */
  readonly metrics: DayMeasures | null;
};

/** A day of the range as the page draws it: its window and what stands under it. */
export type SheetDay = Pick<
  InsightsDay,
  | 'date'
  | 'journalWords'
  | 'scriptureWords'
  | 'energy'
  | 'progress'
  | 'repeatDay'
  | 'closed'
  | 'closeMinute'
>;

/** The range in a few numbers, for the sentence that opens the page. */
export type RangeSummary = {
  /** Days of the range that have begun. */
  readonly elapsed: number;
  readonly written: number;
  readonly words: number;
  readonly energy: Readonly<Record<Energy, number>>;
  /** Written days that carry no energy rating. */
  readonly unrated: number;
};

export type InsightsView = {
  readonly range: InsightsRange;
  /** The server's journal day, so the days after it read as still to come. */
  readonly today: JournalDate;
  /** The first day with writing, a rating or a report, or undefined before any. */
  readonly earliest: JournalDate | undefined;
  readonly summary: RangeSummary;
  /**
   * Every day of a week or a month, in order, whether or not anything is
   * stored. Empty for a year and for all time, whose days the calendar draws.
   */
  readonly days: ReadonlyArray<SheetDay>;
  /** Every question the range can be asked, in the order the page lists them. */
  readonly findings: ReadonlyArray<Finding>;
  /** The findings that stand out, strongest first, three at most. */
  readonly standouts: ReadonlyArray<FindingId>;
  /** Stored source exists even when no day shows any writing. */
  readonly exportAvailable: boolean;
};
