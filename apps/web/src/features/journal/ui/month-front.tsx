/**
 * A month as the front of a house: a window for every day, a row for every
 * week, Monday first.
 *
 * The front shows whole weeks, so its first and last rows are filled out with
 * the neighbouring months' days, set back. A window is lit as high as the day
 * was written and in the colour it was rated (`window-light.ts`). A day that
 * has not begun is an outline, and today, while it is open, is seen into.
 *
 * Every window leads into its day's room. The window being entered takes the
 * room's name just before the step, so the browser grows that window into the
 * room (`zoom.ts`), and the window of the day in the address carries the name
 * from the start, so a room left for this front shrinks back into it.
 */

import { Link } from '@tanstack/react-router';
import { type ComponentProps, type MouseEvent, useState } from 'react';
import { flushSync } from 'react-dom';

import { focusRingClass } from '#/shared/ui/design-classes.ts';
import { dayWords } from '../activity.ts';
import { frontWeeks, type JournalMonth, journalMonthOf } from '../calendar.ts';
import { journalDateLabel } from '../day-label.ts';
import { energyOptions } from '../evening-labels.ts';
import { isoWeekNumber } from '../insights-range.ts';
import { type JournalDate, parseJournalDate } from '../journal-day.ts';
import { journalCountLabel } from '../journal-labels.ts';
import type { CalendarDay } from '../services/calendar-fns.ts';
import { windowLookOf } from '../window-light.ts';
import { DayWindow } from './day-window.tsx';
import { frontTransitionClass, roomTransitionClass, zoomIn } from './zoom.ts';

const weekdays = [
  ['Mon', 'Monday'],
  ['Tue', 'Tuesday'],
  ['Wed', 'Wednesday'],
  ['Thu', 'Thursday'],
  ['Fri', 'Friday'],
  ['Sat', 'Saturday'],
  ['Sun', 'Sunday'],
] as const;

type WindowLook = Pick<
  ComponentProps<typeof DayWindow>,
  'light' | 'slats' | 'state'
>;

const lookOf = (
  date: JournalDate,
  day: CalendarDay | undefined,
  today: JournalDate,
): WindowLook => {
  if (date === today && day?.closedAt === undefined) {
    return { state: 'open' };
  }
  const look: WindowLook =
    day === undefined ? { state: 'empty' } : windowLookOf(day);
  return look.state === 'empty' && date > today ? { state: 'future' } : look;
};

/** What a window says to a reader who cannot see it. */
const dayName = (
  date: JournalDate,
  day: CalendarDay | undefined,
  today: JournalDate,
): string => {
  const parts = [journalDateLabel(date)];
  if (date === today) {
    parts.push('today');
  } else if (date > today) {
    parts.push('future day');
  }
  parts.push(day?.hasEntry === true ? 'entry available' : 'no entry');
  const words = day === undefined ? 0 : dayWords(day);
  if (words > 0) {
    parts.push(journalCountLabel(words, 'word'));
  }
  const energy = energyOptions.find((option) => option.value === day?.energy);
  if (energy !== undefined) {
    parts.push(`energy ${energy.label.toLowerCase()}`);
  }
  return parts.join(', ');
};

/** A click that opens the day here, and not in another tab or window. */
const opensHere = (event: MouseEvent): boolean =>
  !event.defaultPrevented &&
  event.button === 0 &&
  !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);

const labelTone = (
  isToday: boolean,
  isMarked: boolean,
  inMonth: boolean,
): string => {
  if (isToday) {
    return 'font-semibold text-ink';
  }
  if (isMarked) {
    return 'text-ink';
  }
  return inMonth
    ? 'text-ink-muted group-hover:text-ink'
    : 'text-ink-faint group-hover:text-ink';
};

type FrontDayProps = {
  readonly date: JournalDate;
  readonly day: CalendarDay | undefined;
  readonly month: JournalMonth;
  readonly today: JournalDate;
  /** The day the front rests on, which assistive technology is told is current. */
  readonly isCurrent: boolean;
  /** The day in the address, framed. */
  readonly isMarked: boolean;
  /** Whether this window carries the room's name for the zoom. */
  readonly isNamed: boolean;
  readonly onEnter: (date: JournalDate) => void;
  readonly onPoint: (date: JournalDate | undefined) => void;
};

