/**
 * The day report's timeline block: its heading, with the control that widens
 * the timeline beside it, the day's figures, the drawing (`day-report-timeline-drawing.tsx`), its
 * legend, and the notes on what it may be missing. The legend gives the colors
 * of the areas no group's heading names, each with a stretch of screen time
 * and the area's time, and then the kinds of mark no row's label names
 * (`legendOf`), each drawn as the drawing draws a mark of it in no area's
 * color.
 *
 * When /wrap wrote the report before the day was over, the record stops
 * there, so the axis ends at that time, and the drawing gives the day as
 * recorded beside its first group's heading (`axisOf`).
 *
 * The timeline opens at the column's width every time. On a screen wide
 * enough, the control widens it out to the window's edges, less the page's
 * margin, and narrows it again (`use-timeline-width.ts`); it stays wide until
 * the page is left. The heading, the figures, the legend's words and the notes stay in the
 * column whichever it is.
 */

import { FoldHorizontal, UnfoldHorizontal } from 'lucide-react';
import { useId, useMemo, useState } from 'react';

import {
  focusRingClass,
  readingMeasureClass,
} from '#/shared/ui/design-classes.ts';
import type { TimelineWithFigures } from '../day-report-arrangement.ts';
import { minutesText } from '../day-report-format.ts';
import { compressedScale } from '../day-report-timeline-gaps.ts';
import {
  type AreaMinutes,
  areaLegendOf,
  axisOf,
  kindPaintOf,
  type LegendKind,
  legendOf,
  type MarkPaint,
} from '../day-report-timeline-layout.ts';
import type { TimelineBlock } from '../schemas/day-report-timeline.ts';
import { type BlockProps, TilesView } from './day-report-blocks.tsx';
import { ReportHeading } from './day-report-text.tsx';
import { markClass } from './day-report-timeline-classes.ts';
import { TimelineDrawing } from './day-report-timeline-drawing.tsx';
import { JournalIconButton } from './journal-icon-button.tsx';
import { useTimelineWidth } from './use-timeline-width.ts';

/** When /wrap wrote the report on the day itself: the instant, and its time of day. */
export type WrapTime = { readonly at: number; readonly clock: string };

/**
 * What the timeline takes beside its block: whether it is wide, which the
 * whole report shares, and how to change it, each area's screen time from
 * the day's metrics, when the report was written, if on the day itself, and
 * the journal's zone, which labels the hours, where it is known.
 */
export type TimelineProps = {
  readonly wide: boolean;
  readonly onWideChange: (wide: boolean) => void;
  readonly areaMinutes: AreaMinutes | undefined;
  readonly wrapped: WrapTime | undefined;
  readonly timeZone: string | undefined;
};

const pointKinds: ReadonlySet<LegendKind> = new Set([
  'prompt',
  'phonePrompt',
  'pullRequest',
  'mail',
  'moment',
]);

const Swatch = ({
  kind,
  paint,
}: {
  readonly kind: LegendKind;
  readonly paint: MarkPaint;
}) => (
  <span className="relative inline-block h-[18px] w-4 shrink-0">
    <span
      className={`absolute ${pointKinds.has(kind) ? 'left-1/2' : 'inset-x-0'} ${markClass(kind, paint, false)}`}
    />
  </span>
);

const legendClass = 'flex flex-wrap gap-x-4 gap-y-1 text-ink-muted text-xs';
const legendItemClass = 'inline-flex items-center gap-1.5';

