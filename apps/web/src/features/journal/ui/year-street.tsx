/**
 * The calendar at a year: twelve house fronts on one street, a month each.
 *
 * A house stacks its month's weeks, the last one on the ground, and every day
 * is a narrow window, lit as high as the day was written and in the colour it
 * was rated (`window-light.ts`). Days that have not begun are outlines, so a
 * year under way shows how far it has come. At this size a window is a few
 * pixels wide, so a house is drawn as one picture in whole pixels rather than
 * laid out window by window.
 *
 * Each house leads to its month's front. The house pressed takes the front's
 * name just before the step, and the house of the month the reader stepped
 * back from carries it from the start, so the browser grows a house into its
 * front and shrinks a front back into its house (`zoom.ts`).
 */

import { Link } from '@tanstack/react-router';
import { type MouseEvent, useState } from 'react';
import { flushSync } from 'react-dom';

import { ActionLink } from '#/shared/ui/action-link.tsx';
import { focusRingClass } from '#/shared/ui/design-classes.ts';
import { PageFrame } from '#/shared/ui/page-frame.tsx';
import { dayWords } from '../activity.ts';
import {
  calendarWeeks,
  datesInMonth,
  firstDateOfMonth,
  isJournalYear,
  type JournalMonth,
  journalMonthLabel,
  journalMonthOf,
  journalYearOf,
  monthsInYear,
} from '../calendar.ts';
import { type JournalDate, parseJournalDate } from '../journal-day.ts';
import {
  journalNumberLabel,
  journalMonthLabel as monthName,
} from '../journal-labels.ts';
import { pageTurn } from '../page-turn.ts';
import type {
  CalendarYearDay,
  CalendarYearView,
} from '../services/calendar-fns.ts';
import {
  type WindowLight,
  windowLookOf,
  windowSlats,
} from '../window-light.ts';
import {
  PeriodHeading,
  type StepDirection,
  StepGlyph,
  UnavailableStep,
} from './period-heading.tsx';
import { WindowLegend } from './window-legend.tsx';
import { frontTransitionClass, zoomIn } from './zoom.ts';

/* A house in whole pixels: seven windows a week, each 9 wide and 48 high. */
const daysPerWeek = 7;
const windowWidth = 9;
const windowHeight = 48;
const columnGap = 2;
const rowGap = 3;
const houseWidth = daysPerWeek * windowWidth + (daysPerWeek - 1) * columnGap;
const slatHeight = windowHeight / windowSlats;
/** An outline is drawn on the half pixel, so its one-pixel line stays sharp. */
const hairline = 0.5;

const lightFill: Readonly<Record<WindowLight, string>> = {
  none: 'fill-rating-none',
  low: 'fill-rating-low',
  middle: 'fill-rating-middle',
  high: 'fill-rating-high',
};

const StreetWindow = ({
  x,
  y,
  day,
  begun,
}: {
  readonly x: number;
  readonly y: number;
  readonly day: CalendarYearDay | undefined;
  readonly begun: boolean;
}) => {
  const look =
    day === undefined ? ({ state: 'empty' } as const) : windowLookOf(day);
  if (look.state === 'lit') {
    const lit = look.slats * slatHeight;
    return (
      <>
        <rect
          className="fill-pane"
          height={windowHeight}
          width={windowWidth}
          x={x}
          y={y}
        />
        <rect
          className={lightFill[look.light]}
          height={lit}
          width={windowWidth}
          x={x}
          y={y + windowHeight - lit}
        />
      </>
    );
  }
  return begun ? (
    <rect
      className="fill-pane-empty"
      height={windowHeight}
      width={windowWidth}
      x={x}
      y={y}
    />
  ) : (
    <rect
      className="fill-none stroke-sill"
      height={windowHeight - 2 * hairline}
      width={windowWidth - 2 * hairline}
      x={x + hairline}
      y={y + hairline}
    />
  );
};

const House = ({
  month,
  dayOn,
  today,
}: {
  readonly month: JournalMonth;
  readonly dayOn: ReadonlyMap<JournalDate, CalendarYearDay>;
  readonly today: JournalDate;
}) => {
  const weeks = calendarWeeks(month);
  const height = weeks.length * (windowHeight + rowGap) - rowGap;
  return (
    <svg
      aria-hidden="true"
      className="block"
      height={height}
      shapeRendering="crispEdges"
      viewBox={`0 0 ${houseWidth} ${height}`}
      width={houseWidth}
    >
      {weeks.flatMap((week, row) =>
        week.map((date, column) =>
          date === undefined ? null : (
            <StreetWindow
              begun={date <= today}
              day={dayOn.get(date)}
              key={date}
              x={column * (windowWidth + columnGap)}
              y={row * (windowHeight + rowGap)}
            />
          ),
        ),
      )}
    </svg>
  );
};

/** A click that opens the month here, and not in another tab or window. */
const opensHere = (event: MouseEvent): boolean =>
  !event.defaultPrevented &&
  event.button === 0 &&
  !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);

const isWritten = (day: CalendarYearDay): boolean => dayWords(day) > 0;

