/**
 * The calendar at a month: the month's house front, with the steps to the
 * months beside it and to the same month a year away, the jump to any date,
 * the way out to the year's street, and at the foot the day
 * the reader points at.
 */

import { useEffect, useRef, useState } from 'react';

import { ActionLink } from '#/shared/ui/action-link.tsx';
import { PageFrame } from '#/shared/ui/page-frame.tsx';
import {
  firstDateOfMonth,
  frontWeeks,
  type JournalMonth,
  journalMonthOf,
  journalYearOf,
  shiftJournalMonth,
} from '../calendar.ts';
import { type JournalDate, parseJournalDate } from '../journal-day.ts';
import { journalMonthLabel as monthName } from '../journal-labels.ts';
import { pageTurn } from '../page-turn.ts';
import type { CalendarView } from '../services/calendar-fns.ts';
import { CalendarPreview } from './calendar-preview.tsx';
import { DatePicker } from './date-picker.tsx';
import { MonthFront } from './month-front.tsx';
import {
  PeriodHeading,
  type StepDirection,
  StepGlyph,
  UnavailableStep,
} from './period-heading.tsx';
import { useLiveCalendar } from './use-live-calendar.ts';
import { WindowLegend } from './window-legend.tsx';
import { zoomOut } from './zoom.ts';

/** A step from this month to another, by one month or by a whole year. */
const MonthStep = ({
  label,
  month,
  ...arrow
}: {
  readonly direction: StepDirection;
  readonly label: string;
  readonly leap?: boolean;
  readonly month: JournalMonth | undefined;
}) =>
  month === undefined ? (
    <UnavailableStep {...arrow} label={label} />
  ) : (
    <ActionLink
      aria-label={label}
      search={{ month }}
      to="/calendar"
      variant="icon"
      viewTransition={pageTurn}
    >
      <StepGlyph {...arrow} />
    </ActionLink>
  );

const monthsPerYear = 12;

/** The first written month, or this one while nothing is written. */
const earliestMonth = (view: CalendarView): JournalMonth =>
  journalMonthOf(view.earliest ?? view.today);

/**
 * The month `distance` months away, if a step can reach it: back to the first
 * written one, and any ahead.
 */
const reachableMonth = (
  view: CalendarView,
  distance: number,
): JournalMonth | undefined => {
  const month = shiftJournalMonth(view.month, distance);
  return month === undefined || (distance < 0 && month < earliestMonth(view))
    ? undefined
    : month;
};

/**
 * Moves focus to the window of a day the date picker went to, once the front
 * shows it, so one more press of Enter opens the day.
 */
const useArrival = (marked: JournalDate | undefined) => {
  const frontRef = useRef<HTMLDivElement>(null);
  const [arriving, setArriving] = useState<JournalDate>();
  useEffect(() => {
    if (arriving === undefined || arriving !== marked) {
      return;
    }
    frontRef.current
      ?.querySelector<HTMLElement>('[aria-current="date"]')
      ?.focus();
    setArriving(undefined);
  }, [arriving, marked]);
  return { frontRef, setArriving };
};

export const CalendarPage = ({
  requestedDay,
  view: initial,
}: {
  readonly requestedDay: JournalDate | undefined;
  readonly view: CalendarView;
}) => {
  const view = useLiveCalendar(initial);
  // The day under the pointer or the keyboard, while there is one.
  const [pointed, setPointed] = useState<JournalDate>();
  const shown = new Set(frontWeeks(view.month).flat());
  const marked =
    requestedDay !== undefined && shown.has(requestedDay)
      ? requestedDay
      : undefined;
  const { frontRef, setArriving } = useArrival(marked);
  const thisMonth = journalMonthOf(view.today);
  // Where the front rests with nothing pointed at: the day in the address, or
  // today on the month that holds it.
  const resting = marked ?? (view.month === thisMonth ? view.today : undefined);
  const first = firstDateOfMonth(view.month);
  const year = journalYearOf(first);

  return (
    <PageFrame className="pt-6 sm:pt-8">
      <header className="relative flex flex-wrap items-end justify-between gap-x-10 gap-y-2">
        <PeriodHeading
          longLine={true}
          line={
            <>
              <DatePicker
                earliest={earliestMonth(view)}
                month={view.month}
                onGo={(target) =>
                  setArriving(target.kind === 'day' ? target.date : undefined)
                }
                today={view.today}
              />
              <ActionLink
                search={{ month: view.month, year }}
                to="/calendar"
                variant="quiet"
                viewTransition={zoomOut}
              >
                Whole year
              </ActionLink>
              {view.month === thisMonth ? null : (
                <ActionLink
                  search={{ day: view.today, month: thisMonth }}
                  to="/calendar"
                  variant="quiet"
                  viewTransition={pageTurn}
                >
                  Go to today
                </ActionLink>
              )}
            </>
          }
          steps={
            <>
              <MonthStep
                direction={-1}
                label="Previous year"
                leap={true}
                month={reachableMonth(view, -monthsPerYear)}
              />
              <MonthStep
                direction={-1}
                label="Previous month"
                month={reachableMonth(view, -1)}
              />
              <MonthStep
                direction={1}
                label="Next month"
                month={reachableMonth(view, 1)}
              />
              <MonthStep
                direction={1}
                label="Next year"
                leap={true}
                month={reachableMonth(view, monthsPerYear)}
              />
            </>
          }
        >
          {monthName(parseJournalDate(first).month)}{' '}
          <span className="text-ink-muted">{year}</span>
        </PeriodHeading>
        <WindowLegend className="pb-3" />
      </header>
      <div className="mt-5" ref={frontRef}>
        <MonthFront
          current={resting}
          days={view.days}
          marked={marked}
          month={view.month}
          onPoint={setPointed}
          today={view.today}
        />
      </div>
      <CalendarPreview
        date={pointed ?? resting}
        days={view.days}
        month={view.month}
        today={view.today}
      />
    </PageFrame>
  );
};
