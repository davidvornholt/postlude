/**
 * The week that holds the open day, as a floor of seven windows on the wall
 * above the day's room.
 *
 * Each day that has begun is a window that leads to its room: lit as high as
 * it was written and in the colour of its energy, or dark when it holds
 * nothing. A day that has not begun is an outline and leads nowhere. The open
 * day's window is framed, and while that day is not closed the window shows
 * the page being written instead of a light, because its light is not settled
 * until the blind comes down.
 *
 * A chevron at each end steps a week and lands on the same weekday, and on a
 * phone a sideways swipe across the floor does the same. The floor keeps its
 * own name across a step from day to day, so it stands still while the room
 * below it changes.
 */

import { Link } from '@tanstack/react-router';
import type { PointerEvent, ReactNode } from 'react';
import { useRef } from 'react';

import { ActionLink } from '#/shared/ui/action-link.tsx';
import { focusRingClass } from '#/shared/ui/design-classes.ts';
import { PageFrame } from '#/shared/ui/page-frame.tsx';
import { dayWords } from '../activity.ts';
import { energyOptions } from '../evening-labels.ts';
import { isoWeekNumber, weekStartOf } from '../insights-range.ts';
import {
  type JournalDate,
  journalDateWeekday,
  parseJournalDate,
} from '../journal-day.ts';
import {
  journalCountLabel,
  journalMonthLabel,
  journalWeekdayLabel,
} from '../journal-labels.ts';
import { pageTurn } from '../page-turn.ts';
import { type WeekDay, weekDatesOf, weekStepOf } from '../week.ts';
import { type WindowDay, windowLookOf } from '../window-light.ts';
import { DayWindow } from './day-window.tsx';
import {
  type StepDirection,
  StepGlyph,
  UnavailableStep,
} from './period-heading.tsx';

/** The open day as its own window shows it, from the page's unsaved state. */
export type OpenDayWindow = WindowDay & { readonly closed: boolean };

type WindowState =
  | { readonly state: 'open' | 'empty' | 'future' }
  | ReturnType<typeof windowLookOf>;

/**
 * What a window's light shows, in words for a reader who cannot see it: how
 * much was written, the energy the day was rated at and whether it is closed.
 * A day whose record couldn't be read says nothing of it.
 */
const lightInWords = (
  day: OpenDayWindow | 'unknown' | undefined,
): string | undefined => {
  if (day === 'unknown') {
    return;
  }
  const words = day === undefined ? 0 : dayWords(day);
  const parts = [
    words > 0 ? journalCountLabel(words, 'word') : 'nothing written',
  ];
  const energy = energyOptions.find((option) => option.value === day?.energy);
  if (energy !== undefined) {
    parts.push(`energy ${energy.label.toLowerCase()}`);
  }
  if (day?.closed === true) {
    parts.push('closed');
  }
  return parts.join(', ');
};

const shortWeekday = 3;

/**
 * A day's label under its window, and its name: "Mon 30", with the weekday
 * above the number on a phone, where seven of them share the width. Today
 * says so in its name everywhere, and shows it where there is room for it.
 *
 * The label is the start of the name, so a reader who speaks to the page can
 * say what is seen (WCAG 2.5.3). What the label leaves out follows it for a
 * screen reader only: the month and year, and `rest`, which is what the
 * window shows. Those words stay in the line at no size instead of being
 * taken out of it as `sr-only` does, because a positioned span is read as a
 * word of its own, which would put a gap before the comma in the name.
 */
