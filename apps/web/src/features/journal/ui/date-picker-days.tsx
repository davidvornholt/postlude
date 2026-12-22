/**
 * A month in the date picker: a small window for every day, with its number on
 * the glass and its light along the sill, so a day is found by its date or by
 * how it looks. Each leads to the calendar with that day framed.
 */

import { Link } from '@tanstack/react-router';

import { focusRingClass } from '#/shared/ui/design-classes.ts';
import {
  calendarWeekdayIndex,
  datesInMonth,
  type JournalMonth,
  journalMonthOf,
} from '../calendar.ts';
import { journalDateLabel } from '../day-label.ts';
import { type JournalDate, parseJournalDate } from '../journal-day.ts';
import { pageTurn } from '../page-turn.ts';
import type { CalendarYearDay } from '../services/calendar-fns.ts';
import { type WindowLight, windowLookOf } from '../window-light.ts';
import type { YearDays } from './use-year-days.ts';
import { opensHere } from './zoom.ts';

const weekdayInitials = [
  ['Monday', 'M'],
  ['Tuesday', 'T'],
  ['Wednesday', 'W'],
  ['Thursday', 'T'],
  ['Friday', 'F'],
  ['Saturday', 'S'],
  ['Sunday', 'S'],
] as const;

const lightClass: Readonly<Record<WindowLight, string>> = {
  none: 'bg-rating-none',
  low: 'bg-rating-low',
  middle: 'bg-rating-middle',
  high: 'bg-rating-high',
};

/** Up to this many slats, a window's light is a hair along its sill. */
const fewSlats = 2;
/** Up to this many, half as high as it gets. */
const someSlats = 5;

/** The light is taller for more words, and always clear of the number. */
const lightHeight = (slats: number): string => {
  if (slats <= fewSlats) {
    return 'h-[2px]';
  }
  return slats <= someSlats ? 'h-[4px]' : 'h-[6px]';
};

/** The column of the month's first day, Monday first. */
const firstColumn = [
  '',
  'col-start-2',
  'col-start-3',
  'col-start-4',
  'col-start-5',
  'col-start-6',
  'col-start-7',
] as const;

const PickerDay = ({
  date,
  day,
  today,
  isPicked,
  className = '',
  onGo,
}: {
  readonly date: JournalDate;
  readonly day: CalendarYearDay | undefined;
  readonly today: JournalDate;
  readonly isPicked: boolean;
  /** Places it in the grid. */
  readonly className?: string | undefined;
  readonly onGo: () => void;
}) => {
  const look =
    day === undefined ? ({ state: 'empty' } as const) : windowLookOf(day);
  const unlit =
    date > today
      ? 'border border-sill text-ink-muted'
      : 'bg-pane-empty text-ink';
  return (
    <Link
      aria-current={isPicked ? 'date' : undefined}
      aria-label={`Show ${journalDateLabel(date)}`}
      className={[
        'relative flex h-9 items-center justify-center text-sm tabular-nums outline-offset-2 sm:h-8',
        look.state === 'lit' ? 'bg-pane text-on-pane' : unlit,
        date === today ? 'font-semibold' : '',
        isPicked
          ? 'outline-2 outline-ink'
          : 'hover:outline-2 hover:outline-ink-muted',
        focusRingClass,
        className,
      ].join(' ')}
      onClick={(event) => {
        if (opensHere(event)) {
          onGo();
        }
      }}
      preload={false}
      search={{ day: date, month: journalMonthOf(date) }}
      to="/calendar"
      viewTransition={pageTurn}
    >
      {look.state === 'lit' ? (
        <span
          aria-hidden="true"
          className={`absolute inset-x-0 bottom-0 ${lightHeight(look.slats)} ${lightClass[look.light]}`}
        />
      ) : null}
      {parseJournalDate(date).day}
    </Link>
  );
};

export const DatePickerDays = ({
  days,
  month,
  picked,
  today,
  onGo,
}: {
  /** The year's days, once they are read. */
  readonly days: YearDays | undefined;
  readonly month: JournalMonth;
  readonly picked: JournalDate | undefined;
  readonly today: JournalDate;
  readonly onGo: (date: JournalDate) => void;
}) => (
  // Room for six weeks in every month, so the panel keeps its height.
  <div className="grid grid-cols-7 grid-rows-[1rem_repeat(6,2.25rem)] gap-1 sm:grid-rows-[1rem_repeat(6,2rem)]">
    {weekdayInitials.map(([weekday, initial]) => (
      <span
        aria-hidden="true"
        className="text-center text-ink-muted text-xs"
        key={weekday}
      >
        {initial}
      </span>
    ))}
    {datesInMonth(month).map((date, index) => (
      <PickerDay
        className={index === 0 ? firstColumn[calendarWeekdayIndex(date)] : ''}
        date={date}
        day={days?.get(date)}
        isPicked={date === picked}
        key={date}
        onGo={() => onGo(date)}
        today={today}
      />
    ))}
  </div>
);
