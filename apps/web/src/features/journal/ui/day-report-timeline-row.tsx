/**
 * A row of the timeline: its label, with its total where it has one, and its
 * track, with the dividers where parts begin and its marks, each placed in
 * percent of the axis and colored as its area or its kind colors it. A row of
 * moments shows their labels on the track, in as many lanes as they need
 * (`day-report-timeline-moments.ts`).
 */

import { memo, type ReactNode } from 'react';

import { minutesText } from '../day-report-format.ts';
import {
  legendKindOf,
  type MarkPaint,
  type MarkPlace,
  paintOf,
  placeOf,
  type TimelineAxis,
} from '../day-report-timeline-layout.ts';
import {
  type MomentLayout,
  momentLanePx,
  momentLayoutOf,
  tickGapPx,
} from '../day-report-timeline-moments.ts';
import type {
  TimelineMark,
  TimelineRow,
} from '../schemas/day-report-timeline.ts';
import {
  markClass,
  percentText,
  rowGridClass,
} from './day-report-timeline-classes.ts';

const percent = 100;

const Mark = ({
  mark,
  paint,
  place,
  id,
}: {
  readonly mark: TimelineMark;
  readonly paint: MarkPaint;
  readonly place: MarkPlace;
  readonly id: string;
}) => (
  <span
    className={`absolute ${markClass(legendKindOf(mark) ?? 'part', paint, place.width !== undefined)}`}
    data-mark={id}
    // biome-ignore lint/nursery/noInlineStyles: a mark's place on the axis is data.
    style={{
      left: percentText(place.left),
      width: place.width === undefined ? undefined : percentText(place.width),
    }}
  >
    {mark.kind === 'part' ? mark.number : null}
  </span>
);

/** A moment's tick, and its label beside it where there is room. */
const Moment = ({
  label,
  left,
  side,
  room,
  id,
}: {
  readonly label: string;
  readonly left: number;
  readonly side?: 'after' | 'before';
  readonly room: number;
  readonly id: string;
}) => (
  <>
    <span
      className={`absolute ${markClass('moment', 'own', false)}`}
      data-mark={id}
      // biome-ignore lint/nursery/noInlineStyles: a moment's place on the axis is data.
      style={{ left: percentText(left) }}
    />
    {side === undefined ? null : (
      <span
        className={`absolute top-0 truncate text-[11px] text-ink leading-[18px] ${side === 'before' ? 'text-right' : ''}`}
        data-mark-label={id}
        // biome-ignore lint/nursery/noInlineStyles: a label's place beside its moment is data.
        style={{
          maxWidth: room,
          ...(side === 'after'
            ? { left: `calc(${percentText(left)} + ${tickGapPx}px)` }
            : {
                right: `calc(${percentText(percent - left)} + ${tickGapPx}px)`,
              }),
        }}
      >
        {label}
      </span>
    )}
  </>
);

/**
 * A lane of moments across the track. It names the marks in it, so a
 * pointer in the lane finds only those, and two moments at one time in two
 * lanes are each found in their own.
 */
const Lane = ({
  lane,
  marks,
  children,
}: {
  readonly lane: number;
  readonly marks: ReadonlyArray<number>;
  readonly children: ReactNode;
}) => (
  <span
    className="absolute inset-x-0"
    data-lane-marks={marks.join(' ')}
    // biome-ignore lint/nursery/noInlineStyles: a lane's place in its row is data.
    style={{ top: lane * momentLanePx, height: momentLanePx }}
  >
    {children}
  </span>
);

/** Where a row's moments go at a width of the track, or nothing for a row without them. */
const momentsOf = (
  row: TimelineRow,
  axis: TimelineAxis,
  trackPx: number | undefined,
): MomentLayout | undefined => {
  const moments = row.marks.flatMap((mark, index) =>
    mark.kind === 'moment' && trackPx !== undefined
      ? [
          {
            mark: index,
            x: (placeOf(mark, axis).left / percent) * trackPx,
            label: mark.label,
          },
        ]
      : [],
  );
  return moments.length === 0
    ? undefined
    : momentLayoutOf(moments, trackPx ?? 0);
};

/**
 * The marks in each lane of a row of moments; the row's other marks, drawn
 * in its first lane's place, count as in it.
 */
const lanesOf = (
  row: TimelineRow,
  moments: MomentLayout | undefined,
): ReadonlyArray<ReadonlyArray<number>> => {
  if (moments === undefined) {
    return [];
  }
  const others = row.marks.flatMap((mark, markIndex) =>
    mark.kind === 'moment' ? [] : [markIndex],
  );
  return Array.from({ length: moments.lanes }, (_, lane) => [
    ...(lane === 0 ? others : []),
    ...moments.places.flatMap((place) =>
      place.lane === lane ? [place.mark] : [],
    ),
  ]);
};

export const Row = memo(function TrackRow({
  row,
  index,
  axis,
  areas,
  dividers,
  trackPx,
}: {
  readonly row: TimelineRow;
  readonly index: number;
  readonly axis: TimelineAxis;
  readonly areas: ReadonlyArray<string> | undefined;
  readonly dividers: ReadonlyArray<number>;
  /** The track's width, given only to a row of moments, which lays out their labels by it. */
  readonly trackPx: number | undefined;
}) {
  const moments = momentsOf(row, axis, trackPx);
  const places = new Map(
    (moments?.places ?? []).map((place) => [place.mark, place]),
  );
  return (
    <div className={rowGridClass}>
      <span
        className={`flex min-w-0 items-baseline justify-between gap-2 text-ink-muted text-xs ${moments === undefined ? '' : 'self-start leading-[18px]'}`}
      >
        <span className="truncate">{row.label}</span>
        {row.total === undefined ? null : (
          <span className="shrink-0 text-ink-faint tabular-nums">
            {minutesText(row.total.minutes)}
          </span>
        )}
      </span>
      <span
        className="relative block h-[18px] border-border border-b"
        data-track={index}
        // biome-ignore lint/nursery/noInlineStyles: a row of moments is as tall as the lanes its labels need.
        style={
          moments === undefined
            ? undefined
            : { height: moments.lanes * momentLanePx }
        }
      >
        {dividers.map((left, dividerIndex) => (
          <span
            className="absolute inset-y-0 border-ink-faint border-l border-dashed opacity-50"
            // biome-ignore lint/suspicious/noArrayIndexKey: two parts may begin at one place, and dividers never move.
            key={dividerIndex}
            // biome-ignore lint/nursery/noInlineStyles: a divider's place on the axis is data.
            style={{ left: percentText(left) }}
          />
        ))}
        {row.marks.map((mark, markIndex) =>
          mark.kind === 'moment' ? null : (
            <Mark
              id={`${index}:${markIndex}`}
              // biome-ignore lint/suspicious/noArrayIndexKey: a stored row's marks never move.
              key={markIndex}
              mark={mark}
              paint={paintOf(areas, row, mark)}
              place={placeOf(mark, axis)}
            />
          ),
        )}
        {lanesOf(row, moments).map((marks, lane) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a lane is its place in the row.
          <Lane key={lane} lane={lane} marks={marks}>
            {marks.map((markIndex) => {
              const mark = row.marks[markIndex];
              const place = places.get(markIndex);
              return mark?.kind === 'moment' ? (
                <Moment
                  id={`${index}:${markIndex}`}
                  key={markIndex}
                  label={mark.label}
                  left={placeOf(mark, axis).left}
                  room={place?.room ?? 0}
                  side={place?.side}
                />
              ) : null;
            })}
          </Lane>
        ))}
      </span>
    </div>
  );
});
