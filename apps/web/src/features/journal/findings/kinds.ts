/**
 * The findings that set two kinds of day against each other: days you would
 * repeat and days you would not, much felt progress and little, mornings with
 * scripture and without, and the day after a drained one.
 */

import { comparableDays } from '../day-measures.ts';
import type { InsightsDay } from '../insights-view.ts';
import { shiftJournalDate } from '../journal-day.ts';
import { journalCountLabel } from '../journal-labels.ts';
import { compare, comparisonOf, type Kind } from './compare.ts';
import {
  type FindingContext,
  findingOf,
  isWritten,
  tooFew,
} from './context.ts';
import type { Finding, FindingPart } from './finding.ts';
import {
  appointments,
  closeTime,
  energyShare,
  eveningWords,
  landedPrs,
  repeatShare,
  screenTime,
  sentMails,
  timeAway,
} from './measures.ts';
import { cannotTell, countOf } from './phrases.ts';
import { shareOf } from './stats.ts';
import { shortDate, windowRow } from './windows.ts';

const daysLabel = (days: ReadonlyArray<InsightsDay>): string =>
  journalCountLabel(days.length, 'day');

export const repeat = (context: FindingContext): Finding => {
  const first: Kind = {
    name: 'days you would repeat',
    label: 'Would repeat',
    days: context.days.filter((day) => day.repeatDay === 'yes'),
  };
  const second: Kind = {
    name: 'days you would not',
    label: 'Would not',
    days: context.days.filter((day) => day.repeatDay === 'no'),
  };
  const draft = {
    id: 'repeat',
    question: 'What do the days you would repeat have in common?',
    basis: `${first.days.length} yes, ${second.days.length} no`,
  } as const;
  const compared = compare(first, second, [
    energyShare('fresh'),
    screenTime,
    timeAway,
    appointments,
    eveningWords,
    closeTime,
  ]);
  return compared.length === 0
    ? tooFew(
        draft,
        `${context.the} has ${daysLabel(first.days)} you would repeat and ${second.days.length} you would not.`,
      )
    : findingOf({ ...draft, ...comparisonOf(first, second, compared) });
};

const energyHeight: Readonly<Record<string, number>> = {
  fresh: 1,
  okay: 0.6,
  drained: 0.3,
};

const progressPart = (rated: ReadonlyArray<InsightsDay>): FindingPart => ({
  heading: 'Energy, by felt progress',
  caption:
    "One window a day rated on both. Its light is the day's energy: full for fresh, lower for okay, lowest for drained.",
  picture: {
    kind: 'rows',
    rows: (
      [
        ['A lot of progress', 'a_lot'],
        ['Solid', 'solid'],
        ['Little', 'little'],
      ] as const
    ).map(([label, progress]) => {
      const days = rated.filter((day) => day.progress === progress);
      const fresh = shareOf(days, (day) => day.energy === 'fresh');
      return windowRow(
        { label, value: `fresh on ${countOf(fresh)}`, days },
        (day) => energyHeight[day.energy ?? ''] ?? 0,
      );
    }),
  },
});

export const progressEnergy = (context: FindingContext): Finding => {
  const rated = context.days.filter(
    (day) => day.energy !== null && day.progress !== null,
  );
  const first: Kind = {
    name: 'days with a lot of felt progress',
    label: 'A lot of progress',
    days: rated.filter((day) => day.progress === 'a_lot'),
  };
  const second: Kind = {
    name: 'days with little',
    label: 'Little',
    days: rated.filter((day) => day.progress === 'little'),
  };
  const draft = {
    id: 'progress-energy',
    question: 'Do progress and energy go together?',
    basis: journalCountLabel(rated.length, 'rated day'),
  } as const;
  const compared = compare(first, second, [
    energyShare('fresh'),
    energyShare('drained'),
  ]);
  if (compared.length === 0) {
    return tooFew(
      draft,
      `${context.the} has ${daysLabel(first.days)} with a lot of felt progress and ${second.days.length} with little.`,
    );
  }
  const comparison = comparisonOf(first, second, compared);
  return findingOf({
    ...draft,
    ...comparison,
    // "Hardly" is an answer only where the days lie close together, not
    // where they are too few to tell.
    answer:
      comparison.strength === 0 && !comparison.unclear
        ? `Hardly. ${comparison.answer}`
        : comparison.answer,
    parts: [progressPart(rated)],
  });
};

