/**
 * The whole journal as one street, on the search page: a row of twelve
 * houses for every year, the newest first, and a window for every day.
 *
 * Before anything is asked, every window shows its day's own light
 * (`window-light.ts`). An answer puts out every light except those of the
 * days that hold the words, so the street shows when the words were written:
 * in one week, every spring, or not since last year. The lights go out from
 * the left of the street to its right, and come back the same way when the
 * reader starts on other words.
 *
 * A window here is a few pixels wide, too small to press. A house that holds
 * a found day is a button instead, and lists that month's days alone. That
 * is how the reader gets to days the list had no room for. Houses with
 * nothing found, and all of them before an answer, are pictures.
 */

import type { MouseEvent } from 'react';
import { focusRingClass } from '#/shared/ui/design-classes.ts';
import {
  calendarWeeks,
  firstDateOfMonth,
  type JournalMonth,
  journalMonthLabel,
  journalMonthOf,
  journalYearOf,
  monthsInYear,
} from '../calendar.ts';
import { type JournalDate, parseJournalDate } from '../journal-day.ts';
import {
  journalCountLabel,
  journalMonthLabel as monthName,
} from '../journal-labels.ts';
import type { SearchResults } from '../search-contract.ts';
import { foundWindowLook } from '../search-window.ts';
import type {
  CalendarYearDay,
  JournalStreetView,
} from '../services/calendar-fns.ts';
import { type WindowLight, windowLookOf } from '../window-light.ts';

/** The light's colour, set as the text colour so the light can draw in it. */
const lightColor: Readonly<Record<WindowLight, string>> = {
  none: 'text-rating-none',
  low: 'text-rating-low',
  middle: 'text-rating-middle',
  high: 'text-rating-high',
};

/*
 * A window is 5 by 8 pixels, and 8 by 16 on a wide screen, where twelve
 * houses have the room. On the wide screen its light stands as high as the
 * day's slats, two pixels to a slat. The small window shows two slats as one
 * step of two pixels, because a single slat would be a pixel high. Each class
 * is written out in full so the stylesheet generator can find it.
 */
const windowSize = 'block h-[8px] w-[5px] xl:h-[16px] xl:w-[8px]';
const smallLights = [
  'bg-[linear-gradient(to_top,currentColor_2px,transparent_2px)]',
  'bg-[linear-gradient(to_top,currentColor_4px,transparent_4px)]',
  'bg-[linear-gradient(to_top,currentColor_6px,transparent_6px)]',
  'bg-[linear-gradient(to_top,currentColor_8px,transparent_8px)]',
] as const;
const wideLights = [
  'xl:bg-[linear-gradient(to_top,currentColor_2px,transparent_2px)]',
  'xl:bg-[linear-gradient(to_top,currentColor_4px,transparent_4px)]',
  'xl:bg-[linear-gradient(to_top,currentColor_6px,transparent_6px)]',
  'xl:bg-[linear-gradient(to_top,currentColor_8px,transparent_8px)]',
  'xl:bg-[linear-gradient(to_top,currentColor_10px,transparent_10px)]',
  'xl:bg-[linear-gradient(to_top,currentColor_12px,transparent_12px)]',
  'xl:bg-[linear-gradient(to_top,currentColor_14px,transparent_14px)]',
  'xl:bg-[linear-gradient(to_top,currentColor_16px,transparent_16px)]',
] as const;
const slatsPerSmallStep = 2;

/** How high a window's light stands, at both of the sizes a window has. */
const lightHeight = (slats: number): string =>
  `${smallLights[Math.ceil(slats / slatsPerSmallStep) - 1] ?? ''} ${wideLights[slats - 1] ?? ''}`;

/*
 * A light changes over a third of a second. It waits its turn first: a house
 * further along the street starts later, and so does a window further along
 * its week, which makes the change cross the street from left to right. A
 * reader who asks for less motion gets the change at once.
 */
const lightChange =
  'motion-safe:transition-colors motion-safe:duration-300 motion-safe:ease-standard motion-safe:delay-[calc(var(--street-house)*30ms_+_var(--street-column)*6ms)]';