const Legend = ({
  block,
  areaMinutes,
}: {
  readonly block: TimelineBlock;
  readonly areaMinutes: AreaMinutes | undefined;
}) => {
  const legend = useMemo(() => legendOf(block), [block]);
  const areaLegend = useMemo(
    () => areaLegendOf(block, areaMinutes),
    [block, areaMinutes],
  );
  return (
    <>
      {areaLegend.length === 0 ? null : (
        <ul aria-hidden={true} className={`mt-3 ${legendClass}`}>
          {areaLegend.map(({ label, paint, minutes }) => (
            <li className={legendItemClass} key={label}>
              <Swatch kind="screen" paint={paint} />
              {label}
              {minutes === undefined ? null : (
                <span className="text-ink-faint tabular-nums">
                  {minutesText(minutes)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <ul
        aria-hidden={true}
        className={`${areaLegend.length === 0 ? 'mt-3' : 'mt-1'} ${legendClass}`}
      >
        {legend.map(([kind, text]) => (
          <li className={legendItemClass} key={kind}>
            <Swatch kind={kind} paint={kindPaintOf(block.areas, kind)} />
            {text}
          </li>
        ))}
      </ul>
    </>
  );
};

const useTimelineAxis = (
  block: TimelineBlock,
  wrappedAt: number | undefined,
  timeZone: string | undefined,
) => {
  const [full, setFull] = useState(false);
  const linear = useMemo(
    () => axisOf(block, wrappedAt, timeZone),
    [block, wrappedAt, timeZone],
  );
  const compressed = useMemo(
    () =>
      linear && {
        ...linear,
        scale: compressedScale(block, linear.start, linear.end),
      },
    [block, linear],
  );
  const axis = full ? linear : compressed;
  return {
    axis,
    full,
    setFull,
    hasGaps: Boolean(compressed?.scale.gaps.length),
  };
};

export const TimelineView = ({
  block,
  depth,
  wide,
  onWideChange,
  areaMinutes,
  wrapped,
  timeZone,
}: BlockProps<TimelineWithFigures> & TimelineProps) => {
  const wrappedAt = wrapped?.at;
  const { axis, full, setFull, hasGaps } = useTimelineAxis(
    block,
    wrappedAt,
    timeZone,
  );
  const headingId = useId();
  const width = useTimelineWidth(wide);

  return (
    <section aria-labelledby={headingId}>
      <div className="flex min-h-11 flex-wrap items-center gap-2">
        <ReportHeading depth={depth} id={headingId}>
          {block.heading}
        </ReportHeading>
        {axis === undefined ? null : (
          <span className="hidden lg:inline-flex">
            <JournalIconButton
              aria-pressed={wide}
              hintAlign="start"
              icon={wide ? FoldHorizontal : UnfoldHorizontal}
              label="Widen the timeline"
              onClick={() => onWideChange(!wide)}
            />
          </span>
        )}
        {hasGaps ? (
          <button
            className={`min-h-11 cursor-pointer px-2 text-ink-muted text-sm underline underline-offset-4 hover:text-ink ${focusRingClass}`}
            onClick={() => setFull(!full)}
            type="button"
          >
            {full ? 'Compress long gaps' : 'Show full timeline'}
          </button>
        ) : null}
      </div>
      {block.figures === undefined ? null : (
        <div className="mt-2 mb-6">
          <TilesView block={block.figures} depth={depth} />
        </div>
      )}
      {axis === undefined ? (
        <p className="mt-2 text-ink-muted">Nothing recorded.</p>
      ) : (
        <div className="mt-2" ref={width.slotRef}>
          <div className={width.figureClass} ref={width.figureRef}>
            <TimelineDrawing
              areaMinutes={areaMinutes}
              axis={axis}
              block={block}
              label={`${block.heading}: a drawing of the day by the hour${wrapped === undefined ? '' : `, until ${wrapped.clock}, when the report was written`}`}
            />
            <Legend areaMinutes={areaMinutes} block={block} />
          </div>
        </div>
      )}
      {block.notes === undefined || block.notes.length === 0 ? null : (
        <div
          className={`${readingMeasureClass} mt-3 grid gap-1 text-ink-muted text-sm`}
        >
          {block.notes.map((note, noteIndex) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: notes may repeat, and stored notes never move.
            <p key={noteIndex}>{note}</p>
          ))}
        </div>
      )}
    </section>
  );
};
