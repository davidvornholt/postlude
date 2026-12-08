/**
 * The tasks of a sample day's report, as /wrap draws them: a group for each
 * area with screen time, with a row for each task in it and a last row,
 * Other, for the area's time no task took. A task's row holds the user's own
 * time on it, the area's stretches of screen time dealt out to the area's
 * rows in turn, and the runs and prompts of the threads agents worked on for
 * it. Each row's total is its share of the area's time, by its screen time,
 * so an area's rows add up to it.
 * Every task and thread name in it is made up.
 */

import type {
  TimelineGroup,
  TimelineMark,
  TimelineRow,
} from '../schemas/day-report-timeline.ts';
import type { SampleArea } from './sample-report-screen.ts';

/** A sample day's tasks, the area of the day's metrics each is in, and the threads agents worked on for it. */
const sampleTasks = [
  {
    label: 'Draw the report natively',
    area: 'code',
    threads: ['Native timeline', 'Timeline cards'],
  },
  { label: 'Review the parser change', area: 'code', threads: [] },
  {
    label: 'Write up the release notes',
    area: 'writing',
    threads: ['Release notes', 'Changelog'],
  },
  { label: 'Plan the garden', area: 'writing', threads: [] },
  { label: 'Weekly planning', area: 'meetings', threads: [] },
  { label: 'Answer the team', area: 'mail', threads: [] },
  {
    label: 'Read up on the axis',
    area: 'reading',
    threads: ['Axis research'],
  },
] as const;

const otherRow = 'Other';

/** A stretch of the screen row as a task's row draws it: in the row's area, with its apps and windows. */
const ownTimeOf = (mark: TimelineMark): ReadonlyArray<TimelineMark> =>
  mark.kind === 'screen'
    ? [
        {
          kind: 'screen',
          start: mark.start,
          end: mark.end,
          minutes: mark.minutes,
          ...(mark.apps === undefined ? {} : { apps: mark.apps }),
          ...(mark.windows === undefined ? {} : { windows: mark.windows }),
        },
      ]
    : [];

const minutesOf = (marks: ReadonlyArray<TimelineMark>): number =>
  marks.reduce(
    (sum, mark) => sum + (mark.kind === 'screen' ? mark.minutes : 0),
    0,
  );

/**
 * An area's minutes split between its rows by their screen time, the largest
 * remainders taking a minute more, so the rows add up to the area's time as
 * /wrap's do.
 */
const shareOut = (
  minutes: number,
  weights: ReadonlyArray<number>,
): ReadonlyArray<number> => {
  const sum = weights.reduce((total, weight) => total + weight, 0);
  if (sum === 0) {
    return weights.map(() => 0);
  }
  const exact = weights.map((weight) => (minutes * weight) / sum);
  const left =
    minutes - exact.reduce((total, share) => total + Math.floor(share), 0);
  const takesMore = new Set(
    exact
      .map((share, index) => ({ index, rest: share - Math.floor(share) }))
      .sort((a, b) => b.rest - a.rest || a.index - b.index)
      .slice(0, left)
      .map(({ index }) => index),
  );
  return exact.map(
    (share, index) => Math.floor(share) + (takesMore.has(index) ? 1 : 0),
  );
};

/**
 * The runs and prompts of each task's threads, by the task's place.
 * `runsOf` gives a thread's by its place among the day's threads, counted in
 * the areas the day has.
 */
export const sampleTaskRunsOf = (
  areas: ReadonlyArray<SampleArea>,
  runsOf: (thread: number) => ReadonlyArray<TimelineMark>,
): ReadonlyArray<ReadonlyArray<TimelineMark>> => {
  let thread = 0;
  return sampleTasks.map((task) =>
    areas.some(({ id }) => id === task.area)
      ? task.threads.flatMap(() => {
          thread += 1;
          return runsOf(thread - 1);
        })
      : [],
  );
};

/**
 * A group for each area with screen time or a task with agents' work, in the
 * areas' order, with the tasks' runs from `sampleTaskRunsOf`.
 */
export const taskGroupsOf = (
  areas: ReadonlyArray<SampleArea>,
  screen: TimelineRow,
  runs: ReadonlyArray<ReadonlyArray<TimelineMark>>,
): ReadonlyArray<TimelineGroup> =>
  areas.flatMap((area) => {
    const tasks = sampleTasks.flatMap((task, index) =>
      task.area === area.id ? [{ ...task, runs: runs[index] ?? [] }] : [],
    );
    const stretches = screen.marks.filter(
      (mark) => mark.kind === 'screen' && mark.area === area.label,
    );
    const ownTime = (row: number) =>
      stretches
        .filter((_, index) => index % (tasks.length + 1) === row)
        .flatMap(ownTimeOf);
    const rows: ReadonlyArray<Omit<TimelineRow, 'area'>> = [
      ...tasks.map((task, index) => ({
        label: task.label,
        ...(task.threads.length === 0 ? {} : { note: task.threads.join('; ') }),
        marks: [...ownTime(index), ...task.runs],
      })),
      { label: otherRow, marks: ownTime(tasks.length) },
    ].filter((row) => row.marks.length > 0);
    const totals = shareOut(
      area.minutes,
      rows.map((row) => minutesOf(row.marks)),
    );
    return rows.length === 0
      ? []
      : [
          {
            title: area.label,
            rows: rows.map((row, index) => {
              const minutes = totals[index] ?? 0;
              return {
                ...row,
                area: area.label,
                ...(rows.length > 1 && minutes > 0
                  ? { total: { minutes } }
                  : {}),
              };
            }),
          },
        ];
  });