const housePlaces = [
  '[--street-house:0]',
  '[--street-house:1]',
  '[--street-house:2]',
  '[--street-house:3]',
  '[--street-house:4]',
  '[--street-house:5]',
  '[--street-house:6]',
  '[--street-house:7]',
  '[--street-house:8]',
  '[--street-house:9]',
  '[--street-house:10]',
  '[--street-house:11]',
] as const;
const columnPlaces = [
  '[--street-column:0]',
  '[--street-column:1]',
  '[--street-column:2]',
  '[--street-column:3]',
  '[--street-column:4]',
  '[--street-column:5]',
  '[--street-column:6]',
] as const;

const shortNameLength = 3;

/** What the street shows: every day's own light, or an answer's days alone. */
type StreetLights = {
  readonly dayOn: ReadonlyMap<JournalDate, CalendarYearDay>;
  /** The days an answer found. Undefined while nothing is asked. */
  readonly found: ReadonlySet<JournalDate> | undefined;
  /** The month of the oldest day the street shows. No house stands before it. */
  readonly firstMonth: JournalMonth;
  readonly today: JournalDate;
};

/** A found day is lit even when nothing of it would light a window. */
const lookOn = (date: JournalDate, lights: StreetLights, isFound: boolean) => {
  const day = lights.dayOn.get(date);
  if (isFound) {
    return foundWindowLook(day);
  }
  return day === undefined ? undefined : windowLookOf(day);
};

const windowClass = (date: JournalDate, lights: StreetLights): string => {
  const isFound = lights.found?.has(date) === true;
  const look = lookOn(date, lights, isFound);
  if (look?.state !== 'lit') {
    return date > lights.today ? 'border border-sill' : 'bg-pane-empty';
  }
  // A light that is out leaves its window looking like one that was never
  // lit, in both colour schemes.
  const shining = lights.found === undefined || isFound;
  return `${lightHeight(look.slats)} ${lightChange} ${shining ? `bg-pane ${lightColor[look.light]}` : 'bg-pane-empty text-transparent'}`;
};

const House = ({
  lights,
  month,
}: {
  readonly lights: StreetLights;
  readonly month: JournalMonth;
}) => (
  <span className="grid grid-cols-7 gap-[2px]">
    {calendarWeeks(month).flatMap((week, row) =>
      week.map((date, column) =>
        date === undefined ? (
          // eslint-disable-next-line react/no-array-index-key -- A place in the month's grid with no day in it has nothing else to be told by, and the grid of a month never reorders.
          <span key={`${row}-${column}`} />
        ) : (
          <span
            className={`${windowSize} ${columnPlaces[column] ?? ''} ${windowClass(date, lights)}`}
            key={date}
          />
        ),
      ),
    )}
  </span>
);

type StreetMonthProps = {
  readonly formId: string;
  readonly lights: StreetLights;
  readonly month: JournalMonth;
  /** How many found days the month holds. */
  readonly foundDays: number;
  /** Whether the list is narrowed to this month. */
  readonly isChosen: boolean;
  /**
   * Whether the month's short name stands under the house. Only the newest
   * year's houses are named, because every year stands in the same order.
   */
  readonly isNamed: boolean;
  readonly place: number;
  readonly onChoose: (month: JournalMonth | undefined) => void;
};

// Every house stands on its own stretch of the ground, and the stretches
// meet, so the street is one line however it wraps.
const groundClass = 'flex flex-1 items-end border-sill border-b-2';
const nameClass = 'mt-1.5 block text-ink-muted text-xs';

