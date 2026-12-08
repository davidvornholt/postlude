/**
 * The timeline's axis: the day's hours above the tracks, and the time under
 * a resting pointer (`use-pointer-time.ts`), so the time of any place, such
 * as a line down through the rows, can be read where the hours are. The
 * pointer's time covers the hours it would run into.
 */

import {
  axisClockOf,
  axisLabelsOf,
  instantAtShare,
  labelStepOf,
  type TimelineAxis,
} from '../day-report-timeline-layout.ts';
import { percentText, rowGridClass } from './day-report-timeline-classes.ts';

const percent = 100;
/** The pointer's time, as wide as `w-10`. */
const pointerTimePx = 40;
/** About how wide an hour's label is, "00:00" in the axis's type. */
const hourLabelPx = 32;

/** Where the pointer's time sits on the track, kept inside it. */
const pointerTimeLeftPx = (share: number, trackPx: number): number =>
  Math.min(
    Math.max(0, (share / percent) * trackPx - pointerTimePx / 2),
    Math.max(0, trackPx - pointerTimePx),
  );

/** Whether an hour's label, placed as the axis places it, runs into the pointer's time. */
const coveredBy = (
  hourLeft: number,
  timeLeftPx: number,
  trackPx: number,
): boolean => {
  const from =
    hourLeft === 0 ? 0 : (hourLeft / percent) * trackPx - hourLabelPx / 2;
  return from < timeLeftPx + pointerTimePx && from + hourLabelPx > timeLeftPx;
};

/** The axis at the tracks' measured width, which says how many hours it labels. */
export const Axis = ({
  axis,
  trackPx,
  pointerShare,
}: {
  readonly axis: TimelineAxis;
  readonly trackPx: number;
  readonly pointerShare: number | undefined;
}) => {
  const step = labelStepOf(axis.hours, trackPx);
  const timeLeftPx =
    pointerShare === undefined
      ? undefined
      : pointerTimeLeftPx(pointerShare, trackPx);
  return (
    <div className={rowGridClass}>
      <span />
      <span className="relative block h-4 text-[11px] text-ink-muted tabular-nums">
        {axisLabelsOf(axis, step).map((label, labelIndex) => (
          <span
            className={`absolute top-0 ${label.left === 0 ? '' : '-translate-x-1/2'} ${timeLeftPx !== undefined && coveredBy(label.left, timeLeftPx, trackPx) ? 'invisible' : ''}`}
            // biome-ignore lint/suspicious/noArrayIndexKey: a day from 04:00 to 04:00 labels 04:00 twice.
            key={labelIndex}
            // biome-ignore lint/nursery/noInlineStyles: a label's place on the axis is data.
            style={{ left: percentText(label.left) }}
          >
            {label.text}
          </span>
        ))}
        {pointerShare === undefined || timeLeftPx === undefined ? null : (
          <span
            className="absolute top-0 w-10 text-center text-ink"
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
