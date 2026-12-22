/**
 * The tasks of a sample day's report, as /wrap draws them: a group for each
 * area with screen time, with a row for each task in it and a last row,
 * Other, for the area's time no task took. A task's row holds the user's own
 * time on it, the area's stretches of screen time dealt out to the area's
 * rows in turn, and, for a task agents worked on, a run from a prompt shortly
 * before the end of each stretch, as when the user writes a prompt in T3
 * Code, watches the agent begin and leaves it to it. Each row's total is its share of the area's time,
 * by its screen time, so an area's rows add up to it, and each row lists what
 * was in front in it over the day.
 * Every task and thread name in it is made up.
 */

import type {
  InFront,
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
/** The entries a list of what was in front names before it gives the rest as one. */
const namedInFront = 5;
const secondsPerMinute = 60;
const minuteMs = 60_000;
/** How long the user stays on a task after a prompt, in minutes, at most half of the stretch. */
const watchedMinutes = 12;

/** When the user wrote the prompt in a stretch, on a whole minute before its end. */
const promptIn = (start: number, end: number): number =>
  end -
  Math.min(watchedMinutes, Math.floor((end - start) / minuteMs / 2)) * minuteMs;

/** A stretch of the screen row as a task's row draws it: in the row's area, with what was in front. */
const ownTimeOf = (mark: TimelineMark): ReadonlyArray<TimelineMark> =>
  mark.kind === 'screen'
    ? [
        {
          kind: 'screen',
          start: mark.start,
          end: mark.end,
          minutes: mark.minutes,
          ...(mark.inFront === undefined ? {} : { inFront: mark.inFront }),
        },
      ]
    : [];

const frontKey = (front: InFront): string =>
  JSON.stringify({ ...front, seconds: 0 });

/** What was in front in a row's stretches, as /wrap lists it for the row: the longest first, and the rest as one. */
const rowInFrontOf = (
  marks: ReadonlyArray<TimelineMark>,
): ReadonlyArray<InFront> => {
  const byKey = new Map<string, InFront>();
  for (const mark of marks) {
    for (const front of mark.kind === 'screen' ? (mark.inFront ?? []) : []) {
      const key = frontKey(front);
      const seen = byKey.get(key);
      byKey.set(key, {
        ...front,
        seconds: (seen?.seconds ?? 0) + front.seconds,
      });
    }
  }
  const fronts = [...byKey.values()].sort((a, b) => b.seconds - a.seconds);
  if (fronts.length <= namedInFront + 1) {
    return fronts;
  }
  const rest = fronts.slice(namedInFront);
  return [
    ...fronts.slice(0, namedInFront),
    {
      kind: 'more',
      count: rest.length,
      seconds: rest.reduce((sum, front) => sum + front.seconds, 0),
    },
  ];
};

const minutesOf = (marks: ReadonlyArray<TimelineMark>): number =>
  marks.reduce(
    (sum, mark) => sum + (mark.kind === 'screen' ? mark.minutes : 0),
    0,
  );

/**
 * What was in front in a row, its seconds scaled to add up to the row's
 * total where it has one, as /wrap's do, since a sample row's total is its
 * share of the area's minutes rather than its stretches' sum.
 */
const scaledTo = (
  minutes: number | undefined,
  fronts: ReadonlyArray<InFront>,
): ReadonlyArray<InFront> => {
  const sum = fronts.reduce((total, front) => total + front.seconds, 0);
  return minutes === undefined || minutes === 0 || sum === 0
    ? fronts
    : fronts.map((front) => ({
        ...front,
        seconds: Math.max(
          1,
          Math.round((front.seconds * minutes * secondsPerMinute) / sum),
        ),
      }));
};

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
 * Makes the day's `run`th run of an agent, in `thread`, from a prompt at
 * `start`, ending by `until`, where the user comes back to the task.
 */
export type SampleRunOf = (
  thread: string,
  start: number,
  until: number | undefined,
  run: number,
) => ReadonlyArray<TimelineMark>;

/** A run from the last minutes of each of a task's stretches, in its threads in turn, the user's next stretch on it ending the run at the latest. */
const agentMarksOf = (
  threads: ReadonlyArray<string>,
  own: ReadonlyArray<TimelineMark>,
  runOf: SampleRunOf,
  nextRun: () => number,
): ReadonlyArray<TimelineMark> =>
  own.flatMap((stretch, index) => {
    const next = own[index + 1];
    const thread = threads[index % threads.length];
    return stretch.kind === 'screen' && thread !== undefined
      ? runOf(
          thread,
          promptIn(Date.parse(stretch.start), Date.parse(stretch.end)),
          next?.kind === 'screen' ? Date.parse(next.start) : undefined,
          nextRun(),
        )
      : [];
  });

/** A group for each area with screen time, in the areas' order. */
export const taskGroupsOf = (
  areas: ReadonlyArray<SampleArea>,
  screen: TimelineRow,
  runOf: SampleRunOf,
): ReadonlyArray<TimelineGroup> => {
  let run = 0;
  const nextRun = () => {
    run += 1;
    return run - 1;
  };
  return areas.flatMap((area) => {
    const tasks = sampleTasks.filter((task) => task.area === area.id);
    const stretches = screen.marks.filter(
      (mark) => mark.kind === 'screen' && mark.area === area.label,
    );
    const ownTime = (row: number) =>
      stretches
        .filter((_, index) => index % (tasks.length + 1) === row)
        .flatMap(ownTimeOf);
    const rows: ReadonlyArray<Omit<TimelineRow, 'area'>> = [
      ...tasks.map((task, index) => {
        const own = ownTime(index);
        return {
          label: task.label,
          ...(task.threads.length === 0
            ? {}
            : { note: task.threads.join('; ') }),
          marks: [...own, ...agentMarksOf(task.threads, own, runOf, nextRun)],
        };
      }),
      { label: otherRow, rest: true as const, marks: ownTime(tasks.length) },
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
              const inFront = scaledTo(
                rows.length > 1 ? minutes : undefined,
                rowInFrontOf(row.marks),
              );
              return {
                ...row,
                area: area.label,
                ...(inFront.length === 0 ? {} : { inFront }),
                ...(rows.length > 1 && minutes > 0
                  ? { total: { minutes } }
                  : {}),
              };
            }),
          },
        ];
  });
};
