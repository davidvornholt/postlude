/**
 * The calendar at a month: the month's house front, with the steps to the
 * months beside it, the way out to the year's street, and at the foot the day
 * the reader points at.
 */

import { useState } from 'react';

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
import {
  type JournalDate,
  latestJournalDate,
  parseJournalDate,
} from '../journal-day.ts';
import { journalMonthLabel as monthName } from '../journal-labels.ts';
import { pageTurn } from '../page-turn.ts';
import type { CalendarView } from '../services/calendar-fns.ts';
import { CalendarPreview } from './calendar-preview.tsx';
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

const MonthStep = ({
  direction,
  month,
}: {
  readonly direction: StepDirection;
  readonly month: JournalMonth | undefined;
}) => {
  const label = direction < 0 ? 'Previous month' : 'Next month';
  return month === undefined ? (
    <UnavailableStep direction={direction} label={label} />
  ) : (
    <ActionLink
      aria-label={label}
      search={{ month }}
      to="/calendar"
      variant="icon"
      viewTransition={pageTurn}
    >
      <StepGlyph direction={direction} />
    </ActionLink>
  );
};

/** The months a step can reach: back to the first written one, and any ahead. */
const monthsBeside = (view: CalendarView) => {
  const earliestMonth = journalMonthOf(view.earliest ?? view.today);
  const previous = shiftJournalMonth(view.month, -1);
  const next = shiftJournalMonth(view.month, 1);
  return {
    previous:
      previous !== undefined && previous >= earliestMonth
        ? previous
        : undefined,
    next:
      next !== undefined && next <= journalMonthOf(latestJournalDate)
        ? next
        : undefined,
  };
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
  const thisMonth = journalMonthOf(view.today);
  // Where the front rests with nothing pointed at: the day in the address, or
  // today on the month that holds it.
  const resting = marked ?? (view.month === thisMonth ? view.today : undefined);
  const { previous, next } = monthsBeside(view);
  const first = firstDateOfMonth(view.month);
  const year = journalYearOf(first);

  return (
    <PageFrame className="pt-6 sm:pt-8">
      <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-2">
        <PeriodHeading
          line={
            <>
              <ActionLink
                search={{ month: view.month, year }}
                to="/calendar"
                variant="quiet"
                viewTransition={zoomOut}
              >
                The year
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
              <MonthStep direction={-1} month={previous} />
              <MonthStep direction={1} month={next} />
            </>
          }
        >
          {monthName(parseJournalDate(first).month)}{' '}
          <span className="text-ink-muted">{year}</span>
        </PeriodHeading>
        <WindowLegend className="pb-3" />
      </header>
      <div className="mt-5">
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