const StreetMonth = ({
  month,
  dayOn,
  today,
  isNamed,
  onEnter,
}: {
  readonly month: JournalMonth;
  readonly dayOn: ReadonlyMap<JournalDate, CalendarYearDay>;
  readonly today: JournalDate;
  /** Whether this house carries the front's name for the zoom. */
  readonly isNamed: boolean;
  readonly onEnter: (month: JournalMonth) => void;
}) => {
  const dates = datesInMonth(month);
  const written = dates.filter((date) => {
    const day = dayOn.get(date);
    return day !== undefined && isWritten(day);
  }).length;
  const isThisMonth = month === journalMonthOf(today);
  return (
    <li className="flex">
      <Link
        // Back from a front, the address still names that month, and the
        // router would otherwise read this link as the current page.
        activeOptions={{ exact: true }}
        aria-current={isThisMonth ? 'date' : undefined}
        aria-label={`${journalMonthLabel(month)}, ${written} of ${dates.length} days written`}
        className={`group flex flex-1 flex-col ${focusRingClass}`}
        onClick={(event) => {
          if (opensHere(event)) {
            onEnter(month);
          }
        }}
        search={{ month }}
        to="/calendar"
        viewTransition={zoomIn}
      >
        {/* Every house stands on its own stretch of the ground, and the
            stretches meet, so the street is one line however it wraps. */}
        <span className="flex flex-1 items-end border-sill border-b-[3px]">
          {/* The outline and the name are on two elements, so the picture the
              browser takes of the named house for the zoom has no outline. */}
          <span className="block outline-offset-4 group-hover:outline-2 group-hover:outline-ink-muted">
            <span className={`block ${isNamed ? frontTransitionClass : ''}`}>
              <House dayOn={dayOn} month={month} today={today} />
            </span>
          </span>
        </span>
        <span
          className={`mt-2 block whitespace-nowrap text-sm ${isThisMonth ? 'font-semibold text-ink' : 'text-ink-muted group-hover:text-ink'}`}
        >
          {monthName(parseJournalDate(firstDateOfMonth(month)).month)}
        </span>
      </Link>
    </li>
  );
};

const YearStep = ({
  direction,
  year,
}: {
  readonly direction: StepDirection;
  readonly year: number | undefined;
}) => {
  const label = direction < 0 ? 'Previous year' : 'Next year';
  return year === undefined ? (
    <UnavailableStep direction={direction} label={label} />
  ) : (
    <ActionLink
      aria-label={label}
      search={{ year }}
      to="/calendar"
      variant="icon"
      viewTransition={pageTurn}
    >
      <StepGlyph direction={direction} />
    </ActionLink>
  );
};

const thousand = 1000;
const hundred = 100;
const tenThousand = 10_000;

/** "about 63,000 words": a year's count to the nearest thousand, or hundred. */
const aboutWords = (words: number): string => {
  if (words < thousand) {
    return `${journalNumberLabel(words)} word${words === 1 ? '' : 's'}`;
  }
  const step = words < tenThousand ? hundred : thousand;
  return `about ${journalNumberLabel(Math.round(words / step) * step)} words`;
};

/** "202 of 337 days written so far · about 63,000 words". */
const yearState = (view: CalendarYearView): string => {
  const thisYear = journalYearOf(view.today);
  if (view.year > thisYear) {
    return 'This year has not begun.';
  }
  const begun = monthsInYear(view.year)
    .flatMap(datesInMonth)
    .filter((date) => date <= view.today).length;
  const written = view.days.filter(isWritten);
  const words = written.reduce((sum, day) => sum + dayWords(day), 0);
  const days = `${written.length} of ${begun} days written${view.year === thisYear ? ' so far' : ''}`;
  return written.length === 0 ? days : `${days} · ${aboutWords(words)}`;
};

export const YearStreet = ({
  cameFrom,
  view,
}: {
  /** The month whose front the reader stepped back from, if they did. */
  readonly cameFrom: JournalMonth | undefined;
  readonly view: CalendarYearView;
}) => {
  // The house pressed, from the press until its front has taken the page.
  const [entering, setEntering] = useState<JournalMonth>();
  const named = entering ?? cameFrom;
  const dayOn = new Map(view.days.map((day) => [day.date, day]));
  const thisYear = journalYearOf(view.today);
  const earliestYear = journalYearOf(view.earliest ?? view.today);
  const previous = view.year - 1 >= earliestYear ? view.year - 1 : undefined;
  const next = isJournalYear(view.year + 1) ? view.year + 1 : undefined;
  // The name has to be on the house before the router takes its picture of
  // this page, which it does as soon as the front is loaded.
  const enter = (month: JournalMonth) => flushSync(() => setEntering(month));

  return (
    <PageFrame className="pt-6 pb-20 sm:pt-8">
      <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-2">
        <PeriodHeading
          line={
            view.year === thisYear ? null : (
              <ActionLink
                search={{ year: thisYear }}
                to="/calendar"
                variant="quiet"
                viewTransition={pageTurn}
              >
                Go to this year
              </ActionLink>
            )
          }
          steps={
            <>
              <YearStep direction={-1} year={previous} />
              <YearStep direction={1} year={next} />
            </>
          }
        >
          {view.year}
        </PeriodHeading>
        <WindowLegend className="pb-3" />
      </header>
      <p className="mt-2 text-ink-muted text-lg">{yearState(view)}</p>
      <ol
        aria-label={`Months of ${view.year}`}
        className="mt-14 grid grid-cols-[repeat(3,minmax(0,1fr))_auto] gap-y-10 sm:mt-24 sm:grid-cols-[repeat(5,minmax(0,1fr))_auto] lg:grid-cols-[repeat(11,minmax(0,1fr))_auto]"
      >
        {monthsInYear(view.year).map((month) => (
          <StreetMonth
            dayOn={dayOn}
            isNamed={month === named}
            key={month}
            month={month}
            onEnter={enter}
            today={view.today}
          />
        ))}
      </ol>
    </PageFrame>
  );
};
