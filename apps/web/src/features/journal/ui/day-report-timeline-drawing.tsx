/**
 * The timeline itself: an axis of the day's hours, and under it the rows of
 * marks /wrap drew, such as the parts, the moments, screen time, tasks and
 * kinds of event, grouped as /wrap grouped them. Every mark is placed
 * in percent of the axis, so the drawing follows its width, and the axis
 * labels as many hours as fit. Where a part begins, a dashed line runs down
 * through every row. The first group's heading gives the day as recorded,
 * from its first mark until the record stops, and a heading that names an
 * area gives its screen time. Each row is drawn by `day-report-timeline-row.tsx`, and the
 * axis, with the time under a resting pointer, by
 * `day-report-timeline-axis.tsx`.
 *
 * To assistive technology the drawing is one focusable group whose marks are
 * read out one at a time as the arrow keys reach them; the day in parts says
 * the same in words. A ring and a card show the mark a reader has reached, by
 * pointer, touch or keyboard (`use-timeline-marks.ts`).
 */

import {
  type ReactNode,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';

import { minutesText } from '../day-report-format.ts';
import {
  type CardList,
  cardOf,
  cardText,
  type MarkCard,
} from '../day-report-timeline-cards.ts';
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
import { drawnGroupsOf } from '../day-report-timeline-rows.ts';
import type {
  TimelineBlock,
  TimelineGroup,
} from '../schemas/day-report-timeline.ts';
import { Axis } from './day-report-timeline-axis.tsx';
import {
  areaFillOf,
  percentText,
  rowGridClass,
} from './day-report-timeline-classes.ts';
import { Row } from './day-report-timeline-row.tsx';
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
  return minutes === undefined ? undefined : minutesText(minutes);
};

/**
 * A group's heading, with its area's color where it names one, and what
 * `groupAsideOf` gives beside it. Only with that does it keep to the column
 * of labels, so the aside lines up with the rows' totals; a longer title runs
 * on over the tracks.
 */
const GroupHeading = ({
  group,
  area,
  aside,
}: {
  readonly group: TimelineGroup;
  readonly area: number | undefined;
  readonly aside: string | undefined;
}) => {
  const title = (
    <span className="flex min-w-0 items-center gap-1.5">
      {area === undefined ? null : (
        <span className={`size-2 shrink-0 ${areaFillOf(area)}`} />
      )}
      <span className="truncate">{group.title}</span>
    </span>
  );
  const headingClass = 'mt-3 mb-1 text-ink-faint text-xs';
  return aside === undefined ? (
    <p className={headingClass}>{title}</p>
  ) : (
    <div className={`${rowGridClass} ${headingClass}`}>
      <p className="flex min-w-0 items-baseline justify-between gap-2">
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

/**
 * A list of a card, such as what was in front in a stretch: each entry's name
 * and detail on the left, cut to two lines, and its time on the right.
 */
const CardListView = ({ list }: { readonly list: CardList }) => (
  <div className="mt-2">
    <p className="font-semibold opacity-85">{list.heading}</p>
    {list.entries.map((entry, entryIndex) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: two entries may name the same app.
      <div className="flex gap-4" key={entryIndex}>
        <p className="line-clamp-2 min-w-0 flex-1 break-words">
          {entry.name}
          {entry.detail === undefined ? null : (
            <span className="opacity-70"> · {entry.detail}</span>
          )}
        </p>
        <p className="shrink-0 tabular-nums opacity-85">{entry.time}</p>
      </div>
    ))}
  </div>
);

const CardBody = ({ card }: { readonly card: MarkCard }) => (
  <>
    <p className="font-semibold">{card.title}</p>
    {card.lines.map((line, lineIndex) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: two pull requests may share a title.
      <p className="opacity-85" key={lineIndex}>
        {line}
      </p>
    ))}
    {(card.lists ?? []).map((list) => (
      <CardListView key={list.heading} list={list} />
    ))}
  </>
);

const cardGapPx = 6;
const ringPx = 3;

/**
 * Puts the card under the row of the mark it is for, kept inside the drawing,
 * and the ring around the mark. Under the row rather than the mark, so the
 * card of a moment never covers the moments in the lanes below it.
 */
const usePlacedCard = (
  drawing: HTMLDivElement | null,
  card: HTMLDivElement | null,
  ring: HTMLSpanElement | null,
  markId: string | undefined,
): void => {
  useLayoutEffect(() => {
    const mark =
      markId === undefined
        ? null
        : drawing?.querySelector(`[data-mark="${markId}"]`);
    if (drawing === null || card === null || ring === null || !mark) {
      return;
    }
    const frame = drawing.getBoundingClientRect();
    const box = mark.getBoundingClientRect();
    const middle = box.left + box.width / 2 - frame.left;
    const left = Math.min(
      Math.max(0, middle - card.offsetWidth / 2),
      Math.max(0, frame.width - card.offsetWidth),
    );
    card.style.left = `${left}px`;
    const track = mark.closest('[data-track]') ?? mark;
    card.style.top = `${track.getBoundingClientRect().bottom - frame.top + cardGapPx}px`;
    ring.style.left = `${box.left - frame.left - ringPx}px`;
    ring.style.top = `${box.top - frame.top - ringPx}px`;
    ring.style.width = `${box.width + 2 * ringPx}px`;
    ring.style.height = `${box.height + 2 * ringPx}px`;
  });
};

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
  const drawnGroups = useMemo(() => drawnGroupsOf(block), [block]);
  const rows = useMemo(
    () => drawnGroups.flatMap((group) => group.rows),
    [drawnGroups],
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
  const activeRow = active === undefined ? undefined : rows[active.row];
  const activeMark = activeRow?.marks[active?.mark ?? -1];
  const shown =
    activeRow === undefined || activeMark === undefined
      ? undefined
      : cardOf(activeMark, activeRow, block.areas);
  const markId =
    shown === undefined ? undefined : `${active?.row}:${active?.mark}`;
  usePlacedCard(drawing, card, ring, markId);
  const trackPx = useTrackWidth(drawing);

  let rowIndex = 0;
  const groups: Array<ReactNode> = drawnGroups.map((group, groupIndex) => {
    const area = groupAreaOf(block.areas, group.rows);
    const areaLabel = area === undefined ? undefined : block.areas?.[area];
    return (
      // biome-ignore lint/suspicious/noArrayIndexKey: titles may repeat, and a stored timeline's groups never move.
      <div key={groupIndex}>
        <GroupHeading
          area={area}
          aside={groupAsideOf(
            groupIndex,
            axis,
            areaLabel === undefined
              ? undefined
              : areaMinutes?.areas.get(areaLabel),
          )}
          group={group}
        />
        {group.rows.map((row) => {
          const index = rowIndex;
          rowIndex += 1;
          return (
            <Row
              areas={block.areas}
              axis={axis}
              index={index}
              key={`${row.label}-${index}`}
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
            {groups}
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
      <p className="sr-only" id={hintId}>
        The day in parts describes the day in words. Use the arrow keys to read
        the timeline's marks one at a time.
      </p>
      <p aria-live="polite" className="sr-only">
        {shown === undefined || active?.via === 'pointer'
          ? ''
          : cardText(shown)}
      </p>
      <div
        aria-hidden={true}
        className={`absolute z-40 w-max max-w-[min(24rem,100%)] bg-ink px-3 py-2 text-background text-xs leading-normal ${shown === undefined ? 'hidden' : ''}`}
        ref={attachCard}
        {...marks.cardHandlers}
      >
        {shown === undefined ? null : <CardBody card={shown} />}
      </div>
    </div>
  );
};
