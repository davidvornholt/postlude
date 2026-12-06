/**
 * The picture of a range's evenings: every closed day a small window, stacked
 * in the quarter of an hour in which the day was closed.
 */

import { dayMinuteAt, minutesPerDay } from '../insights-clock.ts';
import type { Closed } from './context.ts';
import type { LightCode, Picture } from './finding.ts';
import { median } from './stats.ts';
import { lightOf } from './windows.ts';

export const quarter = 15;
const hour = 60;
const earliestHour = 18;

/** The axis never starts before this, however early one day was closed. */
const earliestShown = dayMinuteAt(earliestHour);

/** The tallest stack the picture draws before one window stands for more days. */
const tallestStack = 14;

/** Drained days stand at the sill, then okay, fresh and the days not rated. */
const lightOrder: Readonly<Record<LightCode, number>> = {
  l: 0,
  m: 1,
  h: 2,
  n: 3,
};

type NightAxis = {
  /** The first and the last minute the axis shows, both on a full hour. */
  readonly from: number;
  readonly to: number;
};

const nightAxisOf = (days: ReadonlyArray<Closed>): NightAxis => {
  const minutes = days.map((day) => day.closeMinute);
  const first = Math.max(earliestShown, Math.min(...minutes));
  const last = Math.max(first, ...minutes);
  const from = Math.floor(first / hour) * hour;
  return {
    from,
    to: Math.min(
      minutesPerDay,
      Math.max(from + hour, (Math.floor(last / hour) + 1) * hour),
    ),
  };
};

/** Every `per`-th window of a stack, so its mix of lights stays what it was. */
const thinned = (lights: ReadonlyArray<LightCode>, per: number): string => {
  if (lights.length === 0) {
    return '';
  }
  const shown = Math.max(1, Math.round(lights.length / per));
  return Array.from(
    { length: shown },
    (_, index) =>
      lights[Math.floor(((index + 1 / 2) * lights.length) / shown)] ?? 'n',
  ).join('');
};

/** The start of the quarter most days were closed in, the earliest of a tie. */
const busiestQuarter = (days: ReadonlyArray<Closed>): number => {
  const counts = new Map<number, number>();
  for (const day of days) {
    const start = Math.floor(day.closeMinute / quarter) * quarter;
    counts.set(start, (counts.get(start) ?? 0) + 1);
  }
  let busiest = 0;
  let most = 0;
  for (const [start, count] of counts) {
    if (count > most || (count === most && start < busiest)) {
      busiest = start;
      most = count;
    }
  }
  return busiest;
};

/** Requires at least one closed day. */
export const nightPictureOf = (days: ReadonlyArray<Closed>): Picture => {
  const { from, to } = nightAxisOf(days);
  const count = (to - from) / quarter;
  const stacks: Array<Array<LightCode>> = Array.from(
    { length: count },
    () => [],
  );
  for (const day of days) {
    const column = Math.min(
      count - 1,
      Math.max(0, Math.floor((day.closeMinute - from) / quarter)),
    );
    stacks[column]?.push(lightOf(day.energy));
  }
  const tallest = Math.max(...stacks.map((stack) => stack.length));
  const per = Math.max(1, Math.ceil(tallest / tallestStack));
  return {
    kind: 'night',
    from,
    columns: stacks.map((stack) =>
      thinned(
        stack.sort((first, second) => lightOrder[first] - lightOrder[second]),
        per,
      ),
    ),
    per,
    usual: median(days.map((day) => day.closeMinute)),
    busiest: busiestQuarter(days),
  };
};
