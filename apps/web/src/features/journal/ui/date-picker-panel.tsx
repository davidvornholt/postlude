/**
 * The date picker opened: a field to type a date into, and under it the years,
 * the twelve months and one month's days, all at once.
 *
 * The field and the choices are two views of one text. A year or month pressed
 * is written into the field, and a date typed is marked among the choices, so
 * a date can be begun one way and finished the other. The words beside the
 * field say the date back with its weekday, which shows a slip of the finger
 * before the calendar moves.
 */

import { useNavigate } from '@tanstack/react-router';
import { type RefObject, useEffect, useId, useRef, useState } from 'react';

import { Button } from '#/shared/ui/action.tsx';
import { dayWords } from '../activity.ts';
import {
  firstDateOfMonth,
  type JournalMonth,
  journalMonthLabel,
  journalMonthOf,
  journalYearOf,
} from '../calendar.ts';
import { journalDateLabel } from '../day-label.ts';
import { energyOptions } from '../evening-labels.ts';
import type { JournalDate } from '../journal-day.ts';
import { journalCountLabel } from '../journal-labels.ts';
import { pageTurn } from '../page-turn.ts';
import type { CalendarYearDay } from '../services/calendar-fns.ts';
import {
  type DateTarget,
  monthShownFor,
  readTypedDate,
  type TypedDate,
  typedDatePattern,
  withHyphens,
} from '../typed-date.ts';
import { DateChoices } from './date-picker-choices.tsx';
import { useYearDays, type YearDays } from './use-year-days.ts';

/** The address in the calendar a date leads to. */
const calendarSearch = (target: DateTarget) => {
  switch (target.kind) {
    case 'year':
      return { year: target.year };
    case 'month':
      return { month: target.month };
    default:
      return { day: target.date, month: journalMonthOf(target.date) };
  }
};

/** "Today · 107 words · Okay", or as much of that as the day has. */
const pickedDayState = (
  day: CalendarYearDay | undefined,
  date: JournalDate,
  today: JournalDate,
): string => {
  const words = day === undefined ? 0 : dayWords(day);
  const energy = energyOptions.find((option) => option.value === day?.energy);
  const parts = [
    ...(date === today ? ['Today'] : []),
    ...(words > 0 ? [journalCountLabel(words, 'word')] : []),
    ...(energy === undefined ? [] : [energy.label]),
  ];
  if (parts.length > 0) {
    return parts.join(' · ');
  }
  return date > today ? 'Not begun' : 'Not written';
};

/** Said of an older day, which can be written but may also be a slip. */
const beforeJournal = 'Before your journal starts';

/** What the text means, said back: a line, and what is known of it. */
const readBack = (
  typed: TypedDate,
  today: JournalDate,
  days: YearDays | undefined,
  earliest: JournalMonth,
): { readonly line: string; readonly note: string } => {
  switch (typed.kind) {
    case 'day': {
      const state =
        days === undefined
          ? ''
          : pickedDayState(days.get(typed.date), typed.date, today);
      return {
        line: journalDateLabel(typed.date),
        note: journalMonthOf(typed.date) < earliest ? beforeJournal : state,
      };
    }
    case 'month':
      return { line: journalMonthLabel(typed.month), note: 'Or add a day' };
    case 'year':
      return { line: `All of ${typed.year}`, note: 'Or add a month' };
    case 'problem':
      return { line: typed.message, note: '' };
    default:
      return { line: '', note: 'Type a date, or pick one below.' };
  }
};

/** The date's letters that are still to be typed stand after the text. */
const Mask = ({ text }: { readonly text: string }) => {
  const missing = text.includes('.') ? '' : typedDatePattern.slice(text.length);
  // Without it, a long text pasted by mistake would widen the page here.
  return missing === '' ? null : (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 whitespace-pre text-ink-faint"
    >
      <span className="invisible">{text}</span>
      {missing}
    </span>
  );
};

const takingBack = /^(?:delete|history)/u;

/** Whether an edit deletes or undoes, rather than types or pastes. */
const takesBack = (event: Event): boolean =>
  event instanceof InputEvent && takingBack.test(event.inputType);

