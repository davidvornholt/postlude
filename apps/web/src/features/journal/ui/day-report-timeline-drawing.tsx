/**
 * The timeline itself: an axis of the day's hours, and under it the rows of
 * marks /wrap drew, such as the parts, the moments, screen time, tasks and
 * kinds of event, grouped as /wrap grouped them. Every mark is placed
 * in percent of the axis, so the drawing follows its width, and the axis
 * labels as many hours as fit. Where a part begins, a dashed line runs down
 * through every row. The first group's heading gives the day as recorded,
 * from its first mark until the record stops, and a heading that names an
 * area gives its screen time. A group whose one row says nothing its title
 * doesn't is that row without a heading (`drawnGroupsOf`). Each row is drawn
 * by `day-report-timeline-row.tsx`, and the axis, with the time under a
 * resting pointer, by `day-report-timeline-axis.tsx`.
 *
 * To assistive technology the drawing is one focusable group whose marks are
 * read out one at a time as the arrow keys reach them; the report's text says
 * the same in words. A ring and a card (`day-report-timeline-card.tsx`) show
 * the mark a reader has reached, or the name of a task or an area, by pointer,
 * touch or keyboard (`use-timeline-marks.ts`).
 */

import {
  type ReactNode,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';

import { minutesText, shareText } from '../day-report-format.ts';
import { cardText } from '../day-report-timeline-cards.ts';
import {
  type AreaMinutes,
  axisClockOf,
  daySpanText,
  dividersOf,
  groupAreaOf,
  shareOf,
  type TimelineAxis,
  unmeasuredTrackPx,
} from '../day-report-timeline-layout.ts';
import {
  type DrawnGroup,
  dayTotalsOf,
  drawnGroupsOf,
} from '../day-report-timeline-rows.ts';
import { spotCardOf, spotRowsOf } from '../day-report-timeline-spots.ts';
import type {
  TimelineBlock,
  TimelineGroup,
} from '../schemas/day-report-timeline.ts';
import { Axis } from './day-report-timeline-axis.tsx';
import { CardBody } from './day-report-timeline-card.tsx';
import {
  nameClass,
  percentText,
  rowGridClass,
} from './day-report-timeline-classes.ts';
import { AreaSquare, Row } from './day-report-timeline-row.tsx';
import { usePlacedCard } from './use-placed-card.ts';
import { useTimelineMarks } from './use-timeline-marks.ts';

/**
 * What a group's heading gives beside its title, where the rows give their
 * totals: for the first group, the day's own, the day as recorded, so it is
 * plain where the day began and where the record stops; for a group that
 * names an area, the area's screen time.
 */
const groupAsideOf = (
  groupIndex: number,
  axis: TimelineAxis,
  minutes: number | undefined,
): string | undefined => {
  if (groupIndex === 0) {
    return daySpanText(axis);
  }
  return shareText(minutes);
};

/**
 * A group's heading, with its area's color where it names one, and what
 * `groupAsideOf` gives beside it. Only with that does it keep to the column
 * of labels, so the aside lines up with the rows' totals; a longer title runs
 * on over the tracks.
 */
const GroupHeading = ({
  group,
  firstRow,
  area,
  aside,
}: {
  readonly group: TimelineGroup;
  /** Where the group's rows begin, which places the card of an area's name. */
  readonly firstRow: number;
  readonly area: number | undefined;
  readonly aside: string | undefined;
}) => {
  const title = (
    <span className="flex min-w-0 items-center gap-1.5">
      <AreaSquare area={area} />
      <span className="truncate">{group.title}</span>
    </span>
  );
  const headingClass = 'mt-3 mb-1 text-ink-faint text-xs';
  const name =
    area === undefined
      ? {}
      : { 'data-mark': `${firstRow}:area`, 'data-name': '' };
  return aside === undefined ? (
    <p
      className={`${headingClass} ${area === undefined ? '' : nameClass}`}
      {...name}
    >
      {title}
    </p>
  ) : (
    <div className={`${rowGridClass} ${headingClass}`}>
      <p
        className={`flex min-w-0 items-baseline justify-between gap-2 ${area === undefined ? '' : nameClass}`}
        {...name}
      >
        {title}
        <span className="shrink-0 tabular-nums">{aside}</span>
      </p>
    </div>
  );
};

/** The lines where the parts after the first begin, down through every row. */
const Dividers = ({
  axis,
  dividers,
}: {
  readonly axis: TimelineAxis;
  readonly dividers: ReadonlyArray<number>;
}) => (
  <div className={`pointer-events-none absolute inset-0 ${rowGridClass}`}>
    <span />
    <span className="relative self-stretch">
      {axis.scale.gaps.map(({ from, until }) => (
        <span
          className="absolute inset-y-0 border-ink-faint/50 border-x border-dashed bg-[repeating-linear-gradient(120deg,transparent_0_5px,var(--color-border)_5px_6px)]"
          key={from}
          // biome-ignore lint/nursery/noInlineStyles: each band covers its gap on the clock.
          style={{
            left: percentText(shareOf(from, axis)),
            width: percentText(shareOf(until, axis) - shareOf(from, axis)),
          }}
        />
      ))}
      {dividers.map((left, dividerIndex) => (
        <span
          className="absolute inset-y-0 border-ink-faint border-l border-dashed"
          // biome-ignore lint/suspicious/noArrayIndexKey: two parts may begin at one place, and dividers never move.
          key={dividerIndex}
          // biome-ignore lint/nursery/noInlineStyles: a divider's place on the axis is data.
          style={{ left: percentText(left) }}
        />
      ))}
    </span>
  </div>
);

/** How wide the tracks are, measured again as the drawing widens or narrows. */
const useTrackWidth = (drawing: HTMLDivElement | null): number => {
  const [width, setWidth] = useState(unmeasuredTrackPx);
  useLayoutEffect(() => {
    const track = drawing?.querySelector('[data-track]');
    if (!track) {
      return;
    }
    const measure = () => setWidth(track.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [drawing]);
  return width;
};

/** The groups under each other, each with its heading, where it has one, and its rows. */
const Groups = ({
  groups,
  areas,
  axis,
  areaMinutes,
  trackPx,
}: {
  readonly groups: ReadonlyArray<DrawnGroup>;
  readonly areas: ReadonlyArray<string> | undefined;
  readonly axis: TimelineAxis;
  readonly areaMinutes: AreaMinutes | undefined;
  readonly trackPx: number;
}): ReactNode => {
  let rowIndex = 0;
  return groups.map((group, groupIndex) => {
    const area = groupAreaOf(areas, group.rows);
    const areaLabel = area === undefined ? undefined : areas?.[area];
    return (
      // biome-ignore lint/suspicious/noArrayIndexKey: titles may repeat, and a stored timeline's groups never move.
      <div className={group.lone === true ? 'mt-3' : ''} key={groupIndex}>
        {group.lone === true ? null : (
          <GroupHeading
            area={area}
            firstRow={rowIndex}
            aside={groupAsideOf(
              groupIndex,
              axis,
              areaLabel === undefined
                ? undefined
                : areaMinutes?.areas.get(areaLabel),
            )}
            group={group}
          />
        )}
        {group.rows.map((row) => {
          const index = rowIndex;
          rowIndex += 1;
          return (
            <Row
              areas={areas}
              axis={axis}
              index={index}
              key={`${row.label}-${index}`}
              lone={group.lone === true}
              row={row}
              trackPx={
                row.marks.some((mark) => mark.kind === 'moment')
                  ? trackPx
                  : undefined
              }
            />
          );
        })}
      </div>
    );
  });
};

/** What a screen reader says of the whole drawing: the day's totals, which no mark or name reads out, and how to go through it. */
const Description = ({
  block,
  id,
}: {
  readonly block: TimelineBlock;
  readonly id: string;
}) => (
  <p className="sr-only" id={id}>
    {dayTotalsOf(block).map(
      ({ label, minutes }) => `${label}: ${minutesText(minutes)}. `,
    )}
    The report's text describes the day in words. Use the arrow keys to read the
    timeline's marks one at a time. Left of a task's first mark is what the task
    adds up to over the day.
  </p>
);

export const TimelineDrawing = ({
  block,
  axis,
  areaMinutes,
  label,
}: {
  readonly block: TimelineBlock;
  readonly axis: TimelineAxis;
  readonly areaMinutes: AreaMinutes | undefined;
  readonly label: string;
}) => {
  const drawnGroups = useMemo(
    () => drawnGroupsOf(block, areaMinutes),
    [block, areaMinutes],
  );
  const rows = useMemo(
    () => spotRowsOf(drawnGroups, block.areas),
    [drawnGroups, block.areas],
  );
  const dividers = useMemo(() => dividersOf(block, axis), [block, axis]);
  const marks = useTimelineMarks(rows, axis);
  const [drawing, setDrawing] = useState<HTMLDivElement | null>(null);
  const [card, setCard] = useState<HTMLDivElement | null>(null);
  const [ring, setRing] = useState<HTMLSpanElement | null>(null);
  const hintId = useId();
  const { active, drawingRef, cardRef } = marks;
  const attachDrawing = useCallback(
    (element: HTMLDivElement | null) => {
      drawingRef.current = element;
      setDrawing(element);
    },
    [drawingRef],
  );
  const attachCard = useCallback(
    (element: HTMLDivElement | null) => {
      cardRef.current = element;
      setCard(element);
    },
    [cardRef],
  );
  const shown =
    active === undefined
      ? undefined
      : spotCardOf(rows, active, block.areas, areaMinutes);
  const markId =
    shown === undefined ? undefined : `${active?.row}:${active?.spot}`;
  usePlacedCard(drawing, card, ring, markId);
  // An area no agent worked in has nothing its heading doesn't show, so its
  // card would only repeat its name; the keyboard still reads it out.
  const bare =
    active?.spot === 'area' &&
    shown?.lines.length === 0 &&
    shown.list === undefined;
  const trackPx = useTrackWidth(drawing);

  return (
    <div className="@container relative">
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset groups form controls, and this is a drawing. */}
      <div
        aria-describedby={hintId}
        aria-label={label}
        className="relative cursor-default select-none outline-none focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-4"
        ref={attachDrawing}
        role="group"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: one focusable group exposes the drawing without placing every mark in the tab order.
        tabIndex={0}
        {...marks.drawingHandlers}
      >
        <div aria-hidden={true}>
          <Axis axis={axis} drawing={drawing} trackPx={trackPx} />
          <div className="relative">
            <Dividers axis={axis} dividers={dividers} />
            <Groups
              areaMinutes={areaMinutes}
              areas={block.areas}
              axis={axis}
              groups={drawnGroups}
              trackPx={trackPx}
            />
          </div>
        </div>
        <span
          aria-hidden={true}
          className={`pointer-events-none absolute outline-2 outline-ink ${shown === undefined || active?.via === 'pointer' ? 'hidden' : ''}`}
          ref={setRing}
        />
      </div>
      {axis.scale.gaps.length === 0 ? null : (
        <ul className="mt-2 flex flex-wrap gap-x-4 text-ink-muted text-xs tabular-nums">
          {axis.scale.gaps.map(({ from, until, durationText }) => (
            <li key={from}>
              <span aria-hidden={true}>∕∕ </span>
              {axisClockOf(from, axis)}–{axisClockOf(until, axis)} ·{' '}
              {durationText} compressed
            </li>
          ))}
        </ul>
      )}
      <Description block={block} id={hintId} />
      <p aria-live="polite" className="sr-only">
        {shown === undefined || active?.via === 'pointer'
          ? ''
          : cardText(shown)}
      </p>
      <div
        aria-hidden={true}
        className={`absolute z-40 w-max max-w-[min(24rem,100%)] bg-ink px-3 py-2 text-background text-xs leading-normal ${shown === undefined || bare ? 'hidden' : ''}`}
        ref={attachCard}
        {...marks.cardHandlers}
      >
        {shown === undefined ? null : <CardBody card={shown} />}
      </div>
    </div>
  );
};
