/**
 * The foot of a month's front: the day the reader points at, in a few lines.
 *
 * It says which day it is, whether the day is open or when it was closed, how
 * much was written, and how the day opens, in the writer's own words or in the
 * agent's brief of it. With no day pointed at, it rests on the day in the
 * address or on today, and on a month that holds neither it sums up the month.
 * From a tablet up it stays at the foot of the window, in reach of every row
 * of the front, and it keeps a height of its own so the page below a row does
 * not move as the pointer crosses the windows.
 */

import { dayWords } from '../activity.ts';
import { type JournalMonth, journalMonthOf } from '../calendar.ts';
import { journalDateLabel } from '../day-label.ts';
import { energyOptions } from '../evening-labels.ts';
import type { JournalDate } from '../journal-day.ts';
import { journalCountLabel } from '../journal-labels.ts';
import { journalLanguage } from '../journal-language.ts';
import type { CalendarDay } from '../services/calendar-fns.ts';
import { CompactDayBrief } from './day-brief.tsx';

/**
 * An unwritten day reads by where it falls: today is still being lived and a
 * day ahead has not come yet, so only a past day can have gone unwritten.
 */
const unwrittenWording = (date: JournalDate, today: JournalDate): string => {
  if (date === today) {
    return 'Nothing written yet today.';
  }
  return date > today
    ? 'Nothing written for this day yet.'
    : 'Nothing was written on this day.';
};

/** "Closed 22:10 · 231 words · Fresh", or as much of that as the day has. */
const dayState = (
  day: CalendarDay | undefined,
  date: JournalDate,
  today: JournalDate,
): string => {
  const open = date === today && day?.closedAt === undefined;
  const words = day === undefined ? 0 : dayWords(day);
  const energy = energyOptions.find((option) => option.value === day?.energy);
  const parts: Array<string> = [];
  if (day?.closedAt !== undefined) {
    parts.push(`Closed ${day.closedAt}`);
  } else if (open) {
    parts.push('Open');
  }
  if (words > 0) {
    const count = journalCountLabel(words, 'word');
    parts.push(open ? `${count} so far` : count);
  }
  if (energy !== undefined) {
    parts.push(energy.label);
  }
  if (parts.length > 0) {
    return parts.join(' · ');
  }
  return date > today ? 'Not begun' : 'Not written';
};

const DayWords = ({
  day,
  date,
  today,
}: {
  readonly day: CalendarDay | undefined;
  readonly date: JournalDate;
  readonly today: JournalDate;
}) => {
  if (day === undefined || !day.hasEntry) {
    return <p className="text-ink-muted">{unwrittenWording(date, today)}</p>;
  }
  if (day.brief !== undefined) {
    return <CompactDayBrief brief={day.brief} />;
  }
  if (day.snippet === '') {
    return (
      <p className="text-ink-muted">
        {day.hasScripture
          ? 'A scripture passage or topic was noted.'
          : 'This day contains Markdown without readable prose.'}
      </p>
    );
  }
  return (
    <p
      className="line-clamp-2 hyphens-auto font-serif text-ink text-lg leading-snug"
      lang={journalLanguage}
    >
      {day.snippet}
    </p>
  );
};

/** What a month holds, for a front with no day to rest on. */
const monthState = (
  days: ReadonlyArray<CalendarDay>,
  month: JournalMonth,
): string => {
  const written = days.filter(
    (day) => journalMonthOf(day.date) === month && dayWords(day) > 0,
  );
  if (written.length === 0) {
    return 'Nothing was written in this month.';
  }
  const words = written.reduce((sum, day) => sum + dayWords(day), 0);
  return `${journalCountLabel(written.length, 'day')} written · ${journalCountLabel(words, 'word')}`;
};

/**
 * The foot is a picture of its own in a view transition. Where it lies over a
 * row of the front, the front's picture would otherwise be drawn above it for
 * as long as a zoom lasts, and drop behind it when the zoom ends.
 */
const footTransitionClass = '[view-transition-name:front-foot]';

type CalendarPreviewProps = {
  /** The day shown, or none when the front has no day to rest on. */
  readonly date: JournalDate | undefined;
  readonly days: ReadonlyArray<CalendarDay>;
  readonly month: JournalMonth;
  readonly today: JournalDate;
};

export const CalendarPreview = ({
  date,
  days,
  month,
  today,
}: CalendarPreviewProps) => {
  const day = days.find((candidate) => candidate.date === date);
  return (
    <aside
      aria-label="Selected day"
      // It is wider than the front by the margin the front leaves for a
      // window's sill and outline, so it covers those too where it lies over
      // a row.
      className={`${footTransitionClass} -mx-2 grid content-start gap-x-10 gap-y-2 bg-background px-2 pt-4 pb-6 sm:sticky sm:bottom-0 sm:min-h-32 sm:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] sm:pl-13`}
    >
      {date === undefined ? (
        <p className="text-ink-muted">{monthState(days, month)}</p>
      ) : (
        <>
          <div>
            <h2 className="font-semibold text-ink">{journalDateLabel(date)}</h2>
            <p className="mt-0.5 text-ink-muted text-sm">
              {dayState(day, date, today)}
            </p>
          </div>
          <DayWords date={date} day={day} today={today} />
        </>
      )}
    </aside>
  );
};
