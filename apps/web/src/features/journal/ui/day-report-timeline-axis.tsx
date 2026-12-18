/**
 * The timeline's axis: the day's hours above the tracks, and the time under
 * a resting pointer (`use-pointer-time.ts`), so the time of any place, such
 * as a line down through the rows or the axis's end, can be read where the
 * hours are. The pointer's time sits on a quiet ground of the drawing's
 * neutral, as the parts do, and covers the hours it would run into. An hour
 * too close to an axis that ends part-way through one, when the report was
 * written, isn't labelled, so its label never runs past the end.
 */

import {
  axisClockOf,
  axisLabelsOf,
  instantAtShare,
  labelStepOf,
  shareOf,
  type TimelineAxis,
} from '../day-report-timeline-layout.ts';
import { percentText, rowGridClass } from './day-report-timeline-classes.ts';
import { usePointerTime } from './use-pointer-time.ts';

const percent = 100;
/** The pointer's time, as wide as `w-10`. */
const pointerTimePx = 40;
/** About how wide an hour's label is, "00:00" in the axis's type. */
const hourLabelPx = 32;
/** The least gap between two labels on the axis. */
const labelGapPx = 4;
const hourMs = 3_600_000;
const durationPx = 64;
const slashesPx = 12;

type BreakLabel = {
  readonly center: number;
  readonly width: number;
  readonly text: string;
};

/** Where the pointer's time sits on the track, kept inside it. */
const pointerTimeLeftPx = (share: number, trackPx: number): number =>
  Math.min(
    Math.max(0, (share / percent) * trackPx - pointerTimePx / 2),
    Math.max(0, trackPx - pointerTimePx),
  );

/**
 * Whether an hour's label, placed as the axis places it, would run past the
 * axis's end or into the pointer's time.
 */
const hiddenLabel = (
  hourLeft: number,
  trackPx: number,
  timeLeftPx: number | undefined,
  breaks: ReadonlyArray<BreakLabel>,
): boolean => {
  const from =
    hourLeft === 0 ? 0 : (hourLeft / percent) * trackPx - hourLabelPx / 2;
  const to = from + hourLabelPx;
  return (
    to > trackPx ||
    breaks.some(({ center, width }) => {
      const room = width / 2 + labelGapPx;
      return center > from - room && center < to + room;
    }) ||
    (timeLeftPx !== undefined &&
      from < timeLeftPx + pointerTimePx + labelGapPx &&
      to + labelGapPx > timeLeftPx)
  );
};

/**
 * The axis at the tracks' measured width, which says how many hours it
 * labels. It follows the pointer over the drawing itself, so a moving pointer
 * draws the axis again and not the rows.
 */
export const Axis = ({
  axis,
  drawing,
  trackPx,
}: {
  readonly axis: TimelineAxis;
  readonly drawing: HTMLElement | null;
  readonly trackPx: number;
}) => {
  const pointerShare = usePointerTime(drawing);
  const step = labelStepOf(axis.scale.duration / hourMs, trackPx);
  const breaks = axis.scale.gaps.map(({ from, until, durationText }) => {
    const center = (shareOf((from + until) / 2, axis) * trackPx) / percent;
    const space =
      ((shareOf(until, axis) - shareOf(from, axis)) * trackPx) / percent;
    return space >= durationPx
      ? { center, width: durationPx, text: durationText }
      : { center, width: slashesPx, text: '∕∕' };
  });
  const timeLeftPx =
    pointerShare === undefined
      ? undefined
      : pointerTimeLeftPx(pointerShare, trackPx);
  return (
    <div className={rowGridClass}>
      <span />
      <span className="relative block h-4 text-[11px] text-ink-muted tabular-nums leading-4">
        {axisLabelsOf(axis, step).map((label, labelIndex) =>
          hiddenLabel(label.left, trackPx, timeLeftPx, breaks) ? null : (
            <span
              className={`absolute top-0 ${label.left === 0 ? '' : '-translate-x-1/2'}`}
              // biome-ignore lint/suspicious/noArrayIndexKey: a day from 04:00 to 04:00 labels 04:00 twice.
              key={labelIndex}
              // biome-ignore lint/nursery/noInlineStyles: a label's place on the axis is data.
              style={{ left: percentText(label.left) }}
            >
              {label.text}
            </span>
          ),
        )}
        {breaks.map(({ center, width, text }) =>
          timeLeftPx !== undefined &&
          Math.abs(center - (timeLeftPx + pointerTimePx / 2)) <
            (width + pointerTimePx) / 2 + labelGapPx ? null : (
            <span
              className="absolute top-0 -translate-x-1/2 whitespace-nowrap font-semibold text-ink"
              key={center}
              // biome-ignore lint/nursery/noInlineStyles: the break sits at the center of the compressed interval.
              style={{ left: center }}
            >
              {text}
            </span>
          ),
        )}
        {pointerShare === undefined || timeLeftPx === undefined ? null : (
          <span
            className="absolute top-0 w-10 bg-border text-center text-ink"
            // biome-ignore lint/nursery/noInlineStyles: the pointer's place on the axis is data.
            style={{ left: `${timeLeftPx}px` }}
          >
            {axisClockOf(instantAtShare(pointerShare, axis), axis)}
          </span>
        )}
      </span>
    </div>
  );
};
