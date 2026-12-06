/**
 * The days of a week or a month, each as its own window.
 *
 * A week is short enough to read day by day, so each of its seven days stands
 * large with what the evening left: how much was written, when the day was
 * closed and how it was rated. On a phone the seven lie under one another,
 * because seven columns there leave no room for a word. A month is a strip of
 * small windows, one a day, as a look at the whole before the questions.
 *
 * Every day that has begun is a link to its page.
 */

import { focusRingClass } from '#/shared/ui/design-classes.ts';
import { dayWords } from '../activity.ts';
import { journalDateLabel } from '../day-label.ts';
import { clockLabel } from '../insights-clock.ts';
import {
  energyLabel,
  progressLabel,
  repeatDayLabel,
  weekdayAbbreviation,
} from '../insights-labels.ts';
import type { SheetDay } from '../insights-view.ts';
import { type JournalDate, parseJournalDate } from '../journal-day.ts';
import { journalCountLabel } from '../journal-labels.ts';
import { windowLookOf } from '../window-light.ts';
import { DayLink } from './day-link.tsx';
import { DayWindow, type DayWindowSize } from './day-window.tsx';

const SheetWindow = ({
  day,
  today,
  size,
  className,
}: {
  readonly day: SheetDay;
  readonly today: JournalDate;
  readonly size: DayWindowSize;
  readonly className: string;
}) => {
  if (day.date > today) {
    return <DayWindow className={className} size={size} state="future" />;
  }
  const look = windowLookOf(day);
  return look.state === 'lit' ? (
    <DayWindow
      className={className}
      light={look.light}
      size={size}
      slats={look.slats}
      state="lit"
    />
  ) : (
    <DayWindow className={className} size={size} state="empty" />
  );
};

/** How the day was rated, in the words the evening offers: "Fresh · A lot · Yes". */
const ratingsOf = (day: SheetDay): string =>
  [
    day.energy === null ? '' : energyLabel(day.energy),
    day.progress === null ? '' : progressLabel(day.progress),
    day.repeatDay === null ? '' : repeatDayLabel(day.repeatDay),
  ]
    .filter((label) => label !== '')
    .join(' · ');

const closedLine = (day: SheetDay): string => {
  if (day.closeMinute !== null) {
    return `Closed ${clockLabel(day.closeMinute)}`;
  }
  return day.closed ? 'Closed later' : 'Not closed';
};

const dayName = (date: JournalDate): string =>
  `${weekdayAbbreviation(date)} ${parseJournalDate(date).day}`;

const WeekDay = ({
  day,
  today,
}: {
  readonly day: SheetDay;
  readonly today: JournalDate;
}) => {
  const future = day.date > today;
  const words = dayWords(day);
  const ratings = ratingsOf(day);
  const lines = future
    ? []
    : [
        words > 0 ? journalCountLabel(words, 'word') : 'Not written',
        closedLine(day),
        ...(ratings === '' ? [] : [ratings]),
      ];
  const picture = (
    <SheetWindow
      className="w-11 shrink-0 sm:w-full"
      day={day}
      size="fluid"
      today={today}
    />
  );
  return (
    <li className="flex items-start gap-4 sm:block">
      {future ? (
        <>
          {picture}
          <p className="text-ink-muted text-sm sm:mt-4">{dayName(day.date)}</p>
        </>
      ) : (
        <DayLink
          className={`group flex min-w-0 flex-1 items-start gap-4 sm:block ${focusRingClass}`}
          date={day.date}
          today={today}
          variant="text"
        >
          {picture}
          <span className="block min-w-0 sm:mt-4">
            <span className="block font-medium text-ink text-sm underline-offset-4 group-hover:underline">
              {dayName(day.date)}
            </span>
            {lines.map((line) => (
              <span
                className="block text-ink-muted text-xs tabular-nums leading-relaxed"
                key={line}
              >
                {line}
              </span>
            ))}
          </span>
        </DayLink>
      )}
    </li>
  );
};

export const WeekSheet = ({
  days,
  today,
}: {
  readonly days: ReadonlyArray<SheetDay>;
  readonly today: JournalDate;
}) => (
  <ol className="grid gap-x-4 gap-y-6 sm:grid-cols-7">
    {days.map((day) => (
      <WeekDay day={day} key={day.date} today={today} />
    ))}
  </ol>
);

/*
 * A month's windows share one line on a wide page, however many days the
 * month has, and wrap to two lines on a tablet and three on a phone. Each
 * window is a link, so the lines are cut where a window would otherwise get
 * narrower than a finger needs (24 px from one to the next).
 */
export const MonthSheet = ({
  days,
  today,
}: {
  readonly days: ReadonlyArray<SheetDay>;
  readonly today: JournalDate;
}) => (
  <ol className="grid grid-cols-[repeat(11,minmax(0,1fr))] gap-x-1 gap-y-4 sm:grid-cols-[repeat(16,minmax(0,1fr))] lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none lg:gap-x-1.5">
    {days.map((day) => (
      <li key={day.date}>
        {day.date > today ? (
          <SheetWindow
            className="w-full"
            day={day}
            size="small"
            today={today}
          />
        ) : (
          <DayLink
            className={`block ${focusRingClass}`}
            date={day.date}
            label={journalDateLabel(day.date)}
            today={today}
            variant="text"
          >
            <SheetWindow
              className="w-full"
              day={day}
              size="small"
              today={today}
            />
          </DayLink>
        )}
      </li>
    ))}
  </ol>
);
