/**
 * Where a timeline block's marks sit and what each one says, worked out from
 * the block and the time the report was written, so the server and the
 * browser draw the same timeline.
 *
 * The axis runs from the whole hour of the first mark on the day's own clock
 * to the whole hour after the last. When /wrap wrote the report before the
 * day was over, the record stops there, so the axis ends at that very time
 * instead. The day as recorded, from its first mark to where the record
 * stops, is given in words beside the first group's heading, so an empty end
 * of the day isn't taken for an evening away. Each
 * hour is labelled in the journal's zone where the page knows it, so the
 * night the clocks go back shows 02:00 twice; without it, every hour takes
 * the first mark's offset. A mark's place is a share of it, so the drawing
 * scales with its width. Its labels thin out to every second,
 * third or fourth hour, and further, as the drawing narrows, so they never
 * run into each other.
 *
 * In a block that names its areas, color means area alone. Screen time,
 * focus, runs and prompts take the color of their area, by its place in the
 * block's list, screen time in no area is drawn as an outline, and every
 * other mark but a moment or a part is drawn as its shape in a neutral ink,
 * so no kind's own color is taken for an area's.
 *
 * The legend explains only what the drawing doesn't name: the areas no
 * group's heading names, with time in no area, and the kinds of mark that
 * share a row with another kind or sit in a row that names an area, such as
 * a task's, whose label doesn't say who did the work. Each area's screen
 * time, from the day's metrics, stands beside its name, in the heading or the
 * legend. Which rows the drawing shows, and in how many lanes, is in
 * `day-report-timeline-rows.ts`.
 */

import { clockTimeIn } from './clock-time.ts';
import { clockAt, offsetMinutesOf } from './day-report-format.ts';
import {
  instantOf,
  positionOf,
  type TimelineScale,
} from './day-report-timeline-gaps.ts';
import { drawnGroupsOf } from './day-report-timeline-rows.ts';
import type { DayMetrics } from './schemas/day-metrics.ts';
import type {
  TimelineBlock,
  TimelineMark,
  TimelineRow,
} from './schemas/day-report-timeline.ts';

const millisecondsPerMinute = 60_000;
const minutesPerHour = 60;
const hourMs = minutesPerHour * millisecondsPerMinute;
const percent = 100;

export type TimelineAxis = {
  readonly start: number;
  readonly end: number;
  readonly scale: TimelineScale;
  /** The offset the day's instants were written in, for its clock times. */
  readonly offsetMinutes: number;
  /** The journal's zone, which labels each hour at its own offset, where it is known. */
  readonly timeZone: string | undefined;
  /**
   * The day as recorded: from the start of its first mark until the report
   * was written, when that was on the day itself, or else the end of its
   * last mark.
   */
  readonly day: { readonly from: number; readonly until: number };
};

const startOf = (mark: TimelineMark): string =>
  'at' in mark ? mark.at : mark.start;
const endOf = (mark: TimelineMark): string =>
  'at' in mark ? mark.at : mark.end;

export const isPoint = (mark: TimelineMark): boolean => 'at' in mark;

/**
 * The hours the block's marks fall in, or nothing for a timeline without
 * marks. Where the instant the report was written is given, the axis ends
 * there, or at the end of the last mark, should one run on past it.
 */
export const axisOf = (
  block: TimelineBlock,
  wrappedAt?: number,
  timeZone?: string,
): TimelineAxis | undefined => {
  let first: string | undefined;
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const group of block.groups) {
    for (const row of group.rows) {
      for (const mark of row.marks) {
        first ??= startOf(mark);
        low = Math.min(low, Date.parse(startOf(mark)));
        high = Math.max(high, Date.parse(endOf(mark)));
      }
    }
  }
  if (first === undefined || !Number.isFinite(low) || !Number.isFinite(high)) {
    return;
  }
  const offsetMinutes = offsetMinutesOf(first);
  const shift = offsetMinutes * millisecondsPerMinute;
  const start = Math.floor((low + shift) / hourMs) * hourMs - shift;
  const until = Math.max(high, wrappedAt ?? high);
  const end =
    wrappedAt === undefined
      ? Math.max(
          start + hourMs,
          Math.ceil((high + shift) / hourMs) * hourMs - shift,
        )
      : Math.max(start + millisecondsPerMinute, until);
  return {
    start,
    end,
    scale: { gaps: [], duration: end - start },
    offsetMinutes,
    timeZone,
    day: { from: low, until },
  };
};

