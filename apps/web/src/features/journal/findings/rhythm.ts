/**
 * What the week and the year do: on which weekdays and in which months the
 * journal is written, how long its entries are, when its days are closed and
 * how they are rated.
 */

import { calendarWeekdayIndex } from '../calendar.ts';
import type { InsightsDay } from '../insights-view.ts';
import { parseJournalDate } from '../journal-day.ts';
import { journalCountLabel, journalMonthLabel } from '../journal-labels.ts';
import {
  closedDays,
  type FindingContext,
  findingOf,
  isWritten,
  tooFew,
} from './context.ts';
import type { Finding, FindingPart } from './finding.ts';
import { countOf, timeLabel, wordsLabel } from './phrases.ts';
import {
  median,
  minimumGroup,
  type Sentence,
  type Share,
  shareExtremesOf,
  shareOf,
  strongestFirst,
  valueExtremesOf,
} from './stats.ts';
import { windowRow, wordHeight } from './windows.ts';

const weekdayNames = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

type Group = {
  readonly name: string;
  readonly days: ReadonlyArray<InsightsDay>;
};

const rated = (days: ReadonlyArray<InsightsDay>) =>
  days.filter((day) => day.energy !== null);

const freshShare = (days: ReadonlyArray<InsightsDay>): Share =>
  shareOf(rated(days), (day) => day.energy === 'fresh');

/** "most often on Thursdays (on 13 of 27 rated days) and least often on …". */
const freshSentence = (
  groups: ReadonlyArray<Group>,
  place: (group: Group) => string,
  one: 'weekday' | 'month',
): Sentence => {
  const extremes = shareExtremesOf(
    groups.map((group) => ({ group, share: freshShare(group.days) })),
  );
  if (extremes === undefined) {
    return { sentence: '', strength: 0 };
  }
  const { most, least } = extremes;
  return {
    sentence: extremes.same
      ? `No ${one} stands out for fresh days.`
      : `You were fresh most often ${place(most.group)} (on ${countOf(most.share)} rated days) and least often ${place(least.group)} (on ${countOf(least.share)}).`,
    strength: extremes.strength,
  };
};

const weekPart = (groups: ReadonlyArray<Group>): FindingPart => ({
  heading: 'Seven days',
  caption:
    "One window a day, by weekday. Its light stands as high as the day's writing, in the colour of the energy it was rated at. A dark window is a day without either.",
  picture: {
    kind: 'rows',
    rows: groups.map((group) =>
      windowRow(
        {
          label: `${group.name}s`,
          value: `written on ${shareOf(group.days, isWritten).hits}, fresh on ${freshShare(group.days).hits}`,
          days: group.days,
        },
        wordHeight,
      ),
    ),
  },
});

export const week = (context: FindingContext): Finding => {
  const groups = weekdayNames.map((name, index) => ({
    name,
    days: context.days.filter(
      (day) => calendarWeekdayIndex(day.date) === index,
    ),
  }));
  const draft = {
    id: 'week',
    question: 'What does the week do?',
    basis: journalCountLabel(context.days.length, 'day'),
  } as const;
  const writing = shareExtremesOf(
    groups.map((group) => ({ group, share: shareOf(group.days, isWritten) })),
  );
  if (writing === undefined) {
    return tooFew(
      draft,
      `A weekday needs ${minimumGroup} of its days, and ${context.here} has fewer.`,
    );
  }
  const on = (group: Group) => `on ${group.name}s`;
  const written: Sentence = {
    sentence: writing.same
      ? `No weekday stands out for how often you write (between ${countOf(writing.least.share)} ${writing.least.group.name}s and ${countOf(writing.most.share)} ${writing.most.group.name}s).`
      : `You write most often on ${writing.most.group.name}s (on ${countOf(writing.most.share)}) and least often on ${writing.least.group.name}s (on ${countOf(writing.least.share)}).`,
    strength: writing.strength,
  };
  return findingOf({
    ...draft,
    ...strongestFirst([written, freshSentence(groups, on, 'weekday')]),
    parts: [weekPart(groups)],
  });
};