/** The field, what its text means, and the button that goes there. */
const DateEntry = ({
  days,
  earliest,
  fieldRef,
  text,
  today,
  typed,
  onChange,
}: {
  readonly days: YearDays | undefined;
  readonly earliest: JournalMonth;
  readonly fieldRef: RefObject<HTMLInputElement | null>;
  readonly text: string;
  readonly today: JournalDate;
  readonly typed: TypedDate;
  readonly onChange: (text: string) => void;
}) => {
  const fieldId = useId();
  const readBackId = useId();
  const { line, note } = readBack(typed, today, days, earliest);
  const failed = typed.kind === 'problem';
  return (
    <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
      <div>
        <label className="sr-only" htmlFor={fieldId}>
          Date, as year, month and day
        </label>
        <div className="relative w-[12.5rem] font-light text-[2rem] tabular-nums leading-tight">
          <Mask text={text} />
          {/* Focus is shown by its line, which turns to the full ink: a ring
              would box the date in beside the frame of the panel. */}
          <input
            aria-describedby={readBackId}
            aria-invalid={failed ? true : undefined}
            autoComplete="off"
            className="relative w-full border-border-strong border-b-2 bg-transparent pb-0.5 text-ink outline-none transition-colors duration-150 ease-standard hover:border-ink-muted focus:border-ink motion-reduce:transition-none"
            id={fieldId}
            inputMode="numeric"
            onChange={({ currentTarget: field, nativeEvent }) =>
              onChange(
                field.selectionStart === field.value.length &&
                  !takesBack(nativeEvent)
                  ? withHyphens(field.value)
                  : field.value,
              )
            }
            ref={fieldRef}
            spellCheck={false}
            type="text"
            value={text}
          />
        </div>
      </div>
      <p
        aria-live="polite"
        className="flex min-h-11 min-w-48 flex-1 flex-col justify-end max-sm:order-last max-sm:basis-full"
        id={readBackId}
      >
        <span className={failed ? 'text-critical' : 'font-medium text-ink'}>
          {line}
        </span>{' '}
        <span className="text-ink-muted text-sm">{note}</span>
      </p>
      <Button
        className="disabled:opacity-50 max-sm:ml-auto"
        disabled={typed.kind === 'unfinished' || failed}
        size="dialog"
        type="submit"
      >
        Show
      </Button>
    </div>
  );
};

const canHover = (): boolean => matchMedia('(hover: hover)').matches;

type DatePickerPanelProps = {
  /** The month the calendar stands at. */
  readonly month: JournalMonth;
  /** The journal's first month. */
  readonly earliest: JournalMonth;
  readonly today: JournalDate;
  /** The calendar is going to a date, and the picker is done. */
  readonly onGo: (target: DateTarget) => void;
};

export const DatePickerPanel = ({
  month: current,
  earliest,
  today,
  onGo,
}: DatePickerPanelProps) => {
  const [text, setText] = useState('');
  const fieldRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const navigate = useNavigate();
  const typed = readTypedDate(text);
  const month = monthShownFor(typed, current);
  const days = useYearDays(journalYearOf(firstDateOfMonth(month)));

  // On a touch screen the field would bring up the keyboard over the choices,
  // so there the panel takes focus and the field waits for a tap.
  useEffect(() => {
    (canHover() ? fieldRef : formRef).current?.focus();
  }, []);

  return (
    <form
      aria-label="Go to date"
      className="outline-none"
      onSubmit={async (event) => {
        event.preventDefault();
        if (typed.kind === 'unfinished' || typed.kind === 'problem') {
          return;
        }
        onGo(typed);
        await navigate({
          search: calendarSearch(typed),
          to: '/calendar',
          viewTransition: pageTurn,
        });
      }}
      ref={formRef}
      tabIndex={-1}
    >
      <DateEntry
        days={days}
        earliest={earliest}
        fieldRef={fieldRef}
        onChange={setText}
        text={text}
        today={today}
        typed={typed}
      />
      <DateChoices
        days={days}
        earliest={earliest}
        month={month}
        onGo={(date) => onGo({ kind: 'day', date })}
        onWrite={setText}
        today={today}
        typed={typed}
      />
    </form>
  );
};
