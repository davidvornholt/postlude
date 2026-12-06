/**
 * What every finding is worked out from: the range, the journal's days and
 * its words, and the few ways of picking days that the findings share.
 */

import { dayWords } from '../activity.ts';
import { type InsightsRange, rangeDates } from '../insights-range.ts';
import type { InsightsDay } from '../insights-view.ts';
import { type JournalDate, shiftJournalDate } from '../journal-day.ts';
import type { Energy } from '../schemas/day-rating.ts';
import type { Finding } from './finding.ts';
import type { WordIndex } from './word-index.ts';

export type FindingContext = {
  readonly range: InsightsRange;
  readonly today: JournalDate;
  /** The range's days that have begun, in order, written or not. */
  readonly days: ReadonlyArray<InsightsDay>;
  /** Every day anything is stored for up to today, oldest first. */
  readonly journal: ReadonlyArray<InsightsDay>;
  /** Any day of the journal, or a blank one where nothing is stored. */
  readonly on: (date: JournalDate) => InsightsDay;
  /** "The week", "The month", "The year" or "The journal". */
  readonly the: string;
  /** "this week", "this month", "this year" or "the journal". */
  readonly here: string;
  /** Whether a date needs its year said: only all time spans several. */
  readonly withYear: boolean;
  readonly words: WordIndex;
};

export const blankDay = (date: JournalDate): InsightsDay => ({
  date,
  journalWords: 0,
  scriptureWords: 0,
  hasScripture: false,
  scriptureBook: null,
  energy: null,
  progress: null,
  repeatDay: null,
  closed: false,
  closeMinute: null,
  writeMinute: null,
  morningMinute: null,
  metrics: null,
});

export type FindingsInput = {
  readonly range: InsightsRange;
  readonly today: JournalDate;
  /** Every day anything is stored for, in any order. */
  readonly journal: ReadonlyArray<InsightsDay>;
  readonly words: WordIndex;
};

export const contextOf = ({
  range,
  today,
  journal,
  words,
}: FindingsInput): FindingContext => {
  const byDate = new Map(journal.map((day) => [day.date, day]));
  const on = (date: JournalDate): InsightsDay =>
    byDate.get(date) ?? blankDay(date);
  const all = range.kind === 'all';
  return {
    range,
    today,
    days: rangeDates(range)
      .filter((date) => date <= today)
      .map(on),
    journal: journal
      .filter((day) => day.date <= today)
      .sort((first, second) => first.date.localeCompare(second.date)),
    on,
    the: all ? 'The journal' : `The ${range.kind}`,
    here: all ? 'the journal' : `this ${range.kind}`,
    withYear: all,
    words,
  };
};

/** The days of a stretch that ends the day before the range begins. */
export const daysBefore = (
  context: FindingContext,
  length: number,
): ReadonlyArray<InsightsDay> => {
  const [first] = rangeDates(context.range);
  if (first === undefined) {
    return [];
  }
  return Array.from({ length }, (_, index) =>
    context.on(shiftJournalDate(first, index - length)),
  );
};

export const isWritten = (day: InsightsDay): boolean => dayWords(day) > 0;

/**
 * Whether the day was written while it was the day. An entry filled in later
 * is still writing, and no part of a run: a run is days in a row on which the
 * writer sat down. A morning that only names its passage holds no words, so
 * its day is dark like any other unwritten one and joins no run either.
 */
export const writtenOnTheDay = (day: InsightsDay): boolean =>
  (day.journalWords > 0 && day.writeMinute !== null) ||
  (day.scriptureWords > 0 && day.morningMinute !== null);

export type Closed = InsightsDay & { readonly closeMinute: number };

export const closedDays = (
  days: ReadonlyArray<InsightsDay>,
): ReadonlyArray<Closed> =>
  days.filter((day): day is Closed => day.closeMinute !== null);

export const ratedAt = <Day extends InsightsDay>(
  days: ReadonlyArray<Day>,
  energy: Energy,
): ReadonlyArray<Day> => days.filter((day) => day.energy === energy);

/** The values a measure has, leaving out the days it has none for. */
export const valuesOf = <Day>(
  days: ReadonlyArray<Day>,
  measure: (day: Day) => number | null,
): ReadonlyArray<number> =>
  days.flatMap((day) => {
    const value = measure(day);
    return value === null ? [] : [value];
  });

type FindingDraft = Pick<Finding, 'id' | 'question' | 'answer' | 'basis'> &
  Partial<Finding>;

/**
 * A finding with everything it does not say left empty. The fields are named
 * one by one, so nothing else a draft was spread from travels to the browser.
 */
export const findingOf = (draft: FindingDraft): Finding => ({
  id: draft.id,
  question: draft.question,
  answer: draft.answer,
  headline: draft.headline ?? draft.answer,
  headlinePart: draft.headlinePart ?? 0,
  detail: draft.detail ?? '',
  basis: draft.basis,
  thin: draft.thin ?? false,
  strength: draft.strength ?? 0,
  parts: draft.parts ?? [],
});

/** A question the range holds too few days for. It says how many it has. */
export const tooFew = (
  draft: Pick<Finding, 'id' | 'question' | 'basis'>,
  has: string,
): Finding =>
  findingOf({
    ...draft,
    answer: 'Too few days to say.',
    detail: has,
    thin: true,
  });