const FrontDay = ({
  date,
  day,
  month,
  today,
  isCurrent,
  isMarked,
  isNamed,
  onEnter,
  onPoint,
}: FrontDayProps) => {
  const inMonth = journalMonthOf(date) === month;
  const isToday = date === today;
  // What stands under a window is always a part of the window's spoken name,
  // so a reader who speaks to the browser can say what they see. That rules
  // out a short month name on a neighbouring month's day ("Nov 30"), which is
  // told by its faint number and its dimmed window instead, and a number
  // beside "Today".
  const label = isToday ? 'Today' : String(parseJournalDate(date).day);
  // Today keeps its plain address, as every other link to it does.
  const destination = isToday
    ? { to: '/' as const }
    : { to: '/day/$date' as const, params: { date } };

  return (
    <td className="p-0 pr-3 pb-4 align-top sm:pr-6 lg:pr-14">
      <Link
        {...destination}
        aria-current={isCurrent ? 'date' : undefined}
        aria-label={dayName(date, day, today)}
        className={`group block ${focusRingClass}`}
        onBlur={() => onPoint(undefined)}
        onClick={(event) => {
          if (opensHere(event)) {
            onEnter(date);
          }
        }}
        onFocus={() => onPoint(date)}
        onMouseEnter={() => onPoint(date)}
        viewTransition={zoomIn}
      >
        <DayWindow
          {...lookOf(date, day, today)}
          className={[
            'w-full outline-offset-4',
            isMarked
              ? 'outline-2 outline-ink'
              : 'group-hover:outline-2 group-hover:outline-ink-muted',
            inMonth ? '' : 'opacity-50',
            isNamed ? roomTransitionClass : '',
          ].join(' ')}
          size="front"
        />
        <span
          className={`mt-2.5 block whitespace-nowrap text-sm tabular-nums ${labelTone(isToday, isMarked, inMonth)}`}
        >
          {label}
        </span>
      </Link>
    </td>
  );
};

type MonthFrontProps = {
  readonly days: ReadonlyArray<CalendarDay>;
  readonly month: JournalMonth;
  readonly today: JournalDate;
  readonly current: JournalDate | undefined;
  readonly marked: JournalDate | undefined;
  /** Tells the page which day the pointer or the keyboard is on, if any. */
  readonly onPoint: (date: JournalDate | undefined) => void;
};

export const MonthFront = ({
  days,
  month,
  today,
  current,
  marked,
  onPoint,
}: MonthFrontProps) => {
  // The window pressed, from the press until its room has taken the page.
  const [entering, setEntering] = useState<JournalDate>();
  const named = entering ?? marked;
  const dayOn = new Map(days.map((day) => [day.date, day]));
  // The name has to be on the window before the router takes its picture of
  // this page, which it does as soon as the room is loaded.
  const enter = (date: JournalDate) => flushSync(() => setEntering(date));

  return (
    // The table is wider than the front by one gap between windows, so the
    // last window of a week ends where the frame does. The margins leave room
    // for a focused window's outline at either end of a row.
    <div className={`-mx-2 overflow-x-clip px-2 ${frontTransitionClass}`}>
      <table className="w-[calc(100%+0.75rem)] table-fixed border-separate border-spacing-0 sm:w-[calc(100%+1.5rem)] lg:w-[calc(100%+3.5rem)]">
        <caption className="sr-only">Days in this month</caption>
        <thead>
          <tr>
            <th className="w-11 max-sm:hidden" scope="col">
              <span className="sr-only">Week</span>
            </th>
            {weekdays.map(([short, long]) => (
              <th
                className="pb-2.5 text-left font-normal text-ink-muted text-sm"
                key={long}
                scope="col"
              >
                <span aria-hidden="true">{short}</span>
                <span className="sr-only">{long}</span>
              </th>
            ))}
          </tr>
        </thead>
        {/* The foot keeps the day last pointed at while the pointer crosses
            the wall between two windows, and goes back to its resting day
            only when the pointer leaves the front. */}
        {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: Nothing is activated here. The handler only notices the pointer leaving the windows, and a keyboard reader gets the same by moving focus off a window. */}
        <tbody onMouseLeave={() => onPoint(undefined)}>
          {frontWeeks(month).map((week) => {
            const [monday] = week;
            return monday === undefined ? null : (
              <tr key={monday}>
                <th
                  className="p-0 text-left align-top font-normal text-ink-muted text-sm tabular-nums max-sm:hidden"
                  scope="row"
                >
                  {/* As high as a window, so the number sits beside the glass. */}
                  <span className="flex h-[72px] items-center">
                    <span className="sr-only">Week </span>
                    {isoWeekNumber(monday)}
                  </span>
                </th>
                {week.map((date, weekday) =>
                  date === undefined ? (
                    <td
                      aria-hidden="true"
                      key={weekdays[weekday]?.[1] ?? weekday}
                    />
                  ) : (
                    <FrontDay
                      date={date}
                      day={dayOn.get(date)}
                      isCurrent={date === current}
                      isMarked={date === marked}
                      isNamed={date === named}
                      key={date}
                      month={month}
                      onEnter={enter}
                      onPoint={onPoint}
                      today={today}
                    />
                  ),
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