/** Where an instant falls on the axis, in percent of its length. */
export const shareOf = (ms: number, axis: TimelineAxis): number =>
  Math.min(
    percent,
    Math.max(
      0,
      ((positionOf(ms, axis.scale) - axis.start) / axis.scale.duration) *
        percent,
    ),
  );

export type MarkPlace = {
  /** From the axis's start, in percent of its length. */
  readonly left: number;
  /** In percent of the axis, or nothing for a mark at a moment. */
  readonly width?: number;
};

export const placeOf = (mark: TimelineMark, axis: TimelineAxis): MarkPlace => {
  const left = shareOf(Date.parse(startOf(mark)), axis);
  return isPoint(mark)
    ? { left }
    : { left, width: shareOf(Date.parse(endOf(mark)), axis) - left };
};

/** Where each part after the first begins, as dashed lines through every row. */
export const dividersOf = (
  block: TimelineBlock,
  axis: TimelineAxis,
): ReadonlyArray<number> =>
  block.groups
    .flatMap((group) => group.rows.flatMap((row) => row.marks))
    .flatMap((mark) => (mark.kind === 'part' ? [Date.parse(mark.start)] : []))
    .sort((a, b) => a - b)
    .slice(1)
    .map((at) => shareOf(at, axis));

const hoursPerDay = 24;
/** The steps that label the same hours every day: every hour, every second, and so on up to once a day. */
const labelSteps: ReadonlyArray<number> = Array.from(
  { length: hoursPerDay },
  (_, index) => index + 1,
).filter((step) => hoursPerDay % step === 0);
/** The room a clock label needs, "00:00" in the axis's type and a gap. */
export const labelSpacingPx = 48;
/** The width a timeline is drawn at before it is measured: about a phone's. */
export const unmeasuredTrackPx = 240;

/** Every how many hours the axis is labelled at a width of the drawing. */
export const labelStepOf = (hours: number, trackPx: number): number =>
  labelSteps.find((step) => (trackPx * step) / hours >= labelSpacingPx) ??
  labelSteps.at(-1) ??
  1;

export type AxisLabel = { readonly left: number; readonly text: string };

/** The clock time of an instant, as the axis labels its hours. */
export const axisClockOf = (at: number, axis: TimelineAxis): string =>
  axis.timeZone === undefined
    ? clockAt(at, axis.offsetMinutes)
    : clockTimeIn(new Date(at), axis.timeZone);

/** The day as recorded, as its heading gives it: "08:31–22:00". */
export const daySpanText = (axis: TimelineAxis): string =>
  `${axisClockOf(axis.day.from, axis)}–${axisClockOf(axis.day.until, axis)}`;

/** The instant at a place on the axis, in percent of its length. */
export const instantAtShare = (share: number, axis: TimelineAxis): number =>
  instantOf(axis.start + (share / percent) * axis.scale.duration, axis.scale);

/** The hours on the clock that are a multiple of the step, as labels. */
export const axisLabelsOf = (
  axis: TimelineAxis,
  step: number,
): ReadonlyArray<AxisLabel> =>
  Array.from(
    { length: Math.ceil((axis.end - axis.start) / hourMs) },
    (_, hour) => axis.start + hour * hourMs,
  )
    .filter(
      (at) =>
        !axis.scale.gaps.some(({ from, until }) => at >= from && at <= until),
    )
    .map((at) => ({ at, text: axisClockOf(at, axis) }))
    .filter(({ text }) => Number(text.slice(0, 2)) % step === 0)
    .map(({ at, text }) => ({ left: shareOf(at, axis), text }));

/** What the legend shows a mark as, with prompts from the phone apart. */
export type LegendKind = Exclude<TimelineMark['kind'], 'part'> | 'phonePrompt';

