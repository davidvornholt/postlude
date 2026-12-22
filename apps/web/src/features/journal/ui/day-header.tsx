/**
 * The top of a day's room: how far the day is from today, the date, and the
 * control that copies the day.
 *
 * The date is the room's title, set large and light on two lines, the weekday
 * and then the day, and it takes the colour of the day's light once the day is
 * rated. The year is said only when it is not this year, and stands back in
 * the muted ink; a screen reader hears the whole date either way.
 *
 * Escape leads back to the month's front, where the room shrinks into its
 * window again (`zoom.ts`), unless focus is somewhere Escape already means
 * something. "Calendar" in the bar at the top does the same and names the key
 * (`main-navigation.tsx`). The week above the room is the way to the days
 * either side (`week-floor.tsx`).
 */

import { useNavigate } from '@tanstack/react-router';
import { type ReactNode, useEffect, useRef } from 'react';

import { journalMonthOf } from '../calendar.ts';
import type { CopyableJournalDay } from '../day-copy-markdown.ts';
import { journalDayRelation } from '../day-label.ts';
import {
  type JournalDate,
  journalDateWeekday,
  parseJournalDate,
} from '../journal-day.ts';
import { journalMonthLabel, journalWeekdayLabel } from '../journal-labels.ts';
import type { WindowLight } from '../window-light.ts';
import { CopyDayControl } from './copy-day-control.tsx';
import { dayInkClass } from './day-ink.ts';
import { RowColumns, RowNote } from './day-row.tsx';
import { zoomOut } from './zoom.ts';

/** Where Escape already means something, so it does not leave the day. */
const holdsEscape = [
  'input',
  'textarea',
  'select',
  '[contenteditable]:not([contenteditable="false"])',
  '[role="dialog"]',
  '[role="textbox"]',
  '[role="toolbar"]',
  'dialog',
].join(', ');

/**
 * A dialog, which Escape closes first. A control's tip and a timeline mark's
 * card close on Escape too, and take it (`escape-claim.ts`).
 */
const closesOnEscape = 'dialog[open]';

/**
 * Goes back to the month on Escape. A held Escape repeats, and its repeats are
 * ignored: the first press may have closed a card or a tip, and the repeats
 * that follow find nothing open, but the reader only meant to close it.
 */
const usePullBackKey = (pullBack: () => void): void => {
  const pullBackRef = useRef(pullBack);
  useEffect(() => {
    pullBackRef.current = pullBack;
  });
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.repeat ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        (event.target instanceof Element &&
          event.target.closest(holdsEscape) !== null) ||
        document.querySelector(closesOnEscape) !== null
      ) {
        return;
      }
      event.preventDefault();
      pullBackRef.current();
    };
    globalThis.addEventListener('keydown', press);
    return () => globalThis.removeEventListener('keydown', press);
  }, []);
};

/*
 * A date with its year is the longest line the title can hold: "September 30,
 * 2025" measures 8.5em in Signika Light. Its size is therefore at most the
 * column's width divided by a little more than that, and the column is a size
 * container for it, so the line fits on a phone and beside the name on a
 * tablet. A date of this year is short enough to keep the full size
 * everywhere.
 */
const titleSize = {
  thisYear: 'text-[2.75rem] md:text-[3.5rem]',
  otherYear:
    'text-[length:min(2.75rem,calc(100cqi/8.6))] md:text-[length:min(3.5rem,calc(100cqi/8.6))]',
} as const;

type DayHeaderProps = {
  readonly date: JournalDate;
  readonly today: JournalDate;
  /** The colour of the day's light, which the date is written in. */
  readonly light: WindowLight;
  readonly copyDay: CopyableJournalDay;
  /** What follows the date, such as the day in brief. */
  readonly children?: ReactNode;
};

export const DayHeader = ({
  date,
  today,
  light,
  copyDay,
  children,
}: DayHeaderProps) => {
  const { year, month, day } = parseJournalDate(date);
  const thisYear = parseJournalDate(today).year === year;
  const monthName = journalMonthLabel(month);
  const calendar = { month: journalMonthOf(date), day: date };
  const navigate = useNavigate();
  usePullBackKey(() => {
    navigate({
      search: calendar,
      to: '/calendar',
      viewTransition: zoomOut,
    }).catch(() =>
      globalThis.location.assign(
        `/calendar?month=${calendar.month}&day=${calendar.day}`,
      ),
    );
  });

  return (
    <header>
      <RowColumns
        className="py-8 md:pt-12 md:pb-10"
        label={
          <RowNote offset="title">{journalDayRelation(date, today)}</RowNote>
        }
      >
        <div className="@container relative">
          <h1
            aria-atomic="true"
            aria-live="polite"
            className={`font-light leading-[1.06] ${thisYear ? titleSize.thisYear : titleSize.otherYear} ${dayInkClass[light]}`}
          >
            <span className="block">
              {journalWeekdayLabel(journalDateWeekday(date))},
            </span>{' '}
            <span className="block whitespace-nowrap">
              {/* One string, not three pieces: a space that stands alone
                  between two pieces of text is left out of the name a screen
                  reader is given, which would then read "December4". */}
              {`${monthName} ${day}`}
              {/* This year is not shown, and a screen reader still hears it.
                  The words stay in the line at no size instead of being
                  taken out of it as `sr-only` does: a positioned span is
                  read as a word of its own, which would put a gap before
                  the comma in the date's name. */}
              <span className={thisYear ? 'text-[0px]' : 'text-ink-muted'}>
                {`, ${year}`}
              </span>
            </span>
          </h1>
          {/* Beside the weekday, which always leaves room for it, rather than
              beside the whole title, whose date may need the full column. The
              glyph, not its target, lines up with the column's edge. */}
          <div className="absolute top-0 -right-3 md:top-2">
            <CopyDayControl day={copyDay} />
          </div>
        </div>
        {children}
      </RowColumns>
    </header>
  );
};