const StreetMonth = ({
  formId,
  lights,
  month,
  foundDays,
  isChosen,
  isNamed,
  place,
  onChoose,
}: StreetMonthProps) => {
  const shortName = monthName(
    parseJournalDate(firstDateOfMonth(month)).month,
  ).slice(0, shortNameLength);
  if (foundDays === 0) {
    return (
      <span
        aria-hidden="true"
        className={`flex flex-col ${housePlaces[place] ?? ''}`}
      >
        <span className={groundClass}>
          {month < lights.firstMonth ? null : (
            <House lights={lights} month={month} />
          )}
        </span>
        {isNamed ? <span className={nameClass}>{shortName}</span> : null}
      </span>
    );
  }
  const choose = (event: MouseEvent) => {
    // Without scripts the button submits the search form with its month.
    event.preventDefault();
    onChoose(isChosen ? undefined : month);
  };
  return (
    <button
      aria-pressed={isChosen}
      className={`group flex cursor-pointer flex-col text-left ${housePlaces[place] ?? ''} ${focusRingClass}`}
      form={formId}
      name="month"
      onClick={choose}
      type="submit"
      value={month}
    >
      <span className={groundClass}>
        <span
          className={`block outline-offset-4 ${isChosen ? 'outline-ink outline-2' : 'group-hover:outline-ink-muted group-hover:outline-2'}`}
        >
          <House lights={lights} month={month} />
        </span>
      </span>
      {/* The short name is what a reader sees, and the spoken name begins
          with it, so a reader who speaks to the browser can say it. */}
      {isNamed ? (
        <span aria-hidden="true" className={nameClass}>
          {shortName}
        </span>
      ) : null}
      <span className="sr-only">
        {`${journalMonthLabel(month)}, ${journalCountLabel(foundDays, 'day')} found`}
      </span>
    </button>
  );
};

type SearchStreetProps = {
  /** The answer whose days stay lit. Undefined while nothing is asked. */
  readonly answer: SearchResults | undefined;
  readonly formId: string;
  readonly street: JournalStreetView;
  /** Lists one month's days alone, or every day again. */
  readonly onChoose: (month: JournalMonth | undefined) => void;
};

export const SearchStreet = ({
  answer,
  formId,
  street,
  onChoose,
}: SearchStreetProps) => {
  // The street runs from the first written day to today. A day found through
  // its report alone can be older than that, and a day written after this
  // page was loaded can be newer. Each needs a house too.
  const firstWritten = street.earliest ?? street.today;
  const shown = [firstWritten, street.today, ...(answer?.found ?? [])].sort(
    (a, b) => a.localeCompare(b),
  );
  const firstDay = shown[0] ?? firstWritten;
  const lastDay = shown.at(-1) ?? street.today;
  const lights: StreetLights = {
    dayOn: new Map(street.days.map((day) => [day.date, day])),
    found: answer === undefined ? undefined : new Set(answer.found),
    firstMonth: journalMonthOf(firstDay),
    today: street.today,
  };
  const foundIn = new Map<JournalMonth, number>();
  for (const date of answer?.found ?? []) {
    const month = journalMonthOf(date);
    foundIn.set(month, (foundIn.get(month) ?? 0) + 1);
  }
  const lastYear = journalYearOf(lastDay);
  const years = Array.from(
    { length: lastYear - journalYearOf(firstDay) + 1 },
    (_unused, index) => lastYear - index,
  );

  return (
    <div className="mt-8 flex flex-col gap-y-7 xl:gap-y-5">
      {years.map((year) => (
        // A year is one row of twelve houses, and two rows of six on a
        // phone. On a wide screen the year stands on the ground before its
        // first house; where there is less room it stands above the row.
        <div
          className="grid grid-cols-6 gap-y-5 md:grid-cols-12 xl:grid-cols-[3.5rem_repeat(12,minmax(0,1fr))]"
          key={year}
        >
          <p
            aria-hidden="true"
            className="text-ink-muted col-span-full flex flex-col text-sm tabular-nums xl:col-span-1 xl:text-xs"
          >
            <span className={`${groundClass} max-xl:border-b-0 xl:pb-1`}>
              {year}
            </span>
            {year === lastYear ? (
              <span className={`${nameClass} max-xl:hidden`}>&nbsp;</span>
            ) : null}
          </p>
          {monthsInYear(year).map((month, place) => (
            <StreetMonth
              formId={formId}
              foundDays={foundIn.get(month) ?? 0}
              isChosen={answer?.month === month}
              isNamed={year === lastYear}
              key={month}
              lights={lights}
              month={month}
              onChoose={onChoose}
              place={place}
            />
          ))}
        </div>
      ))}
    </div>
  );
};
