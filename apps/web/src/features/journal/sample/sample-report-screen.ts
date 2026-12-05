/**
 * The screen time of a sample day's report, as /wrap draws it: one row of
 * stretches that follow one another through the day, each in its area, with
 * a few short ones in no area between them, and a row of the focus blocks
 * among them. Every app and window title in it is made up. A stretch counts
 * as focus by the activity summary's rule when it is long enough, since a
 * sample stretch has no breaks.
 */

import { isoInstantAt } from '../day-report-format.ts';
import type {
  TimelineMark,
  TimelineRow,
} from '../schemas/day-report-timeline.ts';
import type { SampleSpan } from './sample-report-timeline.ts';

const minuteMs = 60_000;

/** An area of a sample day, with the minutes spent in it on screen. */
export type SampleArea = {
  readonly id: string;
  readonly label: string;
  readonly minutes: number;
};

/** The apps a made-up area was spent in, and the title of a window in each. */
const appsByArea: Readonly<
  Record<string, ReadonlyArray<readonly [string, string]>>
> = {
  code: [
    ['Editor', 'report.ts - Editor'],
    ['Terminal', 'Build - Terminal'],
    ['Browser', 'Pull request - Browser'],
  ],
  writing: [
    ['Notes', 'Garden plan - Notes'],
    ['Browser', 'Thesaurus - Browser'],
  ],
  meetings: [
    ['Video calls', 'Weekly planning - Video calls'],
    ['Calendar', 'This week - Calendar'],
  ],
  mail: [
    ['Mail', 'Inbox - Mail'],
    ['Chat', 'Team - Chat'],
  ],
  reading: [
    ['Reader', 'Field guide - Reader'],
    ['Browser', 'Wiki - Browser'],
  ],
};
const noAreaApps: ReadonlyArray<readonly [string, string]> = [
  ['Settings', 'Displays - Settings'],
  ['Browser', 'Start page - Browser'],
];

const stretchesPerArea = 4;
/** Two short stretches in no area, after these places among the areas' stretches. */
const noAreaStretches = [
  { after: 2, minutes: 6 },
  { after: 6, minutes: 12 },
] as const;
/** A day with less screen time than this has none in no area. */
const leastMinutesForNoArea = 60;
/** The summary's focus rule: a block needs this much time at the computer. */
const focusNeedsMinutes = 25;
/** The project a made-up coding stretch went to. */
const codeProject = 'postlude';
/** The least share of the even gap between two stretches, so none touch by chance. */
const leastGapShare = 0.5;

/** A stretch's apps, the first used most, as its minutes split between them. */
const appsOf = (
  apps: ReadonlyArray<readonly [string, string]>,
  minutes: number,
): ReadonlyArray<readonly [string, string, number]> => {
  const share = Math.floor(minutes / apps.length);
  return apps.map(([name, title], index) => [
    name,
    title,
    index === 0 ? minutes - share * (apps.length - 1) : share,
  ]);
};

/** A stretch of screen time before it has a place in the day. */
type Stretch = {
  readonly area: SampleArea | undefined;
  readonly minutes: number;
  readonly apps: ReadonlyArray<readonly [string, string]>;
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
      const apps = appsByArea[area.id] ?? noAreaApps;
      return minutes === undefined
        ? []
        : [{ area, minutes, apps: apps.slice(0, 1 + (turn % apps.length)) }];
    }),
  ).flat();
  const last = inTurns.length - 1;
  return inTurns.flatMap((stretch, index) => [
    stretch,
    ...(noArea === 0 ? [] : noAreaStretches)
      .filter(({ after }) => Math.min(after, last) === index)
      .map(({ minutes }) => ({ area: undefined, minutes, apps: noAreaApps })),
  ]);
};

const focusOf = (stretch: Stretch, start: string, end: string) => {
  if (stretch.area === undefined) {
    return { status: 'noArea' as const };
  }
  const { minutes } = stretch;
  return minutes >= focusNeedsMinutes
    ? { status: 'counted' as const, start, end, minutes }
    : { status: 'short' as const, minutes, needs: focusNeedsMinutes };
};

/** A stretch's screen-time mark, and its focus block where it counted as focus. */
const marksOf = (
  stretch: Stretch,
  start: string,
  end: string,
  focusMeasured: boolean,
): {
  readonly screen: TimelineMark;
  readonly focus: TimelineMark | undefined;
} => {
  const { area, minutes } = stretch;
  const used = appsOf(stretch.apps, minutes).filter(([, , share]) => share > 0);
  const focus = focusOf(stretch, start, end);
  return {
    screen: {
      kind: 'screen',
      ...(area === undefined ? {} : { area: area.label }),
      start,
      end,
      minutes,
      apps: used.map(([name, , share]) => ({ name, minutes: share })),
      windows: used.map(([, title]) => title),
      ...(area?.id === 'code' ? { projects: [codeProject] } : {}),
      ...(focusMeasured ? { focus } : {}),
    },
    focus:
      focusMeasured && area !== undefined && focus.status === 'counted'
        ? { kind: 'focus', area: area.label, start, end, minutes }
        : undefined,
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
 * with gaps of a varied length between them, and its focus blocks in a row
 * of their own where focus was measured and some stretch counted. The focus
 * row gives no total, since the day's focus minutes come from the metrics,
 * not from these made-up stretches.
 */
export const screenRowsOf = (
  span: SampleSpan,
  areas: ReadonlyArray<SampleArea>,
  screenMinutes: number,
  focusMeasured: boolean,
): ReadonlyArray<TimelineRow> => {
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
    return marksOf(
      { ...stretch, minutes },
      at(start),
      at(cursor),
      focusMeasured,
    );
  });
  const screen = marks.map((mark) => mark.screen);
  const focus = marks.flatMap((mark) =>
    mark.focus === undefined ? [] : [mark.focus],
  );
  return [
    { label: 'Screen', total: { minutes: minutesOf(screen) }, marks: screen },
    ...(focus.length === 0 ? [] : [{ label: 'Focus', marks: focus }]),
  ];
};
