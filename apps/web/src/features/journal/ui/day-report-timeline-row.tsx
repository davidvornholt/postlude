/**
 * A row of the timeline: its label, with its total where it has one or else
 * the count of its events where they are of one kind (`rowCountOf`), and its
 * track, with its marks, each placed in percent of the axis and colored as
 * its area or its kind colors it. A row of moments shows their labels on the
 * track, in as many lanes as they need (`day-report-timeline-moments.ts`). A
 * row with both the user's own time and agents' work, such as a task's, draws
 * the agents' work in a lane of its own under the user's bars (`workLanesOf`),
 * and lets its label run onto a second line beside it, since a task's name
 * says what the row is. Its total stands level with the user's lane and its
 * agent time level with the agents', so tasks compare without pointing at
 * them. A task's label shows a card of its own. A row that stands for a whole
 * group keeps the color a heading would show.
 */

import { memo, type ReactNode } from 'react';

import { shareText } from '../day-report-format.ts';
import { lengthText } from '../day-report-timeline-cards.ts';
import {
  groupAreaOf,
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
import {
  isTaskRow,
  rowCountOf,
  type WorkLanes,
  workLanesOf,
} from '../day-report-timeline-rows.ts';
import { agentWorkOf } from '../day-report-timeline-work.ts';
import type {
  TimelineMark,
  TimelineRow,
} from '../schemas/day-report-timeline.ts';
import {
  areaFillOf,
  markClass,
  nameClass,
  percentText,
  rowGridClass,
} from './day-report-timeline-classes.ts';

const percent = 100;
/** A track's height, and that of each lane of a row with the user's own time and agents' work. */
const laneHeightPx = 18;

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
      data-moment=""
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
 * A lane across the track. It names the marks in it, so a pointer in the
 * lane finds only those: two moments at one time in two lanes are each found
 * in their own, and an agent's run under the user's bar is found below it.
 */
const Lane = ({
  top,
  height,
  marks,
  children,
}: {
  readonly top: number;
  readonly height: number;
  readonly marks: ReadonlyArray<number>;
  readonly children: ReactNode;
}) => (
  <span
    className="absolute inset-x-0"
    data-lane-marks={marks.join(' ')}
    // biome-ignore lint/nursery/noInlineStyles: a lane's place in its row is data.
    style={{ top, height }}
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

/** The height of a row's track, where it holds more than one lane. */
const trackHeightOf = (
  moments: MomentLayout | undefined,
  work: WorkLanes | undefined,
): number | undefined => {
  if (moments !== undefined) {
    return moments.lanes * momentLanePx;
  }
  return work === undefined ? undefined : 2 * laneHeightPx;
};

/** What a row shows beside its label on its first line: its total, unless that is zero, or, without one, how many events it holds. */
const figureOf = (row: TimelineRow): string | undefined => {
  if (row.total !== undefined) {
    return shareText(row.total.minutes);
  }
  const count = rowCountOf(row);
  return count === undefined ? undefined : String(count);
};

/** The time agents ran in a row, or nothing where none did. */
const agentFigureOf = (row: TimelineRow): string | undefined =>
  row.marks.some((mark) => mark.kind === 'run')
    ? lengthText(agentWorkOf([row])?.minutes ?? 0)
    : undefined;

/** The color of the area a group's heading or a row in its place names. */
export const AreaSquare = ({ area }: { readonly area: number | undefined }) =>
  area === undefined ? null : (
    <span className={`size-2 shrink-0 ${areaFillOf(area)}`} />
  );

/**
 * A row's label with its figures beside it. In a row of two lanes the user's
 * time is on the first line and the agents' on the second, each level with its
 * lane, and the first stays empty where the user spent none or the area's
 * heading gives it.
 */
const RowLabel = ({
  row,
  index,
  area,
  lanes,
  tall,
}: {
  readonly row: TimelineRow;
  readonly index: number;
  /** The row's area, where it stands for the area's whole group. */
  readonly area: number | undefined;
  readonly lanes: boolean;
  readonly tall: boolean;
}) => {
  const figure = figureOf(row);
  const agents = agentFigureOf(row);
  const named = isTaskRow(row);
  return (
    <span
      className={`flex min-w-0 items-start justify-between gap-2 text-ink-muted text-xs ${tall ? 'self-start leading-[18px]' : ''} ${named ? nameClass : ''}`}
      {...(named ? { 'data-mark': `${index}:row`, 'data-name': '' } : {})}
    >
      <span
        className={`flex min-w-0 gap-1.5 ${lanes ? 'items-baseline' : 'items-center'}`}
      >
        <AreaSquare area={area} />
        <span className={lanes ? 'line-clamp-2' : 'truncate'}>{row.label}</span>
      </span>
      {figure === undefined && agents === undefined ? null : (
        <span className="shrink-0 text-right text-ink-faint tabular-nums">
          {lanes || figure !== undefined ? (
            <span className="block min-h-[18px]">{figure}</span>
          ) : null}
          {agents === undefined ? null : (
            <span className="block">{agents}</span>
          )}
        </span>
      )}
    </span>
  );
};

export const Row = memo(function TrackRow({
  row,
  index,
  axis,
  areas,
  lone,
  trackPx,
}: {
  readonly row: TimelineRow;
  readonly index: number;
  readonly axis: TimelineAxis;
  readonly areas: ReadonlyArray<string> | undefined;
  /** Whether the row is all its group draws, without a heading. */
  readonly lone: boolean;
  /** The track's width, given only to a row of moments, which lays out their labels by it. */
  readonly trackPx: number | undefined;
}) {
  const moments = momentsOf(row, axis, trackPx);
  const work = moments === undefined ? workLanesOf(row) : undefined;
  const height = trackHeightOf(moments, work);
  const places = new Map(
    (moments?.places ?? []).map((place) => [place.mark, place]),
  );
  // A stored row's marks never move, so a mark's place in its row keys it.
  const markAt = (markIndex: number) => {
    const mark = row.marks[markIndex];
    return mark === undefined || mark.kind === 'moment' ? null : (
      <Mark
        id={`${index}:${markIndex}`}
        key={markIndex}
        mark={mark}
        paint={paintOf(areas, row, mark)}
        place={placeOf(mark, axis)}
      />
    );
  };
  return (
    <div className={`${rowGridClass} ${work === undefined ? '' : 'mt-1'}`}>
      <RowLabel
        area={lone ? groupAreaOf(areas, [row]) : undefined}
        index={index}
        lanes={work !== undefined}
        row={row}
        tall={height !== undefined}
      />
      <span
        className="relative block h-[18px] border-border border-b"
        data-track={index}
        // biome-ignore lint/nursery/noInlineStyles: a row is as tall as the lanes it needs.
        style={height === undefined ? undefined : { height }}
      >
        {work === undefined ? (
          row.marks.map((_, markIndex) => markAt(markIndex))
        ) : (
          <>
            <Lane height={laneHeightPx} marks={work.yours} top={0}>
              {work.yours.map(markAt)}
            </Lane>
            <Lane height={laneHeightPx} marks={work.agents} top={laneHeightPx}>
              {work.agents.map(markAt)}
            </Lane>
          </>
        )}
        {lanesOf(row, moments).map((marks, lane) => (
          <Lane
            height={momentLanePx}
            // biome-ignore lint/suspicious/noArrayIndexKey: a lane is its place in the row.
            key={lane}
            marks={marks}
            top={lane * momentLanePx}
          >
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
