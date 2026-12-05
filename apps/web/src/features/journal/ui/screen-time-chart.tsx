/**
 * Each day's bar is as tall as its screen time, in the journal's one green. A
 * day with no measurement is a dashed outline the height of the chart: an
 * empty slot, which a short bar could be mistaken for zero and an absent one
 * for a gap in the axis.
 */

import { useId } from 'react';

import { eyebrowClass, focusRingClass } from '#/shared/ui/design-classes.ts';
import { screenTimeDetails } from '../day-details.ts';
import { journalDateLabel } from '../day-label.ts';
import { metricsStateOf, versionChanges } from '../day-measures.ts';
import type { InsightsDay } from '../insights-view.ts';
import type { JournalDate } from '../journal-day.ts';
import { ChartRow, DayAxis } from './day-axis.tsx';
import { useDaySelection } from './use-day-selection.ts';

const columnWidth = 10;
const barInset = 2;
const barWidth = columnWidth - barInset * 2;
const plotHeight = 100;
const missingInset = 1;
const dash = '4 3';
const minutesPerHour = 60;
const gridSteps = 4;
const hoursPerDay = 24;
/**
 * The hours a gridline can stand for: those that divide a day evenly, up to a
 * whole day across the chart. The scale takes the smallest that fits the
 * busiest day.
 */
const hourSteps = Array.from(
  { length: hoursPerDay / gridSteps },
  (_, index) => index + 1,
).filter((hours) => hoursPerDay % hours === 0);
const scaleClasses = [
  'top-full',
  'top-3/4',
  'top-1/2',
  'top-1/4',
  'top-0',
] as const;

const scaleMinutes = (days: ReadonlyArray<InsightsDay>): number => {
  const busiest = Math.max(
    0,
    ...days.map((day) => day.metrics?.activeMinutes ?? 0),
  );
  const step =
    hourSteps.find((hours) => hours * minutesPerHour * gridSteps >= busiest) ??
    hourSteps.at(-1) ??
    1;
  return step * minutesPerHour * gridSteps;
};

const DayBar = ({
  day,
  index,
  scale,
  today,
}: {
  readonly day: InsightsDay;
  readonly index: number;
  readonly scale: number;
  readonly today: JournalDate;
}) => {
  const x = index * columnWidth + barInset;
  const state = metricsStateOf(day, today);
  const active = day.metrics?.activeMinutes ?? null;
  if (state === 'upcoming') {
    return null;
  }
  if (active === null) {
    return (
      <rect
        className="fill-none stroke-ink-faint"
        height={plotHeight - missingInset * 2}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
        width={barWidth}
        x={x}
        y={missingInset}
      />
    );
  }
  const height = (active / scale) * plotHeight;
  return (
    <rect
      className="fill-primary"
      height={height}
      width={barWidth}
      x={x}
      y={plotHeight - height}
    />
  );
};

const HourScale = ({ minutes }: { readonly minutes: number }) => (
  <div className="relative h-48">
    {scaleClasses.map((position, step) => (
      <span
        className={['absolute right-0 -translate-y-1/2', position].join(' ')}
        key={position}
      >
        {step === 0
          ? '0'
          : `${(minutes / gridSteps / minutesPerHour) * step} h`}
      </span>
    ))}
  </div>
);

const LegendSwatch = ({ className }: { readonly className: string }) => (
  <span
    aria-hidden="true"
    className={['size-3 shrink-0', className].join(' ')}
  />
);

const ScreenTimeLegend = ({
  showsVersionChange,
}: {
  readonly showsVersionChange: boolean;
}) => (
  <figcaption
    className={[
      eyebrowClass,
      'mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 text-ink-faint',
    ].join(' ')}
  >
    <span className="flex items-center gap-2">
      <LegendSwatch className="bg-primary" />
      At the screen
    </span>
    <span className="flex items-center gap-2">
      <LegendSwatch className="border border-ink-faint border-dashed" />
      Not measured
    </span>
    {showsVersionChange ? (
      <span className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-4 border-ink border-l-2 border-dotted"
        />
        Measured differently from here
      </span>
    ) : null}
  </figcaption>
);

export const ScreenTimeChart = ({
  days,
  today,
}: {
  readonly days: ReadonlyArray<InsightsDay>;
  readonly today: JournalDate;
}) => {
  const detailsId = useId();
  const instructionsId = useId();
  const summaryId = useId();
  const scale = scaleMinutes(days);
  const changes = versionChanges(days);
  const initial = days.some((day) => day.date === today)
    ? today
    : days.at(-1)?.date;
  const { active, activeIndex, selectAtPointer, selectWithKeyboard } =
    useDaySelection(days, initial);
  const width = days.length * columnWidth;

  return (
    <figure className="m-0">
      <ChartRow scale={<HourScale minutes={scale} />}>
        {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: the chart is one keyboard stop; Left, Right, Home, and End inspect its days without adding a tab stop for each one. */}
        <section
          aria-describedby={`${summaryId} ${instructionsId} ${detailsId}`}
          aria-label="Screen time chart"
          className={focusRingClass}
          onKeyDown={selectWithKeyboard}
          onPointerDown={selectAtPointer}
          onPointerMove={selectAtPointer}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: one focusable region exposes the chart without placing every day in the tab order.
          tabIndex={0}
        >
          <svg
            aria-hidden="true"
            className="block h-48 w-full overflow-visible"
            preserveAspectRatio="none"
            viewBox={`0 0 ${width} ${plotHeight}`}
          >
            <rect
              className="fill-surface-sunken"
              height={plotHeight}
              width={columnWidth}
              x={activeIndex * columnWidth}
              y={0}
            />
            {scaleClasses.map((position, step) => (
              <line
                className="stroke-border"
                key={position}
                vectorEffect="non-scaling-stroke"
                x1={0}
                x2={width}
                y1={plotHeight - (plotHeight / gridSteps) * step}
                y2={plotHeight - (plotHeight / gridSteps) * step}
              />
            ))}
            {days.map((day, index) => (
              <DayBar
                day={day}
                index={index}
                key={day.date}
                scale={scale}
                today={today}
              />
            ))}
            {changes.map(({ index }) => (
              <line
                className="stroke-ink"
                key={index}
                strokeDasharray="1 3"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
                x1={index * columnWidth}
                x2={index * columnWidth}
                y1={0}
                y2={plotHeight}
              />
            ))}
          </svg>
          <DayAxis dates={days.map((day) => day.date)} today={today} />
        </section>
      </ChartRow>
      <p hidden={true} id={summaryId}>
        Time at the screen each day. A day without a measurement is drawn as a
        dashed outline.
      </p>
      <p hidden={true} id={instructionsId}>
        Use Left and Right to inspect days. Home and End move to the first and
        last day.
      </p>
      <p
        aria-live="polite"
        className="mt-4 min-h-5 text-ink-muted text-sm"
        id={detailsId}
      >
        {active === undefined
          ? null
          : `${journalDateLabel(active.date)} · ${screenTimeDetails(active, today)}`}
      </p>
      <ScreenTimeLegend showsVersionChange={changes.length > 0} />
    </figure>
  );
};
