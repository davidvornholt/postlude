/**
 * Contract 4 of the personal-systems plan: a day measured under one metrics
 * version is not compared with a day measured under another, and a number that
 * was not measured is missing, never zero. So every finding that reads the
 * metrics takes them from the days measured under a single version, the latest
 * one the days hold. A day measured under an older one drops out until /wrap
 * measures it again.
 */

import { dayMinuteOf } from './insights-clock.ts';
import type { DayMetrics } from './schemas/day-metrics.ts';

/** The minutes /wrap estimates for one area of the screen time, such as code. */
export type AreaMinutes = {
  readonly id: string;
  readonly label: string;
  readonly minutes: number | null;
};

/**
 * The day metrics as the findings read them: the numbers, the areas, and the
 * first and last activity as times of the day instead of instants.
 */
export type DayMeasures = {
  readonly metricsVersion: number;
  readonly activeMinutes: number | null;
  readonly offComputerMinutes: number | null;
  readonly appointmentMinutes: number | null;
  readonly landedPrs: number | null;
  /** Mail sent from every mailbox, or null unless each one was read. */
  readonly sentMail: number | null;
  /** When the computer was first used, in minutes since 04:00 on the day. */
  readonly firstMinute: number | null;
  /** When it was last used. */
  readonly lastMinute: number | null;
  readonly areas: ReadonlyArray<AreaMinutes>;
};

/**
 * Mail sent from every mailbox on the day, or null unless each one was read.
 * A day that read no mailbox at all measured nothing, rather than zero mail.
 */
export const sentMailCount = (metrics: DayMetrics): number | null => {
  if (metrics.sentMails.length === 0) {
    return null;
  }
  let total = 0;
  for (const { count } of metrics.sentMails) {
    if (count === null) {
      return null;
    }
    total += count;
  }
  return total;
};

const minuteOf = (
  instant: string | null,
  metrics: DayMetrics,
  timeZone: string,
): number | null =>
  instant === null
    ? null
    : dayMinuteOf(new Date(instant), metrics.day, timeZone);

export const measuresOf = (
  metrics: DayMetrics,
  timeZone: string,
): DayMeasures => ({
  metricsVersion: metrics.metricsVersion,
  activeMinutes: metrics.activeMinutes,
  offComputerMinutes: metrics.offComputerMinutes,
  appointmentMinutes: metrics.appointmentMinutes,
  landedPrs: metrics.landedPrs,
  sentMail: sentMailCount(metrics),
  firstMinute: minuteOf(metrics.firstActivityAt, metrics, timeZone),
  lastMinute: minuteOf(metrics.lastActivityAt, metrics, timeZone),
  // Areas are estimates of the active time, so a day whose active time was
  // not measured has none to show.
  areas: metrics.activeMinutes === null ? [] : metrics.categories,
});

type Measured = { readonly metrics: DayMeasures | null };

/** The newest metrics version among the days, the one findings compare under. */
export const comparisonVersion = (
  days: ReadonlyArray<Measured>,
): number | undefined => {
  let newest: number | undefined;
  for (const { metrics } of days) {
    if (
      metrics !== null &&
      (newest === undefined || metrics.metricsVersion > newest)
    ) {
      newest = metrics.metricsVersion;
    }
  }
  return newest;
};

/** A day that holds metrics. */
export type MeasuredDay<Day extends Measured> = Day & {
  readonly metrics: DayMeasures;
};

/** The days measured under the newest version among them. */
export const comparableDays = <Day extends Measured>(
  days: ReadonlyArray<Day>,
): ReadonlyArray<MeasuredDay<Day>> => {
  const version = comparisonVersion(days);
  return days.filter(
    (day): day is MeasuredDay<Day> =>
      day.metrics !== null && day.metrics.metricsVersion === version,
  );
};
