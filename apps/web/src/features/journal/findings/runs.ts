/**
 * Runs, gaps and record days: the longest stretch of days written in a row,
 * the longest stretch left dark, and the days that hold the range's extremes.
 * Every day named here is a link to its page.
 *
 * None of them is a target. A record says what once happened, not what should
 * happen again.
 */

import { dayWords } from '../activity.ts';
import { comparableDays } from '../day-measures.ts';
import type { InsightsDay } from '../insights-view.ts';
import { journalCountLabel } from '../journal-labels.ts';
import { currentStreakOf } from '../streaks.ts';
import {
  closedDays,
  type FindingContext,
  findingOf,
  isWritten,
  writtenOnTheDay,
} from './context.ts';
import type { Finding, FindingPart, NamedDay } from './finding.ts';
import { minutesLabel, timeLabel, wordsLabel } from './phrases.ts';
import { recordStandsApart } from './stats.ts';
import { namedDay, shortDate } from './windows.ts';

type Stretch = {
  readonly days: ReadonlyArray<InsightsDay>;
};

/** The longest unbroken stretch of days that pass, the earliest on a tie. */
const longestStretch = (
  days: ReadonlyArray<InsightsDay>,
  passes: (day: InsightsDay) => boolean,
): Stretch | undefined => {
  let longest: Array<InsightsDay> = [];
  let open: Array<InsightsDay> = [];
  for (const day of days) {
    open = passes(day) ? [...open, day] : [];
    if (open.length > longest.length) {
      longest = open;
    }
  }
  return longest.length === 0 ? undefined : { days: longest };
};

const spanOf = (context: FindingContext, { days }: Stretch): string => {
  const [first] = days;
  const last = days.at(-1);
  return first === undefined || last === undefined
    ? ''
    : `from ${shortDate(first.date, context.withYear)} to ${shortDate(last.date, context.withYear)}`;
};

/** The dark days between the first and the last written day of the range. */
const longestGap = (days: ReadonlyArray<InsightsDay>): Stretch | undefined => {
  const first = days.findIndex(isWritten);
  const last = days.map(isWritten).lastIndexOf(true);
  return first === -1
    ? undefined
    : longestStretch(days.slice(first, last + 1), (day) => !isWritten(day));
};

const mostNamedDays = 14;
const halfNamedDays = mostNamedDays / 2;

const runPart = (context: FindingContext, run: Stretch): FindingPart => {
  const whole = run.days.length <= mostNamedDays;
  const shown = whole
    ? run.days
    : [...run.days.slice(0, halfNamedDays), ...run.days.slice(-halfNamedDays)];
  return {
    heading: 'The longest run',
    caption: whole
      ? 'Each day of the run, with the words it holds.'
      : `The first and the last ${halfNamedDays} days of the run, with the words they hold.`,
    picture: {
      kind: 'days',
      days: shown.map((day) =>
        namedDay(day, `${wordsLabel(dayWords(day))} words`, context.withYear),
      ),
    },
  };
};

const largest = <Day extends InsightsDay>(
  days: ReadonlyArray<Day>,
  value: (day: Day) => number,
): Day | undefined => {
  let best: Day | undefined;
  for (const day of days) {
    if (best === undefined || value(day) > value(best)) {
      best = day;
    }
  }
  return best;
};

type Held = {
  readonly day: NamedDay;
  /** The record as a sentence: "The latest close was at 23:40, on Jun 12." */
  readonly sentence: string;
};

type Records = {
  /** The longest entry first, where the range has one. */
  readonly held: ReadonlyArray<Held>;
  /** The sentence for the longest entry, or empty without one. */
  readonly longest: string;
  /** The range's longest entry is the longest the journal holds. */
  readonly ofJournal: boolean;
  /**
   * The journal's longest entry lies apart from the entries before the range,
   * so it can stand out.
   */
  readonly standsApart: boolean;
};

