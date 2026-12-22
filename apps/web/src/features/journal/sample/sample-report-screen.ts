/**
 * The screen time of a sample day's report, as /wrap draws it: one row of
 * stretches that follow one another through the day, each in its area, with
 * a few short ones in no area between them, and what was in front in each.
 * Every app, window title and thread name in it is made up.
 */

import { isoInstantAt } from '../day-report-format.ts';
import type {
  InFront,
  TimelineMark,
  TimelineRow,
} from '../schemas/day-report-timeline.ts';
import type { SampleSpan } from './sample-report-timeline.ts';

const minuteMs = 60_000;
const secondsPerMinute = 60;

/** An area of a sample day, with the minutes spent in it on screen. */
export type SampleArea = {
  readonly id: string;
  readonly label: string;
  readonly minutes: number;
};

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

/** What was in front, without its time. */
type Front = DistributiveOmit<Exclude<InFront, { kind: 'more' }>, 'seconds'>;

const window = (app: string, title: string): Front => ({
  kind: 'window',
  app,
  title,
});

/** What was in front in a made-up area, the first in front longest. */
const frontsByArea: Readonly<Record<string, ReadonlyArray<Front>>> = {
  code: [
    { kind: 'thread', name: 'Native timeline' },
    window('Editor', 'report.ts'),
    window('Terminal', 'Build'),
    window('Browser', 'Pull request'),
  ],
  writing: [
    window('Notes', 'Garden plan'),
    window('Browser', 'Thesaurus'),
    { kind: 'unrecorded' },
  ],
  meetings: [
    window('Video calls', 'Weekly planning'),
    window('Calendar', 'This week'),
  ],
  mail: [window('Mail', 'Inbox'), window('Chat', 'Team'), { kind: 'thread' }],
  reading: [window('Reader', 'Field guide'), window('Browser', 'Wiki')],
};
const noAreaFronts: ReadonlyArray<Front> = [
  window('Settings', 'Displays'),
  window('Browser', 'Start page'),
];

const stretchesPerArea = 4;
/** Two short stretches in no area, after these places among the areas' stretches. */
const noAreaStretches = [
  { after: 2, minutes: 6 },
  { after: 6, minutes: 12 },
] as const;
/** A day with less screen time than this has none in no area. */
const leastMinutesForNoArea = 60;
/** The project a made-up coding stretch went to. */
const codeProject = 'postlude';
/** The least share of the even gap between two stretches, so none touch by chance. */
const leastGapShare = 0.5;

/** What was in front in a stretch, as its seconds split between them, the first taking what rounding down leaves. */
const inFrontOf = (
  fronts: ReadonlyArray<Front>,
  minutes: number,
): ReadonlyArray<InFront> => {
  const seconds = minutes * secondsPerMinute;
  const share = Math.floor(seconds / fronts.length);
  return fronts.map(
    (front, index): InFront => ({
      ...front,
      seconds: index === 0 ? seconds - share * (fronts.length - 1) : share,
    }),
  );
};

/** A stretch of screen time before it has a place in the day. */
type Stretch = {
  readonly area: SampleArea | undefined;
  readonly minutes: number;
  readonly fronts: ReadonlyArray<Front>;
};

/** Each area's whole minutes of `minutes`, by its share; the largest takes what rounding down leaves. */
const minutesByArea = (
  areas: ReadonlyArray<SampleArea>,
  minutes: number,
): ReadonlyArray<number> => {
  const spent = areas.reduce((sum, area) => sum + area.minutes, 0);
  const shares = areas.map((area) =>
    Math.floor((minutes * area.minutes) / Math.max(1, spent)),
  );
  const largest = areas.reduce(
    (best, area, index) =>
      area.minutes > (areas[best]?.minutes ?? 0) ? index : best,
    0,
  );
  const left = minutes - shares.reduce((sum, share) => sum + share, 0);
  return shares.map((share, index) =>
    index === largest ? share + left : share,
  );
};