const DayLabel = ({
  date,
  open,
  today,
  rest,
}: {
  readonly date: JournalDate;
  readonly open: boolean;
  readonly today: boolean;
  readonly rest: string | undefined;
}) => {
  const { year, month, day } = parseJournalDate(date);
  const weekday = journalWeekdayLabel(journalDateWeekday(date));
  // One colour class at a time: two on one element are ordered by the
  // stylesheet, not by this list.
  const ink = open || today ? 'text-ink' : 'text-ink-muted';
  const shown = rest === undefined ? '' : `, ${rest}`;
  return (
    <span
      className={`mt-2 block text-center text-xs leading-4 transition-colors duration-150 ease-standard group-hover/day:text-ink motion-reduce:transition-none sm:mt-2.5 sm:whitespace-nowrap sm:text-left ${ink} ${open ? 'font-semibold' : ''}`}
    >
      {/* Each run of words is one string: a space that stands alone between
          two pieces of text is left out of the name a screen reader is
          given, which would then read "November2026". */}
      <span className="block sm:inline">{weekday.slice(0, shortWeekday)}</span>
      {` ${day}`}
      {today ? <span className="text-[0px] lg:text-xs"> · Today</span> : null}
      <span className="text-[0px]">
        {`, ${journalMonthLabel(month)} ${year}${shown}`}
      </span>
    </span>
  );
};

const windowWidth = 'w-7 sm:w-16 lg:w-[90px]';

/**
 * The arrow key that steps from the open day to the day beside it
 * (`use-step-keys.ts`). That day's window says so, for a reader who asks which
 * keys the page answers.
 */
const stepKeyOf = (daysFromOpen: number): string | undefined => {
  if (daysFromOpen === -1) {
    return 'ArrowLeft';
  }
  return daysFromOpen === 1 ? 'ArrowRight' : undefined;
};

const WeekWindow = ({
  date,
  open,
  today,
  look,
  light,
  stepKey,
}: {
  readonly date: JournalDate;
  readonly open: boolean;
  readonly today: JournalDate;
  readonly look: WindowState;
  /** What the window shows, in words (`lightInWords`). */
  readonly light: string | undefined;
  /** The key that steps here from the open day, when one does. */
  readonly stepKey: string | undefined;
}) => {
  const glass = (
    <span
      // The frame around the open day's window is an outline, so it takes no
      // room and the seven windows keep their places.
      className={`block ${open ? 'outline-2 outline-ink outline-offset-[3px]' : ''}`}
    >
      <DayWindow {...look} size="fluid" />
    </span>
  );
  if (look.state === 'future' && !open) {
    return (
      <span className={`block ${windowWidth}`}>
        {glass}
        <DayLabel date={date} open={false} rest="not begun yet" today={false} />
      </span>
    );
  }
  const label = (
    <DayLabel date={date} open={open} rest={light} today={date === today} />
  );
  const shared = {
    'aria-keyshortcuts': stepKey,
    className: `group/day block ${windowWidth} ${focusRingClass} focus-visible:outline-offset-8`,
    'data-focus-key': `week-day-${date}`,
    viewTransition: pageTurn,
  };
  // Today keeps its plain address, as it does in `DayLink`. The match is
  // exact, so today's link is not marked as the page on every other day.
  return date === today ? (
    <Link {...shared} activeOptions={{ exact: true }} to="/">
      {glass}
      {label}
    </Link>
  ) : (
    <Link {...shared} params={{ date }} to="/day/$date">
      {glass}
      {label}
    </Link>
  );
};

const stepLabel = { [-1]: 'Previous week', 1: 'Next week' } as const;

/**
 * A step of a week. Its target is as high as a finger needs and narrower than
 * that on a phone, where the seven windows need the width; from a tablet up
 * it stands in the frame's margin, so the windows keep the frame's edges.
 */
const WeekStep = ({
  direction,
  to,
  today,
}: {
  readonly direction: StepDirection;
  readonly to: JournalDate | undefined;
  readonly today: JournalDate;
}) => {
  const label = stepLabel[direction];
  let step: ReactNode = <UnavailableStep direction={direction} label={label} />;
  if (to !== undefined) {
    const shared = {
      'aria-label': label,
      'data-focus-key': direction < 0 ? 'previous-week' : 'next-week',
      title: label,
      variant: 'icon',
      viewTransition: pageTurn,
    } as const;
    step =
      to === today ? (
        <ActionLink {...shared} to="/">
          <StepGlyph direction={direction} />
        </ActionLink>
      ) : (
        <ActionLink {...shared} params={{ date: to }} to="/day/$date">
          <StepGlyph direction={direction} />
        </ActionLink>
      );
  }
  return (
    <span className="flex h-[32px] w-8 shrink-0 items-center justify-center sm:h-[56px] sm:w-11">
      {step}
    </span>
  );
};