const legendOrder: ReadonlyArray<readonly [LegendKind, string]> = [
  ['moment', 'Moment'],
  ['screen', 'You on screen'],
  ['focus', 'Focus'],
  ['run', 'Agents running'],
  ['prompt', 'Prompt'],
  ['phonePrompt', 'Prompt from the phone'],
  ['appointment', 'Appointment'],
  ['pullRequest', 'Pull request landed'],
  ['mail', 'Mail sent'],
];

export const legendKindOf = (mark: TimelineMark): LegendKind | undefined => {
  if (mark.kind === 'part') {
    return;
  }
  return mark.kind === 'prompt' && mark.fromPhone === true
    ? 'phonePrompt'
    : mark.kind;
};

/**
 * The kinds of mark the legend explains, in its order: those that share a row
 * with another kind or sit in a row that names an area, among the marks the
 * drawing shows.
 */
export const legendOf = (
  block: TimelineBlock,
): ReadonlyArray<readonly [LegendKind, string]> => {
  const explained = new Set(
    drawnGroupsOf(block).flatMap((group) =>
      group.rows.flatMap((row) => {
        const kinds = new Set(
          row.marks.flatMap((mark) => legendKindOf(mark) ?? []),
        );
        return kinds.size > 1 || row.area !== undefined ? [...kinds] : [];
      }),
    ),
  );
  return legendOrder.filter(([kind]) => explained.has(kind));
};

/** The kinds of mark an area colors. */
const areaKinds: ReadonlySet<TimelineMark['kind']> = new Set([
  'screen',
  'focus',
  'run',
  'prompt',
]);

/**
 * How a mark is colored: in its kind's own color, as its shape alone in a
 * neutral ink, in the color of the area at that place in the block's areas,
 * or as screen time in no area.
 */
export type MarkPaint = 'own' | 'shape' | 'noArea' | { readonly area: number };

/** The kinds drawn in ink and gray either way, whose color never stands for an area. */
const inkKinds: ReadonlySet<TimelineMark['kind']> = new Set(['moment', 'part']);

/** How the legend draws a kind: as the drawing does where no area colors it. */
export const kindPaintOf = (
  areas: ReadonlyArray<string> | undefined,
  kind: LegendKind,
): MarkPaint => (areas === undefined || kind === 'moment' ? 'own' : 'shape');

/** The area a mark of a kind areas color is in: its own, or else its row's. */
const areaOf = (mark: TimelineMark, row: TimelineRow): string | undefined =>
  ('area' in mark ? mark.area : undefined) ?? row.area;

export const paintOf = (
  areas: ReadonlyArray<string> | undefined,
  row: TimelineRow,
  mark: TimelineMark,
): MarkPaint => {
  if (areas === undefined || inkKinds.has(mark.kind)) {
    return 'own';
  }
  const area = areaKinds.has(mark.kind) ? areaOf(mark, row) : undefined;
  const slot = area === undefined ? -1 : areas.indexOf(area);
  if (slot >= 0) {
    return { area: slot };
  }
  return mark.kind === 'screen' ? 'noArea' : 'shape';
};

/** The day's screen time in each area, by its label, and in no area where every area's is known. */
export type AreaMinutes = {
  readonly areas: ReadonlyMap<string, number>;
  readonly noArea: number | undefined;
};

/**
 * Each area's screen time from the day's metrics, whose areas are the
 * timeline's, and the rest of the active time as time in no area, unless an
 * area's time wasn't measured. Nothing where the active time wasn't
 * measured, since the areas are shares of it.
 */
export const areaMinutesOf = (
  metrics: DayMetrics | null,
): AreaMinutes | undefined => {
  if (metrics === null || metrics.activeMinutes === null) {
    return;
  }
  const areas = new Map(
    metrics.categories.flatMap(({ label, minutes }) =>
      minutes === null ? [] : [[label, minutes] as const],
    ),
  );
  const named = [...areas.values()].reduce((sum, minutes) => sum + minutes, 0);
  return {
    areas,
    noArea:
      areas.size < metrics.categories.length
        ? undefined
        : Math.max(0, metrics.activeMinutes - named),
  };
};