const monthsPerYear = 12;
const timeFloor = 10;
const wordFloor = 30;

const closeSentence = (groups: ReadonlyArray<Group>): Sentence => {
  const extremes = valueExtremesOf(
    groups.map((group) => ({
      group,
      values: closedDays(group.days).map((day) => day.closeMinute),
    })),
    timeFloor,
  );
  if (extremes === undefined) {
    return { sentence: '', strength: 0 };
  }
  const said = (item: typeof extremes.most) =>
    `in ${item.group.name} (${timeLabel(median(item.values))}, ${item.values.length} closed days)`;
  return {
    sentence: extremes.same
      ? `No month stands out for when the light went out (between ${timeLabel(median(extremes.least.values))} and ${timeLabel(median(extremes.most.values))}).`
      : `The light went out latest ${said(extremes.most)} and earliest ${said(extremes.least)}.`,
    strength: extremes.strength,
  };
};

const lengthSentence = (groups: ReadonlyArray<Group>): Sentence => {
  const extremes = valueExtremesOf(
    groups.map((group) => ({
      group,
      values: group.days
        .filter((day) => day.journalWords > 0)
        .map((day) => day.journalWords),
    })),
    wordFloor,
  );
  if (extremes === undefined) {
    return { sentence: '', strength: 0 };
  }
  const said = (item: typeof extremes.most) =>
    `in ${item.group.name} (${wordsLabel(median(item.values))} words, ${item.values.length} evenings)`;
  return {
    sentence: extremes.same
      ? `No month stands out for the length of its entries (between ${wordsLabel(median(extremes.least.values))} and ${wordsLabel(median(extremes.most.values))} words).`
      : `Entries were longest ${said(extremes.most)} and shortest ${said(extremes.least)}.`,
    strength: extremes.strength,
  };
};

const monthValue = (days: ReadonlyArray<InsightsDay>): string => {
  const closed = closedDays(days);
  const lengths = days
    .filter((day) => day.journalWords > 0)
    .map((day) => day.journalWords);
  return [
    closed.length === 0
      ? ''
      : timeLabel(median(closed.map((day) => day.closeMinute))),
    lengths.length === 0 ? '' : `${wordsLabel(median(lengths))} words`,
  ]
    .filter((text) => text !== '')
    .join(', ');
};

const yearPart = (
  context: FindingContext,
  groups: ReadonlyArray<Group>,
): FindingPart => ({
  heading: 'Twelve months',
  caption: `One window a day that was written or rated, by month${context.withYear ? ', with the days of every year together' : ''}. Its light stands as high as the day's writing, in the colour of its energy. Beside each month stand its usual close time and length of entry.`,
  picture: {
    kind: 'rows',
    rows: groups
      .filter((group) => group.days.length > 0)
      .map((group) =>
        windowRow(
          {
            label: group.name,
            value: monthValue(group.days),
            days: group.days,
          },
          wordHeight,
        ),
      ),
  },
});

export const year = (context: FindingContext): Finding => {
  const kept = context.days.filter(
    (day) => isWritten(day) || day.energy !== null,
  );
  const groups = Array.from({ length: monthsPerYear }, (_, index) => ({
    name: journalMonthLabel(index + 1),
    days: kept.filter((day) => parseJournalDate(day.date).month === index + 1),
  }));
  const draft = {
    id: 'year',
    question: 'What does the year do?',
    basis: journalCountLabel(kept.length, 'day'),
  } as const;
  const said = strongestFirst([
    closeSentence(groups),
    lengthSentence(groups),
    freshSentence(groups, (group) => `in ${group.name}`, 'month'),
  ]);
  return said.answer === ''
    ? tooFew(
        draft,
        `Two months need ${minimumGroup} closed, written or rated days each, and ${context.here} has fewer.`,
      )
    : findingOf({ ...draft, ...said, parts: [yearPart(context, groups)] });
};
