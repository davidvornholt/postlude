/**
 * One stored day as Insights reads it, put together from the day's overview
 * (ratings, closing, day metrics) and its entry summary (words, first use).
 *
 * The instants become times of the day here, against the journal's zone, so
 * nothing after this needs a time zone.
 */

import { measuresOf } from './day-measures.ts';
import { dayMinuteOf } from './insights-clock.ts';
import type { InsightsDay } from './insights-view.ts';
import type { DayOverview } from './schemas/day-overview.ts';
import type { EntrySummary } from './schemas/entry-summary.ts';

export const insightsDayOf = (
  overview: DayOverview,
  summary: EntrySummary | undefined,
  timeZone: string,
): InsightsDay => {
  const minuteOf = (instant: Date | null | undefined): number | null =>
    instant === null || instant === undefined
      ? null
      : dayMinuteOf(instant, overview.date, timeZone);
  return {
    date: overview.date,
    // The summary holds only days with something to show, so a day without
    // one counts nothing even if a cleared row is still stored for it.
    journalWords: summary?.journalWordCount ?? 0,
    scriptureWords: summary?.scriptureWordCount ?? 0,
    hasScripture: summary?.hasScripture ?? false,
    scriptureBook: summary?.scriptureBook ?? null,
    energy: overview.rating.energy,
    progress: overview.rating.progress,
    repeatDay: overview.rating.repeatDay,
    closed: overview.closedAt !== null,
    closeMinute: minuteOf(overview.closedAt),
    writeMinute: minuteOf(summary?.journalFirstUsedAt),
    morningMinute: minuteOf(summary?.scriptureFirstUsedAt),
    metrics:
      overview.dayMetrics === null
        ? null
        : measuresOf(overview.dayMetrics, timeZone),
  };
};
