/**
 * The date picker's choices: every year of the journal, the twelve months and
 * the days of one month. They stand side by side only from the width that
 * leaves the days room beside three columns of years.
 */

import type { ReactNode } from 'react';

import { focusRingClass } from '#/shared/ui/design-classes.ts';
import {
  firstDateOfMonth,
  type JournalMonth,
  journalMonthLabel,
  journalYearOf,
  monthsInYear,
} from '../calendar.ts';
import type { JournalDate } from '../journal-day.ts';
import { shortMonthName, type TypedDate, yearText } from '../typed-date.ts';
import { DatePickerDays } from './date-picker-days.tsx';
import type { YearDays } from './use-year-days.ts';

const Choice = ({
  chosen,
  shown,
  ...props
}: {
  /** Whether the text names it. */
  readonly chosen: boolean;
  /** Whether the days below are its days, though the text does not name it. */
  readonly shown: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) => {
  const unchosen = shown
    ? 'text-ink outline-1 -outline-offset-1 outline-border-strong'
    : 'text-ink-muted';
  return (
    <button
      {...props}
      aria-pressed={chosen}
      className={`h-9 min-w-11 text-sm tabular-nums transition-colors duration-150 ease-standard motion-reduce:transition-none ${chosen ? 'bg-ink font-medium text-background' : `${unchosen} hover:bg-background hover:text-ink`} ${focusRingClass}`}
      type="button"
    />
  );
};

const Choices = ({
  name,
  className,
  children,
}: {
  readonly name: string;
  readonly className?: string;
  readonly children: ReactNode;
}) => (
  <fieldset className="min-w-0">
    <legend className="mb-2 text-ink-muted text-sm">{name}</legend>
    <div className={className}>{children}</div>
  </fieldset>
);

/**
 * Every year of the journal, and one more, because days can be written ahead.
 * A year further away is offered while its days are shown.
 */
const yearsOffered = (
  earliest: JournalMonth,
  today: JournalDate,
  shown: number,
): ReadonlyArray<number> => {
  const first = journalYearOf(firstDateOfMonth(earliest));
  const last = journalYearOf(today) + 1;
  return [
    ...(shown < first ? [shown] : []),
    ...Array.from({ length: last - first + 1 }, (_unused, i) => first + i),
    ...(shown > last ? [shown] : []),
  ];
};

export const DateChoices = ({
  days,
  earliest,
  month,
  today,
  typed,
  onGo,
  onWrite,
}: {
  readonly days: YearDays | undefined;
  /** The journal's first month. */
  readonly earliest: JournalMonth;
  /** The month whose days are shown. */
  readonly month: JournalMonth;
  readonly today: JournalDate;
  readonly typed: TypedDate;
  readonly onGo: (date: JournalDate) => void;
  /** Writes a year or a month into the field. */
  readonly onWrite: (text: string) => void;
}) => {
  const year = journalYearOf(firstDateOfMonth(month));
  const namesMonth = typed.kind === 'month' || typed.kind === 'day';
  const namesYear = namesMonth || typed.kind === 'year';
  return (
    <div className="mt-5 grid gap-x-6 gap-y-4 md:grid-cols-[auto_9.5rem_minmax(0,1fr)]">
      <Choices
        className="grid grid-cols-5 gap-1 md:auto-cols-[3.5rem] md:grid-flow-col md:grid-cols-none md:grid-rows-6"
        name="Year"
      >
        {yearsOffered(earliest, today, year).map((choice) => (
          <Choice
            chosen={namesYear && choice === year}
            key={choice}
            onClick={() => onWrite(yearText(choice))}
            shown={choice === year}
          >
            {yearText(choice)}
          </Choice>
        ))}
      </Choices>
      <Choices className="grid grid-cols-6 gap-1 md:grid-cols-3" name="Month">
        {monthsInYear(year).map((choice) => (
          <Choice
            chosen={namesMonth && choice === month}
            key={choice}
            onClick={() => onWrite(choice)}
            shown={choice === month}
          >
            {shortMonthName(choice)}
          </Choice>
        ))}
      </Choices>
      <Choices name={journalMonthLabel(month)}>
        <DatePickerDays
          days={days}
          month={month}
          onGo={onGo}
          picked={typed.kind === 'day' ? typed.date : undefined}
          today={today}
        />
      </Choices>
    </div>
  );
};