/**
 * The area every row of a group is in, which its heading names with the
 * area's color, or nothing for a group of rows in no area or in several.
 */
export const groupAreaOf = (
  areas: ReadonlyArray<string> | undefined,
  rows: ReadonlyArray<TimelineRow>,
): number | undefined => {
  const [first] = rows;
  const slot =
    first?.area === undefined ? -1 : (areas ?? []).indexOf(first.area);
  return slot >= 0 && rows.every((row) => row.area === first?.area)
    ? slot
    : undefined;
};

/** An entry of the legend's areas: an area's label, color and screen time, or time in no area. */
export type AreaLegendEntry = {
  readonly label: string;
  readonly paint: Exclude<MarkPaint, 'own' | 'shape'>;
  readonly minutes: number | undefined;
};

/**
 * The areas a row or a mark of the block is in that no group's heading
 * names, in the block's order, and time in no area last where the block has
 * some, each with its screen time where the day's metrics give it. A row of
 * its own for time in no area names it instead, with the time it lists.
 */
export const areaLegendOf = (
  block: TimelineBlock,
  minutes: AreaMinutes | undefined,
): ReadonlyArray<AreaLegendEntry> => {
  const { areas } = block;
  if (areas === undefined) {
    return [];
  }
  const rows = block.groups.flatMap((group) => group.rows);
  const paints = rows.flatMap((row) =>
    row.marks.map((mark) => paintOf(areas, row, mark)),
  );
  const headed = new Set(
    block.groups.map((group) => groupAreaOf(areas, group.rows)),
  );
  const present = new Set([
    ...rows.flatMap((row) => (row.area === undefined ? [] : [row.area])),
    ...paints.flatMap((paint) =>
      typeof paint === 'object' ? [areas[paint.area] ?? ''] : [],
    ),
  ]);
  const namedNoArea = drawnGroupsOf(block).some(
    ({ lone, rows: [row] }) =>
      lone === true && row?.area === undefined && row?.inFront !== undefined,
  );
  return [
    ...areas.flatMap((label, area) =>
      present.has(label) && !headed.has(area)
        ? [{ label, paint: { area }, minutes: minutes?.areas.get(label) }]
        : [],
    ),
    ...(paints.includes('noArea') && !namedNoArea
      ? [
          {
            label: 'No area',
            paint: 'noArea' as const,
            minutes: minutes?.noArea,
          },
        ]
      : []),
  ];
};

/** A row's marks in the order the arrow keys walk them: by time. */
export const walkOrderOf = (
  marks: ReadonlyArray<TimelineMark>,
): ReadonlyArray<number> =>
  marks
    .map((mark, index) => ({ index, at: Date.parse(startOf(mark)) }))
    .sort((a, b) => a.at - b.at || a.index - b.index)
    .map(({ index }) => index);

/** The middle of a mark, in percent of the axis. */
export const middleOf = (place: MarkPlace): number =>
  place.left + (place.width ?? 0) / 2;

/**
 * The mark nearest a point along a row, in percent of the axis. A moment
 * within reach comes first, so a prompt drawn on a run can be found; on a
 * span only within half the reach, so a short run that begins with its
 * prompt can be found as well. Then comes a span the point lies on, then the
 * closest span within reach, and of two at one distance the shorter.
 */
export const nearestMarkOf = (
  places: ReadonlyArray<MarkPlace>,
  at: number,
  reach: number,
): number | undefined => {
  const inReach = places
    .map((place, index) => ({
      index,
      span: place.width !== undefined,
      width: place.width ?? 0,
      distance: Math.max(
        0,
        place.left - at,
        at - (place.left + (place.width ?? 0)),
      ),
    }))
    .filter(({ distance }) => distance <= reach);
  const onSpan = inReach.some(({ span, distance }) => span && distance === 0);
  const momentReach = onSpan ? reach / 2 : reach;
  const moments = inReach.filter(
    ({ span, distance }) => !span && distance <= momentReach,
  );
  const [best] = (
    moments.length > 0 ? moments : inReach.filter(({ span }) => span)
  ).sort(
    (a, b) => a.distance - b.distance || a.width - b.width || a.index - b.index,
  );
  return best?.index;
};
