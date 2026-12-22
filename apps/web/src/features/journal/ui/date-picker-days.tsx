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
import {
  type WindowLight,
  windowLookOf,
  windowWords,
} from '../window-light.ts';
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

/** What a day's link says to a reader who cannot see its light. */
const linkName = (
  date: JournalDate,
  days: YearDays | undefined,
  today: JournalDate,
): string => {
  const day = days?.get(date);
  const parts = [`Show ${journalDateLabel(date)}`];
  if (date === today) {
    parts.push('today');
  } else if (date > today) {
    parts.push('future day');
  }
  const shown = day === undefined ? [] : windowWords(day);
  parts.push(...shown);
  if (days !== undefined && shown.length === 0) {
    parts.push('no words');
  }
  return parts.join(', ');
};

const PickerDay = ({
  date,
  days,
  today,
  isPicked,
  className = '',
  onGo,
}: {
  readonly date: JournalDate;
  /** The year's days, once they are read. */
  readonly days: YearDays | undefined;
  readonly today: JournalDate;
  readonly isPicked: boolean;
  /** Places it in the grid. */
  readonly className?: string | undefined;
  readonly onGo: () => void;
}) => {
  const day = days?.get(date);
  const look =
    day === undefined ? ({ state: 'empty' } as const) : windowLookOf(day);
  const unlit =
    date > today
      ? 'border border-sill text-ink-muted'
      : 'bg-pane-empty text-ink';
  return (
    <Link
      aria-current={isPicked ? 'date' : undefined}
      aria-label={linkName(date, days, today)}
      className={[
        'relative flex h-9 items-center justify-center text-sm tabular-nums outline-offset-2 sm:h-8',
        look.state === 'lit' ? 'bg-pane text-on-pane' : unlit,
        date === today ? 'font-semibold' : '',
        isPicked
          ? // Its frame looks like the focus ring, so focus adds one inside.
            'outline-2 outline-ink focus-visible:inset-ring-2 focus-visible:inset-ring-current'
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
        days={days}
        isPicked={date === picked}
        key={date}
        onGo={() => onGo(date)}
        today={today}
      />
    ))}
  </div>
);
