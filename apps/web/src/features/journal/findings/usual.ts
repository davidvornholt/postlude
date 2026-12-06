/**
 * A range set against what came before it: a week against the eight weeks
 * before, a month against the six months before, and any range against the
 * same stretch a year earlier.
 */

import { dayWords } from '../activity.ts';
import { shiftJournalMonth } from '../calendar.ts';
import {
  firstYear,
  type InsightsRange,
  rangeDates,
  rangeHolding,
  rangeLabel,
} from '../insights-range.ts';
import type { InsightsDay } from '../insights-view.ts';
import {
  formatJournalDate,
  isJournalDate,
  type JournalDate,
  parseJournalDate,
  shiftJournalDate,
} from '../journal-day.ts';
import { journalNumberLabel } from '../journal-labels.ts';
import { compare, comparisonOf, type Kind } from './compare.ts';
import {
  daysBefore,
  type FindingContext,
  findingOf,
  isWritten,
  tooFew,
} from './context.ts';
import type { Finding, FindingPart } from './finding.ts';
import {
  closeTime,
  energyShare,
  eveningWords,
  screenTime,
} from './measures.ts';
import { capitalized, countOf } from './phrases.ts';
import { minimumGroup, minimumRecent, shareOf, sum } from './stats.ts';
import { windowRow, wordHeight } from './windows.ts';

const baselines = {
  week: { days: 56, name: 'the eight weeks before' },
  month: { days: 183, name: 'the six months before' },
} as const;

const measures = [closeTime, eveningWords, energyShare('fresh'), screenTime];

const stored = (day: InsightsDay): boolean =>
  isWritten(day) || day.energy !== null || day.metrics !== null;

/** Left out of a year and of all time, and where nothing came before. */
export const usual = (context: FindingContext): Finding | undefined => {
  const { kind } = context.range;
  if (kind !== 'week' && kind !== 'month') {
    return;
  }
  const baseline = baselines[kind];
  const before = daysBefore(context, baseline.days);
  if (!before.some(stored)) {
    return;
  }
  const first: Kind = {
    name: `the days of ${context.here}`,
    label: capitalized(context.here),
    days: context.days,
  };
  const second: Kind = {
    name: `those of ${baseline.name}`,
    label: capitalized(baseline.name),
    days: before,
  };
  const draft = {
    id: 'usual',
    question: `How does ${context.here} compare with your usual?`,
    basis: `${context.days.length} days against ${before.length}`,
  } as const;
  const written = `You wrote on ${countOf(shareOf(context.days, isWritten))} days, and in ${baseline.name} on ${countOf(shareOf(before, isWritten))}.`;
  const compared = compare(first, second, measures, minimumRecent);
  if (compared.length === 0) {
    return tooFew(
      draft,
      `A comparison needs ${minimumRecent} days here and ${minimumGroup} before. ${written}`,
    );
  }
  const comparison = comparisonOf(first, second, compared);
  return findingOf({
    ...draft,
    ...comparison,
    detail: [comparison.detail, written]
      .filter((sentence) => sentence !== '')
      .join(' '),
  });
};

const thursdayIndex = 3;
const monthsPerYear = 12;

/** The same date one year earlier, with February 29 falling back to the 28th. */
const aYearEarlier = (date: JournalDate): JournalDate | undefined => {
  const { year, month, day } = parseJournalDate(date);
  if (year - 1 < firstYear) {
    return;
  }
  const same = formatJournalDate({ year: year - 1, month, day });
  return isJournalDate(same)
    ? same
    : formatJournalDate({ year: year - 1, month, day: day - 1 });
};

/**
 * The same week, month or year one year earlier. A week is the one holding
 * the date a year before its Thursday, which is the week of the same number in
 * every year but the few that have a 53rd. All time has no year before it.
 */
export const yearEarlierRange = (
  range: InsightsRange,
): InsightsRange | undefined => {
  switch (range.kind) {
    case 'week': {
      const thursday = aYearEarlier(
        shiftJournalDate(range.start, thursdayIndex),
      );
      return thursday === undefined
        ? undefined
        : rangeHolding('week', thursday);
    }
    case 'month': {
      const month = shiftJournalMonth(range.month, -monthsPerYear);
      return month === undefined ? undefined : { kind: 'month', month };
    }
    case 'year':
      return range.year - 1 < firstYear
        ? undefined
        : { kind: 'year', year: range.year - 1 };
    default:
      return;
  }
};

const wordsIn = (days: ReadonlyArray<InsightsDay>): number =>
  sum(days.map(dayWords));

const streetPart = (first: Kind, second: Kind): FindingPart => ({
  heading: 'Day by day',
  caption:
    "One window a day, in order. Its light stands as high as the day's writing, in the colour of the energy it was rated at.",
  picture: {
    kind: 'rows',
    rows: [first, second].map((kind) =>
      windowRow(
        {
          label: kind.label,
          value: `${journalNumberLabel(wordsIn(kind.days))} words`,
          days: kind.days,
        },
        wordHeight,
        'dated',
      ),
    ),
  },
});

/** Left out of all time, and where nothing was written a year earlier. */
export const yearEarlier = (context: FindingContext): Finding | undefined => {
  const earlier = yearEarlierRange(context.range);
  if (earlier === undefined) {
    return;
  }
  const before = rangeDates(earlier)
    .slice(0, context.days.length)
    .map(context.on);
  if (!before.some(isWritten)) {
    return;
  }
  const then =
    earlier.kind === 'week'
      ? 'the same week a year earlier'
      : rangeLabel(earlier);
  const first: Kind = {
    name: `the days of ${context.here}`,
    label: rangeLabel(context.range),
    days: context.days,
  };
  const second: Kind = {
    name: `those of ${then}`,
    label: capitalized(then),
    days: before,
  };
  const underway = context.days.length < rangeDates(context.range).length;
  const compared = compare(first, second, measures, minimumRecent);
  const comparison =
    compared.length === 0 ? undefined : comparisonOf(first, second, compared);
  return findingOf({
    id: 'year-earlier',
    question: 'How does it compare with a year earlier?',
    answer: `Against ${then}${underway ? ' at this point' : ''}: ${shareOf(context.days, isWritten).hits} written days against ${shareOf(before, isWritten).hits}, ${journalNumberLabel(wordsIn(context.days))} words against ${journalNumberLabel(wordsIn(before))}.`,
    detail: [comparison?.answer ?? '', comparison?.detail ?? '']
      .filter((sentence) => sentence !== '')
      .join(' '),
    basis: capitalized(then),
    strength: comparison?.strength ?? 0,
    parts: [streetPart(first, second), ...(comparison?.parts ?? [])],
  });
};