/** "62 measured days, since Sep 28": what a finding from the day metrics rests on. */
export const measuredBasis = (
  context: FindingContext,
  days: ReadonlyArray<InsightsDay>,
): string => {
  const measured = comparableDays(days);
  const [first] = measured;
  const count = journalCountLabel(measured.length, 'measured day');
  return first === undefined
    ? count
    : `${count}, since ${shortDate(first.date, context.withYear)}`;
};

/** Left out of a range in which /wrap measured nothing. */
export const landed = (context: FindingContext): Finding | undefined => {
  const measured = comparableDays(context.days);
  if (measured.length === 0) {
    return;
  }
  const first: Kind = {
    name: 'days with a lot of felt progress',
    label: 'A lot of progress',
    days: measured.filter((day) => day.progress === 'a_lot'),
  };
  const second: Kind = {
    name: 'days with little',
    label: 'Little',
    days: measured.filter((day) => day.progress === 'little'),
  };
  const draft = {
    id: 'landed',
    question: 'Does felt progress follow what landed?',
    basis: measuredBasis(context, context.days),
  } as const;
  const [landedOn] = compare(first, second, [landedPrs]);
  if (landedOn === undefined) {
    return tooFew(
      draft,
      `Of the measured days, ${first.days.length} had a lot of felt progress and ${second.days.length} little.`,
    );
  }
  // What landed leads, because it is what the question asks about, and what
  // else differed between the two kinds of day follows it.
  const others = compare(first, second, [sentMails, screenTime]);
  if (!landedOn.contrast.same) {
    return findingOf({
      ...draft,
      ...comparisonOf(first, second, [landedOn, ...others]),
    });
  }
  const beside = comparisonOf(first, second, others);
  return findingOf({
    ...draft,
    answer: landedOn.contrast.unclear
      ? cannotTell(
          `more pull requests land on ${first.name} than on ${second.name}`,
          landedOn.figures,
        )
      : `Hardly. About as many pull requests landed on ${first.name} as on ${second.name} (${landedOn.figures}).`,
    detail:
      beside.strength === 0 ? '' : `${beside.answer} ${beside.detail}`.trim(),
    parts: [landedOn.part, ...beside.parts],
  });
};

/** Left out of a range without a single morning scripture. */
export const morning = (context: FindingContext): Finding | undefined => {
  const kept = context.days.filter(
    (day) => isWritten(day) || day.energy !== null || day.hasScripture,
  );
  const first: Kind = {
    name: 'days with a morning scripture',
    label: 'With scripture',
    days: kept.filter((day) => day.hasScripture),
  };
  if (first.days.length === 0) {
    return;
  }
  const second: Kind = {
    name: 'days without',
    label: 'Without',
    days: kept.filter((day) => !day.hasScripture),
  };
  const draft = {
    id: 'morning',
    question: 'How do days with a morning scripture differ?',
    basis: journalCountLabel(first.days.length, 'morning'),
  } as const;
  const compared = compare(first, second, [
    energyShare('fresh'),
    closeTime,
    eveningWords,
    repeatShare,
  ]);
  return compared.length === 0
    ? tooFew(
        draft,
        `${context.the} has ${daysLabel(first.days)} with a morning scripture and ${second.days.length} without.`,
      )
    : findingOf({ ...draft, ...comparisonOf(first, second, compared) });
};

export const dayAfter = (context: FindingContext): Finding => {
  const nextOf = (days: ReadonlyArray<InsightsDay>) =>
    days
      .map((day) => context.on(shiftJournalDate(day.date, 1)))
      .filter((next) => next.energy !== null && next.date <= context.today);
  const first: Kind = {
    name: 'days after a drained day',
    label: 'After a drained day',
    days: nextOf(context.days.filter((day) => day.energy === 'drained')),
  };
  const second: Kind = {
    name: 'days after an okay or a fresh one',
    label: 'After an okay or a fresh day',
    days: nextOf(
      context.days.filter(
        (day) => day.energy === 'okay' || day.energy === 'fresh',
      ),
    ),
  };
  const draft = {
    id: 'day-after',
    question: 'What follows a drained day?',
    basis: `${daysLabel(first.days)} after a drained one`,
  } as const;
  const compared = compare(first, second, [
    energyShare('drained'),
    energyShare('fresh'),
    eveningWords,
  ]);
  return compared.length === 0
    ? tooFew(
        draft,
        `${context.the} has ${journalCountLabel(first.days.length, 'rated day')} after a drained one.`,
      )
    : findingOf({ ...draft, ...comparisonOf(first, second, compared) });
};
