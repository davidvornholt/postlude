/**
 * What a task's row, or all the rows of an area, add up to: the time agents
 * worked, how much of it passed while the user wasn't on the work, and the
 * prompts.
 *
 * Agent time is the time at least one agent was running, so agents that ran
 * side by side count once, as in the report's own agent time. The user's time
 * is their stretches as the drawing shows them, which join switches away of
 * under two minutes, and those too short to draw.
 */

import type { DrawnRow } from './day-report-timeline-rows.ts';
import type { TimelineMark } from './schemas/day-report-timeline.ts';

const millisecondsPerMinute = 60_000;

type Interval = { readonly start: number; readonly end: number };

export type AgentWork = {
  readonly minutes: number;
  /** The part of `minutes` in which the user had no stretch on the work. */
  readonly withoutYouMinutes: number;
  readonly prompts: number;
  readonly phonePrompts: number;
};

/** Intervals in order, joined where they overlap or meet. */
const joined = (
  intervals: ReadonlyArray<Interval>,
): ReadonlyArray<Interval> => {
  const result: Array<Interval> = [];
  for (const next of [...intervals].sort((a, b) => a.start - b.start)) {
    const last = result.at(-1);
    if (last === undefined || next.start > last.end) {
      result.push(next);
    } else if (next.end > last.end) {
      result[result.length - 1] = { start: last.start, end: next.end };
    }
  }
  return result;
};

const lengthOf = (intervals: ReadonlyArray<Interval>): number =>
  intervals.reduce((sum, { start, end }) => sum + end - start, 0);

/** Where two lists of joined intervals overlap. */
const sharedLengthOf = (
  a: ReadonlyArray<Interval>,
  b: ReadonlyArray<Interval>,
): number =>
  a.reduce(
    (sum, one) =>
      sum +
      b.reduce(
        (shared, other) =>
          shared +
          Math.max(
            0,
            Math.min(one.end, other.end) - Math.max(one.start, other.start),
          ),
        0,
      ),
    0,
  );

/** Every mark of the rows, with those too short to draw. */
export const marksOf = (
  rows: ReadonlyArray<DrawnRow>,
): ReadonlyArray<TimelineMark> =>
  rows.flatMap((row) => [...row.marks, ...(row.blips ?? [])]);

/** The agents' work in rows, or nothing where no agent ran and no prompt was sent. */
export const agentWorkOf = (
  rows: ReadonlyArray<DrawnRow>,
): AgentWork | undefined => {
  const marks = marksOf(rows);
  const spansOf = (kind: 'run' | 'screen') =>
    joined(
      marks.flatMap((mark) =>
        mark.kind === kind
          ? [{ start: Date.parse(mark.start), end: Date.parse(mark.end) }]
          : [],
      ),
    );
  const prompts = marks.flatMap((mark) =>
    mark.kind === 'prompt' ? [mark] : [],
  );
  const runs = spansOf('run');
  if (runs.length === 0 && prompts.length === 0) {
    return;
  }
  const ran = lengthOf(runs);
  return {
    minutes: Math.round(ran / millisecondsPerMinute),
    withoutYouMinutes: Math.round(
      (ran - sharedLengthOf(runs, spansOf('screen'))) / millisecondsPerMinute,
    ),
    prompts: prompts.length,
    phonePrompts: prompts.filter(({ fromPhone }) => fromPhone === true).length,
  };
};