const recordsOf = (context: FindingContext): Records => {
  const written = context.days.filter(isWritten);
  const longest = largest(written, dayWords);
  const closed = closedDays(context.days);
  const latest = largest(closed, (day) => day.closeMinute);
  const earliest = largest(closed, (day) => -day.closeMinute);
  const measured = comparableDays(context.days);
  const screen = largest(measured, (day) => day.metrics.activeMinutes ?? -1);
  const inRange = new Set(context.days.map((day) => day.date));
  const ofJournal =
    longest !== undefined &&
    context.journal.some((day) => isWritten(day) && !inRange.has(day.date)) &&
    context.journal.every(
      (day) => inRange.has(day.date) || dayWords(day) < dayWords(longest),
    );
  const standsApart =
    ofJournal &&
    recordStandsApart(
      dayWords(longest),
      context.journal
        .filter((day) => isWritten(day) && !inRange.has(day.date))
        .map(dayWords),
    );
  const hold = (day: InsightsDay, note: string, said: string): Held => ({
    day: namedDay(day, note, context.withYear),
    sentence: `${said}, on ${shortDate(day.date, context.withYear)}.`,
  });
  const longestHeld =
    longest === undefined
      ? undefined
      : hold(
          longest,
          `longest entry, ${wordsLabel(dayWords(longest))} words`,
          `The longest entry was ${wordsLabel(dayWords(longest))} words`,
        );
  return {
    longest:
      longestHeld === undefined
        ? ''
        : `${longestHeld.sentence.slice(0, -1)}${ofJournal ? ', the longest in the journal so far' : ''}.`,
    ofJournal,
    standsApart,
    held: [
      ...(longestHeld === undefined ? [] : [longestHeld]),
      ...(latest === undefined
        ? []
        : [
            hold(
              latest,
              `latest close, ${timeLabel(latest.closeMinute)}`,
              `The latest close was at ${timeLabel(latest.closeMinute)}`,
            ),
          ]),
      ...(earliest === undefined || earliest === latest
        ? []
        : [
            hold(
              earliest,
              `earliest close, ${timeLabel(earliest.closeMinute)}`,
              `The earliest close was at ${timeLabel(earliest.closeMinute)}`,
            ),
          ]),
      ...(screen === undefined || screen.metrics.activeMinutes === null
        ? []
        : [
            hold(
              screen,
              `most screen time, ${minutesLabel(screen.metrics.activeMinutes)}`,
              `The most screen time was ${minutesLabel(screen.metrics.activeMinutes)}`,
            ),
          ]),
    ],
  };
};

const recordsPart = (found: Records): ReadonlyArray<FindingPart> =>
  found.held.length === 0
    ? []
    : [
        {
          heading: 'Record days',
          caption: 'The days that hold the most or the least of something.',
          picture: { kind: 'days', days: found.held.map(({ day }) => day) },
        },
      ];

/**
 * A record that is the journal's own, and lies apart from the entries it beats,
 * stands out a little; no other does.
 */
const journalRecordStrength = 0.45;

/** The record days of a week or a month. Left out when nothing is stored. */
export const records = (context: FindingContext): Finding | undefined => {
  const found = recordsOf(context);
  const [first, ...others] = found.held;
  if (first === undefined) {
    return;
  }
  return findingOf({
    id: 'records',
    question: 'Which days hold the records?',
    answer: found.longest || first.sentence,
    detail: others.map(({ sentence }) => sentence).join(' '),
    basis: journalCountLabel(context.days.length, 'day'),
    strength: found.standsApart ? journalRecordStrength : 0,
    parts: recordsPart(found),
  });
};

const shortestRun = 2;

/** Left out of a range in which nothing was written. */
export const runs = (context: FindingContext): Finding | undefined => {
  if (!context.days.some(isWritten)) {
    return;
  }
  const run = longestStretch(context.days, writtenOnTheDay);
  const gap = longestGap(context.days);
  const current = context.days.some((day) => day.date === context.today)
    ? currentStreakOf(
        context.journal.filter(writtenOnTheDay).map((day) => day.date),
        context.today,
      )
    : 0;
  const held = recordsOf(context);
  const hasRun = run !== undefined && run.days.length >= shortestRun;
  return findingOf({
    id: 'runs',
    question: 'How long were the runs and the gaps?',
    answer: hasRun
      ? `The longest run was ${run.days.length} written days in a row, ${spanOf(context, run)}.`
      : 'No two days in a row were written on the day itself.',
    detail: [
      gap === undefined
        ? ''
        : `The longest dark stretch was ${journalCountLabel(gap.days.length, 'day')}, ${spanOf(context, gap)}.`,
      current >= shortestRun
        ? `The run you are on is ${current} days long.`
        : '',
      context.range.kind === 'month' ? '' : held.longest,
    ]
      .filter((sentence) => sentence !== '')
      .join(' '),
    basis: journalCountLabel(context.days.length, 'day'),
    parts: [
      ...(hasRun ? [runPart(context, run)] : []),
      ...(context.range.kind === 'month' ? [] : recordsPart(held)),
    ],
  });
};
