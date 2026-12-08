/**
 * The day report's timeline block: its heading, with the control that widens
 * the timeline beside it, the drawing (`day-report-timeline-drawing.tsx`), its
 * legend, and the notes on what it may be missing. The legend gives the colors
 * of the areas no group's heading names, each with a stretch of screen time
 * and the area's time, and then the kinds of mark no row's label names
 * (`legendOf`), each drawn as the drawing draws a mark of it in no area's
 * color.
 *
 * When /wrap wrote the report before the day was over, the record stops
 * there, so a line marks that time down through the drawing and the legend
 * names it, and an empty end of the day isn't taken for an evening away.
 *
 * The timeline opens at the column's width every time. On a screen wide
 * enough, the control widens it out to the window's edges, less the page's
 * margin, and narrows it again (`use-timeline-width.ts`); it stays wide until
 * the page is left. The heading, the legend's words and the notes stay in the
 * column whichever it is.
 */

import { FoldHorizontal, UnfoldHorizontal } from 'lucide-react';
import { useId, useMemo } from 'react';

import { readingMeasureClass } from '#/shared/ui/design-classes.ts';
import { minutesText } from '../day-report-format.ts';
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
import type { BlockProps } from './day-report-blocks.tsx';
import { ReportHeading } from './day-report-text.tsx';
import { markClass, wrapLineClass } from './day-report-timeline-classes.ts';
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

export const TimelineView = ({
  block,
  depth,
  wide,
  onWideChange,
  areaMinutes,
  wrapped,
  timeZone,
}: BlockProps<TimelineBlock> & TimelineProps) => {
  const wrappedAt = wrapped?.at;
  const axis = useMemo(
    () => axisOf(block, wrappedAt, timeZone),
    [block, wrappedAt, timeZone],
  );
  const legend = useMemo(() => legendOf(block), [block]);
  const areaLegend = useMemo(
    () => areaLegendOf(block, areaMinutes),
    [block, areaMinutes],
  );
  const headingId = useId();
  const width = useTimelineWidth(wide);

  return (
    <section aria-labelledby={headingId}>
      <div className="flex min-h-11 items-center gap-2">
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
      </div>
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
              wrappedAt={wrappedAt}
            />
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
              {wrapped === undefined ? null : (
                <li className={legendItemClass}>
                  <span className="relative inline-block h-[18px] w-4 shrink-0">
                    <span className={`left-1/2 ${wrapLineClass}`} />
                  </span>
                  {`Report written at ${wrapped.clock}`}
                </li>
              )}
            </ul>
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
