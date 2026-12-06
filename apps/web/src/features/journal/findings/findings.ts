/**
 * Every question a range is asked, and which answers stand out.
 *
 * Which questions a range gets depends on its length. A week cannot compare
 * two kinds of day, because no kind has enough days in seven, so it is asked
 * what a week can answer: how it compares with the weeks before, what was new
 * in it and which days hold its records. A question a range has no data for
 * at all leaves the list, and one it has too few days for stays and says so.
 *
 * What stands out are the three strongest findings (`stats.ts`), among those
 * that rest on enough days and are not "about the same".
 */

import type { RangeKind } from '../insights-range.ts';
import { books } from './books.ts';
import { lightsOut } from './closing.ts';
import {
  contextOf,
  type FindingContext,
  type FindingsInput,
} from './context.ts';
import { evening } from './evening.ts';
import type { Finding, FindingId } from './finding.ts';
import { dayAfter, landed, morning, progressEnergy, repeat } from './kinds.ts';
import { week, year } from './rhythm.ts';
import { records, runs } from './runs.ts';
import { screen } from './screen.ts';
import { usual, yearEarlier } from './usual.ts';
import { words } from './words.ts';

type Question = (context: FindingContext) => Finding | undefined;

const whole: ReadonlyArray<Question> = [
  lightsOut,
  repeat,
  progressEnergy,
  landed,
  screen,
  words,
  week,
  year,
  morning,
  books,
  runs,
  evening,
  dayAfter,
  yearEarlier,
];

const questions: Readonly<Record<RangeKind, ReadonlyArray<Question>>> = {
  week: [lightsOut, usual, words, records, screen, evening, books, yearEarlier],
  month: [
    lightsOut,
    usual,
    words,
    repeat,
    progressEnergy,
    landed,
    screen,
    morning,
    books,
    runs,
    evening,
    dayAfter,
    records,
    yearEarlier,
  ],
  year: whole,
  all: whole,
};

/** Below this, a finding is too close to "about the same" to stand out. */
const standoutFloor = 0.2;
const mostStandouts = 3;

export type Findings = {
  readonly findings: ReadonlyArray<Finding>;
  readonly standouts: ReadonlyArray<FindingId>;
};

export const findingsOf = (input: FindingsInput): Findings => {
  const context = contextOf(input);
  const stored = context.days.some(
    (day) =>
      day.journalWords > 0 ||
      day.scriptureWords > 0 ||
      day.hasScripture ||
      day.energy !== null ||
      day.metrics !== null,
  );
  if (!stored) {
    return { findings: [], standouts: [] };
  }
  const findings = questions[context.range.kind].flatMap((question) => {
    const finding = question(context);
    return finding === undefined ? [] : [finding];
  });
  return {
    findings,
    standouts: findings
      .filter((finding) => !finding.thin && finding.strength >= standoutFloor)
      .sort((first, second) => second.strength - first.strength)
      .slice(0, mostStandouts)
      .map((finding) => finding.id),
  };
};
