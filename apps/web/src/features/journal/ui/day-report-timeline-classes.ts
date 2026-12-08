/**
 * The timeline's rows and marks as the drawing and its legend show them, so a
 * swatch in the legend is the very mark it names.
 *
 * The user's own time is a thick bar and agents' work a thin line with its
 * prompts as dots on it, so the two tell apart by shape wherever they meet.
 *
 * A mark's shape comes from its kind and its color from its paint
 * (`day-report-timeline-layout.ts`): its kind's own color, a neutral ink that
 * leaves its shape alone to tell it, its area's color, or the outline of
 * screen time in no area. Bars in an area's color are inset a pixel at each
 * end, so two areas' stretches that meet keep a gap between them, and parts
 * two pixels, so the line where a part begins runs in a gap.
 */

import type { LegendKind, MarkPaint } from '../day-report-timeline-layout.ts';

type MarkKind = LegendKind | 'part';

/** Enough decimals of a percent to place a mark within a device pixel on any screen. */
const percentDigits = 3;

/** A place or a length along the axis, as CSS. */
export const percentText = (value: number): string =>
  `${Number(value.toFixed(percentDigits))}%`;

/**
 * A row's label beside its track. The label's share of the drawing grows with
 * it, between bounds, rather than in steps, so the tracks stretch evenly as
 * the timeline widens.
 */
export const rowGridClass =
  'grid grid-cols-[clamp(7.5rem,25cqi,15rem)_1fr] items-center gap-x-3';

/** A mark's shape, and the color of a part and a moment, which no paint changes. */
const shapeClass: Readonly<Record<MarkKind, string>> = {
  part: 'top-0 h-[18px] overflow-hidden bg-border bg-clip-content px-0.5 text-center text-[11px] text-ink-muted leading-[18px] tabular-nums',
  screen: 'top-[3px] h-3',
  focus: 'top-px h-4 border-2',
  run: 'top-[7px] h-1',
  appointment: 'top-[3px] h-3',
  prompt: 'top-[5px] size-2 -translate-x-1/2 rounded-full',
  phonePrompt:
    'top-[5px] size-2 -translate-x-1/2 rounded-full border-[1.5px] bg-background',
  pullRequest: 'top-1 size-2.5 -translate-x-1/2 rotate-45',
  mail: 'top-[3px] h-2.5 w-3 -translate-x-1/2 [clip-path:polygon(50%_0,100%_100%,0_100%)]',
  moment:
    'top-[3px] h-3 w-0.5 -translate-x-1/2 bg-ink forced-colors:bg-[CanvasText]',
};

/**
 * The line where the record stops, at the time /wrap wrote the report: solid,
 * unlike a part's dashed divider, and as thin and muted, since it only
 * explains the empty end of the axis.
 */
export const wrapLineClass =
  'absolute inset-y-0 border-ink-muted border-l forced-colors:border-[CanvasText]';

/** The kinds drawn by their outline rather than filled. */
const outlined: ReadonlySet<MarkKind> = new Set(['focus', 'phonePrompt']);

/** Each kind's own color. */
const ownColorClass: Readonly<Partial<Record<MarkKind, string>>> = {
  screen: 'bg-timeline-screen forced-colors:bg-[CanvasText]',
  focus: 'border-ink',
  run: 'bg-timeline-run forced-colors:bg-[CanvasText]',
  appointment: 'bg-timeline-appointment forced-colors:bg-[CanvasText]',
  prompt: 'bg-ink forced-colors:bg-[CanvasText]',
  phonePrompt: 'border-ink',
  pullRequest: 'bg-timeline-pr forced-colors:bg-[CanvasText]',
  mail: 'bg-timeline-mail forced-colors:bg-[CanvasText]',
};

/** Each area's fill and outline, by its place in the block's areas. */
const areaFillClass: ReadonlyArray<string> = [
  'bg-timeline-area-1',
  'bg-timeline-area-2',
  'bg-timeline-area-3',
  'bg-timeline-area-4',
  'bg-timeline-area-5',
  'bg-timeline-area-6',
  'bg-timeline-area-7',
  'bg-timeline-area-8',
];
const areaLineClass: ReadonlyArray<string> = [
  'border-timeline-area-1',
  'border-timeline-area-2',
  'border-timeline-area-3',
  'border-timeline-area-4',
  'border-timeline-area-5',
  'border-timeline-area-6',
  'border-timeline-area-7',
  'border-timeline-area-8',
];

/**
 * A prompt drawn in the color of its run, an area's or the neutral ink, keeps
 * a ring of the page, so it shows on the run. With forced colors, which fill
 * both in one color and drop the ring's shadow, an outline of the page's
 * color does the ring's work.
 */
const ringOf = (kind: MarkKind): string =>
  kind === 'prompt' || kind === 'phonePrompt'
    ? ' ring-2 ring-background forced-colors:outline-2 forced-colors:outline-[color:Canvas]'
    : '';

/** An area's fill, as its marks, its legend swatch and its group's heading show it. */
export const areaFillOf = (area: number): string =>
  `${areaFillClass[area] ?? 'bg-ink'} forced-colors:bg-[CanvasText]`;

const areaColorClass = (kind: MarkKind, area: number): string => {
  const ring = ringOf(kind);
  if (outlined.has(kind)) {
    return `${areaLineClass[area] ?? 'border-ink'}${ring}`;
  }
  const gap =
    kind === 'screen' || kind === 'run' ? ' bg-clip-content px-px' : '';
  return `${areaFillOf(area)}${gap}${ring}`;
};

const colorClass = (kind: MarkKind, paint: MarkPaint): string => {
  if (paint === 'own') {
    return ownColorClass[kind] ?? '';
  }
  if (paint === 'noArea') {
    return 'border border-ink-muted forced-colors:border-[CanvasText]';
  }
  if (paint === 'shape') {
    const ink = outlined.has(kind)
      ? 'border-ink-muted'
      : 'bg-ink-muted forced-colors:bg-[CanvasText]';
    return `${ink}${ringOf(kind)}`;
  }
  return areaColorClass(kind, paint.area);
};

/**
 * A mark's classes, by its kind and paint. A span keeps a least width, so a
 * short one still shows, wider where its gap takes a pixel off each end.
 */
export const markClass = (
  kind: MarkKind,
  paint: MarkPaint,
  span: boolean,
): string => {
  const inset =
    typeof paint === 'object' && (kind === 'screen' || kind === 'run');
  const least = inset ? 'min-w-1' : 'min-w-0.5';
  return `${shapeClass[kind]} ${colorClass(kind, paint)}${span ? ` ${least}` : ''}`;
};