/** `minutes` in `count` stretches at most, none shorter than a minute, the first taking what rounding down leaves. */
const splitOf = (minutes: number, count: number): ReadonlyArray<number> => {
  const parts = Math.min(count, minutes);
  const each = Math.floor(minutes / Math.max(1, parts));
  return Array.from({ length: parts }, (_, index) =>
    index === 0 ? minutes - each * (parts - 1) : each,
  );
};

/**
 * The areas' stretches taken in turns, with two short ones in no area among
 * them on a day with enough screen time, that add up to the day's minutes on
 * screen exactly.
 */
const stretchesOf = (
  areas: ReadonlyArray<SampleArea>,
  screenMinutes: number,
): ReadonlyArray<Stretch> => {
  const noArea =
    screenMinutes >= leastMinutesForNoArea
      ? noAreaStretches.reduce((sum, { minutes }) => sum + minutes, 0)
      : 0;
  const splits = minutesByArea(areas, screenMinutes - noArea).map((minutes) =>
    splitOf(minutes, stretchesPerArea),
  );
  const inTurns = Array.from({ length: stretchesPerArea }, (_, turn) =>
    areas.flatMap((area, index) => {
      const minutes = splits[index]?.[turn];
      const fronts = frontsByArea[area.id] ?? noAreaFronts;
      return minutes === undefined
        ? []
        : [
            {
              area,
              minutes,
              fronts: fronts.slice(0, 1 + (turn % fronts.length)),
            },
          ];
    }),
  ).flat();
  const last = inTurns.length - 1;
  return inTurns.flatMap((stretch, index) => [
    stretch,
    ...(noArea === 0 ? [] : noAreaStretches)
      .filter(({ after }) => Math.min(after, last) === index)
      .map(({ minutes }) => ({
        area: undefined,
        minutes,
        fronts: noAreaFronts,
      })),
  ]);
};

/** A stretch's screen-time mark. */
const markOf = (stretch: Stretch, start: string, end: string): TimelineMark => {
  const { area, minutes } = stretch;
  return {
    kind: 'screen',
    ...(area === undefined ? {} : { area: area.label }),
    start,
    end,
    minutes,
    inFront: inFrontOf(stretch.fronts, minutes).filter(
      (front) => front.seconds > 0,
    ),
    ...(area?.id === 'code' ? { projects: [codeProject] } : {}),
  };
};

const minutesOf = (marks: ReadonlyArray<TimelineMark>): number =>
  marks.reduce(
    (sum, mark) =>
      sum +
      ('minutes' in mark && mark.minutes !== undefined ? mark.minutes : 0),
    0,
  );

/**
 * The day's minutes on screen in one row, its stretches one after another
 * with gaps of a varied length between them.
 */
export const screenRowOf = (
  span: SampleSpan,
  areas: ReadonlyArray<SampleArea>,
  screenMinutes: number,
): TimelineRow => {
  const stretches = stretchesOf(areas, screenMinutes);
  const onScreen = stretches.reduce((sum, { minutes }) => sum + minutes, 0);
  const dayMinutes = Math.floor((span.end - span.start) / minuteMs);
  const scale = Math.min(1, dayMinutes / Math.max(1, onScreen));
  const weights = Array.from(
    { length: stretches.length + 1 },
    () => leastGapShare + span.random(),
  );
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const room = Math.max(0, dayMinutes - Math.ceil(onScreen * scale));
  const at = (ms: number) => isoInstantAt(ms, span.offsetMinutes);

  let cursor = span.start;
  const marks = stretches.map((stretch, index) => {
    const gap = Math.floor((room * (weights[index] ?? 0)) / weightSum);
    const minutes = Math.max(1, Math.floor(stretch.minutes * scale));
    const start = cursor + gap * minuteMs;
    cursor = start + minutes * minuteMs;
    return markOf({ ...stretch, minutes }, at(start), at(cursor));
  });
  return { label: 'Screen time', total: { minutes: minutesOf(marks) }, marks };
};