/** How far a finger has to travel sideways before it counts as a swipe. */
const swipeDistance = 48;
/** A swipe runs at least this many times further sideways than up or down. */
const swipeSlope = 2;

/**
 * A sideways swipe with a finger. A mouse drags nothing here, and a swipe that
 * runs up or down is the page being scrolled.
 */
const useSwipe = (onSwipe: (direction: StepDirection) => void) => {
  const startRef = useRef<
    { readonly id: number; readonly x: number; readonly y: number } | undefined
  >(undefined);
  return {
    onPointerCancel: () => {
      startRef.current = undefined;
    },
    onPointerDown: (event: PointerEvent) => {
      startRef.current =
        event.pointerType === 'touch' && event.isPrimary
          ? { id: event.pointerId, x: event.clientX, y: event.clientY }
          : undefined;
    },
    onPointerUp: (event: PointerEvent) => {
      const start = startRef.current;
      startRef.current = undefined;
      if (start === undefined || start.id !== event.pointerId) {
        return;
      }
      const across = event.clientX - start.x;
      const along = Math.abs(event.clientY - start.y);
      if (
        Math.abs(across) >= swipeDistance &&
        Math.abs(across) >= along * swipeSlope
      ) {
        // The floor follows the finger: pulled to the right, the week before
        // comes in from the left.
        onSwipe(across > 0 ? -1 : 1);
      }
    },
  };
};

type WeekFloorProps = {
  /** The open day. */
  readonly date: JournalDate;
  readonly today: JournalDate;
  /** The week's days as stored, or undefined when they couldn't be read. */
  readonly days: ReadonlyArray<WeekDay> | undefined;
  readonly open: OpenDayWindow;
  /** Opens a day, for a swipe, which has no link of its own to follow. */
  readonly onOpenDay: (date: JournalDate) => void;
};

export const WeekFloor = ({
  date,
  today,
  days,
  open,
  onOpenDay,
}: WeekFloorProps) => {
  const stored = new Map(days?.map((day) => [day.date, day]));
  const lookOf = (day: JournalDate): WindowState => {
    if (day === date) {
      return open.closed ? windowLookOf(open) : { state: 'open' };
    }
    if (day > today) {
      return { state: 'future' };
    }
    const kept = stored.get(day);
    return kept === undefined ? { state: 'empty' } : windowLookOf(kept);
  };
  const lightOf = (day: JournalDate): string | undefined => {
    if (day === date) {
      return lightInWords(open);
    }
    return lightInWords(days === undefined ? 'unknown' : stored.get(day));
  };
  const previous = weekStepOf(date, -1, today);
  const next = weekStepOf(date, 1, today);
  const swipe = useSwipe((direction) => {
    const step = direction < 0 ? previous : next;
    if (step !== undefined) {
      onOpenDay(step);
    }
  });
  const week = isoWeekNumber(weekStartOf(date));
  const dates = weekDatesOf(date);
  const openAt = dates.indexOf(date);

  return (
    <PageFrame
      className="pt-2 pb-4 [view-transition-name:week-floor] sm:pt-1.5 sm:pb-5"
      // Lets a page turn take the floor's name away (`styles/day.css`).
      data-week-floor=""
    >
      <nav
        aria-label={`Week ${week}`}
        // Sideways belongs to the swipe; up and down still scroll the page.
        className="flex touch-pan-y items-start sm:-mx-11"
        {...swipe}
      >
        <WeekStep direction={-1} to={previous} today={today} />
        <span
          aria-hidden="true"
          className="hidden h-[56px] w-11 shrink-0 items-center text-ink-muted text-xs sm:flex"
        >
          {week}
        </span>
        <ol className="flex min-w-0 flex-1 justify-between px-1.5 sm:px-0">
          {dates.map((day, at) => (
            <li key={day}>
              <WeekWindow
                date={day}
                look={lookOf(day)}
                light={lightOf(day)}
                open={day === date}
                stepKey={stepKeyOf(at - openAt)}
                today={today}
              />
            </li>
          ))}
        </ol>
        <WeekStep direction={1} to={next} today={today} />
      </nav>
    </PageFrame>
  );
};
