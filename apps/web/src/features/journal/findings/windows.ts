/**
 * Days turned into the windows a finding's picture draws.
 *
 * A window's light takes its colour from the energy the day was rated at and
 * its height from whatever the picture measures. Heights snap to
 * `fillSteps` steps, because a window a few pixels high cannot show more, and
 * a day with any value at all keeps one step so it never reads as dark.
 */

import { dayWords } from '../activity.ts';
import type { InsightsDay } from '../insights-view.ts';
import { type JournalDate, parseJournalDate } from '../journal-day.ts';
import { journalCountLabel, journalMonthLabel } from '../journal-labels.ts';
import type { Energy } from '../schemas/day-rating.ts';
import { litSlats, windowSlats } from '../window-light.ts';
import {
  fillSteps,
  type LightCode,
  type NamedDay,
  type WindowRow,
} from './finding.ts';
import { quantile } from './stats.ts';

const lightByEnergy: Readonly<Record<Energy, LightCode>> = {
  drained: 'l',
  okay: 'm',
  fresh: 'h',
};

export const lightOf = (energy: Energy | null): LightCode =>
  energy === null ? 'n' : lightByEnergy[energy];

const fillRadix = 36;

/** One character for a height from 0 to 1. */
const fillOf = (height: number): string => {
  if (!(height > 0)) {
    return '0';
  }
  const steps = Math.round(Math.min(1, height) * fillSteps);
  return Math.max(1, steps).toString(fillRadix);
};

type Lit = Pick<InsightsDay, 'energy'>;

export type RowSpec<Day extends Lit> = {
  readonly label: string;
  readonly value: string;
  readonly days: ReadonlyArray<Day>;
  /** What one window is, when it is not simply a day: "morning". */
  readonly unit?: string;
};

/**
 * One row of windows. `height` gives each day's light from 0 to 1. The
 * tallest stand first unless the days are a stretch of time, which keeps its
 * order.
 */
export const windowRow = <Day extends Lit>(
  { label, value, days, unit = 'day' }: RowSpec<Day>,
  height: (day: Day) => number,
  order: 'tallest' | 'dated' = 'tallest',
): WindowRow => {
  const lit = days.map((day) => ({ day, height: height(day) }));
  if (order === 'tallest') {
    lit.sort((first, second) => second.height - first.height);
  }
  return {
    label,
    count: journalCountLabel(days.length, unit),
    value,
    lights: lit.map(({ day }) => lightOf(day.energy)).join(''),
    fills: lit.map((item) => fillOf(item.height)).join(''),
  };
};

/** Nearly the largest value, so one extreme day does not flatten the rest. */
const topShare = 0.95;

/**
 * A height for each day as its value against nearly the largest across every
 * row of the picture, so the rows share one scale. Where nearly every value is
 * zero, the largest sets the scale instead, so a day with a value stays lit.
 */
export const heightBy = <Day>(
  days: ReadonlyArray<Day>,
  measure: (day: Day) => number | null,
): ((day: Day) => number) => {
  const values = days.flatMap((day) => {
    const value = measure(day);
    return value === null ? [] : [value];
  });
  const nearlyTop = quantile(values, topShare);
  const top = nearlyTop > 0 ? nearlyTop : Math.max(0, ...values);
  return (day) => {
    const value = measure(day);
    if (value === null || top <= 0) {
      return 0;
    }
    return value / top;
  };
};

/** The height a day's words light, on the scale every day window uses. */
export const wordHeight = (day: InsightsDay): number =>
  litSlats(dayWords(day)) / windowSlats;

/** Full where the day shows what the picture counts, dark where it does not. */
export const litWhere =
  <Day>(hit: (day: Day) => boolean) =>
  (day: Day): number =>
    hit(day) ? 1 : 0;

const monthAbbreviationLength = 3;

/** "Jun 12", or "Jun 12, 2025" where the range does not say the year. */
export const shortDate = (date: JournalDate, withYear: boolean): string => {
  const { year, month, day } = parseJournalDate(date);
  const opening = `${journalMonthLabel(month).slice(0, monthAbbreviationLength)} ${day}`;
  return withYear ? `${opening}, ${year}` : opening;
};

export const namedDay = (
  day: InsightsDay,
  note: string,
  withYear: boolean,
): NamedDay => ({
  date: day.date,
  label: shortDate(day.date, withYear),
  note,
  light: lightOf(day.energy),
  slats: litSlats(dayWords(day)),
});
