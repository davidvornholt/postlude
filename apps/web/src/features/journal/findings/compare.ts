/**
 * Two kinds of day set against each other on several measures, the shape most
 * findings share: days you would repeat against days you would not, mornings
 * with scripture against mornings without, this week against the weeks before.
 *
 * Each measure is compared on the days that have a value for it, and only when
 * both kinds have enough (`stats.ts`). What the day metrics measured is
 * compared only across days measured under one metrics version
 * (`day-measures.ts`). The sentences always carry both values and both counts,
 * and never say that one thing brings about the other.
 */

import { comparableDays } from '../day-measures.ts';
import type { InsightsDay } from '../insights-view.ts';
import type { FindingPart } from './finding.ts';
import { capitalized, countOf, listOf } from './phrases.ts';
import { type Contrast, contrastOf, minimumGroup, shareOf } from './stats.ts';
import { heightBy, litWhere, windowRow } from './windows.ts';

export type Measure = {
  /** As a sentence lists it: "screen time". */
  readonly name: string;
  /** Above its picture: "Screen time". */
  readonly heading: string;
  /** What a window's height means: "the day's screen time". */
  readonly height: string;
  /** Null on a day that has no value, which leaves the day out. */
  readonly value: (day: InsightsDay) => number | null;
  readonly centre: 'mean' | 'median';
  /** The smallest difference worth saying, in the measure's own unit. */
  readonly floor: number;
  /** A group's typical value: "4 h 14 min". */
  readonly label: (value: number) => string;
  /** What the first kind did against the second: "had 2 h less screen time". */
  readonly said: (difference: number) => string;
  /** The value is one or nothing: whether the day shows something. */
  readonly share?: boolean;
  /** Read from the day metrics, so only one metrics version is compared. */
  readonly measured?: boolean;
};

export type Kind = {
  /** In a sentence: "days you would repeat". */
  readonly name: string;
  /** Beside its row of windows: "Would repeat". */
  readonly label: string;
  readonly days: ReadonlyArray<InsightsDay>;
};

export type Compared = {
  readonly measure: Measure;
  readonly contrast: Contrast;
  /** Both values and both counts: "4 h 14 min against 6 h 45 min, on 55 and 23 days". */
  readonly figures: string;
  readonly part: FindingPart;
};

const valued = (
  days: ReadonlyArray<InsightsDay>,
  measure: Measure,
): ReadonlyArray<InsightsDay> =>
  days.filter((day) => measure.value(day) !== null);

const figuresOf = (
  measure: Measure,
  contrast: Contrast,
  first: ReadonlyArray<InsightsDay>,
  second: ReadonlyArray<InsightsDay>,
): string => {
  if (measure.share === true) {
    const hit = (day: InsightsDay) => measure.value(day) === 1;
    return `on ${countOf(shareOf(first, hit))} days against ${countOf(shareOf(second, hit))}`;
  }
  return `${measure.label(contrast.first)} against ${measure.label(contrast.second)}, on ${first.length} and ${second.length} days`;
};

const compareOn = (
  measure: Measure,
  first: Kind,
  second: Kind,
  firstNeeds: number,
): ReadonlyArray<Compared> => {
  const pool =
    measure.measured === true
      ? new Set<InsightsDay>(comparableDays([...first.days, ...second.days]))
      : undefined;
  const pick = (days: ReadonlyArray<InsightsDay>) =>
    valued(
      pool === undefined ? days : days.filter((day) => pool.has(day)),
      measure,
    );
  const firstDays = pick(first.days);
  const secondDays = pick(second.days);
  const numberOf = (day: InsightsDay) => measure.value(day) ?? 0;
  const contrast = contrastOf(
    firstDays.map(numberOf),
    secondDays.map(numberOf),
    { centre: measure.centre, floor: measure.floor, firstNeeds },
  );
  if (contrast === undefined) {
    return [];
  }
  const height =
    measure.share === true
      ? litWhere<InsightsDay>((day) => measure.value(day) === 1)
      : heightBy([...firstDays, ...secondDays], measure.value);
  const rowOf = (kind: Kind, days: ReadonlyArray<InsightsDay>, value: number) =>
    windowRow({ label: kind.label, value: measure.label(value), days }, height);
  return [
    {
      measure,
      contrast,
      figures: figuresOf(measure, contrast, firstDays, secondDays),
      part: {
        heading: measure.heading,
        caption: `One window a day. ${measure.height}`,
        picture: {
          kind: 'rows',
          rows: [
            rowOf(first, firstDays, contrast.first),
            rowOf(second, secondDays, contrast.second),
          ],
        },
      },
    },
  ];
};

/** Every measure both kinds have enough days for, the largest difference first. */
export const compare = (
  first: Kind,
  second: Kind,
  measures: ReadonlyArray<Measure>,
  firstNeeds = minimumGroup,
): ReadonlyArray<Compared> =>
  measures
    .flatMap((measure) => compareOn(measure, first, second, firstNeeds))
    .sort((one, other) => other.contrast.strength - one.contrast.strength);

export type Comparison = {
  readonly answer: string;
  readonly detail: string;
  /** Nothing differs, and something lies apart on too few days to tell. */
  readonly unclear: boolean;
  readonly strength: number;
  readonly parts: ReadonlyArray<FindingPart>;
};

const namesOf = (items: ReadonlyArray<Compared>): string =>
  listOf(items.map((item) => item.measure.name));

/**
 * What did not differ, in two sentences at most: what lay close together, and
 * what lay apart on too few days to tell (`stats.ts`).
 */
const alikeSentences = (
  same: ReadonlyArray<Compared>,
  close: (names: string, count: number) => string,
  untold: (names: string) => string,
): string => {
  const near = same.filter((item) => !item.contrast.unclear);
  const apart = same.filter((item) => item.contrast.unclear);
  return [
    near.length === 0 ? '' : close(namesOf(near), near.length),
    apart.length === 0 ? '' : untold(namesOf(apart)),
  ]
    .filter((sentence) => sentence !== '')
    .join(' ');
};

const figuresSentence = (item: Compared | undefined): string =>
  item === undefined
    ? ''
    : `${capitalized(item.measure.name)}: ${item.figures}.`;

/** Nothing measured was found to differ between the two kinds. */
const alike = (
  first: Kind,
  second: Kind,
  same: ReadonlyArray<Compared>,
): Pick<Comparison, 'answer' | 'detail' | 'unclear'> => {
  const apart = same.filter((item) => item.contrast.unclear);
  const [shown] = same;
  return {
    answer: alikeSentences(
      same,
      (names) =>
        `${capitalized(first.name)} and ${second.name} were about the same in ${names}.`,
      (names) =>
        `Too few days to tell whether ${first.name} and ${second.name} differ in ${names}.`,
    ),
    // The figures of whatever lies apart are the ones a reader asks for.
    detail:
      apart.length === 0
        ? figuresSentence(shown)
        : apart.map(figuresSentence).join(' '),
    unclear: apart.length > 0,
  };
};

/**
 * The sentences for a comparison that has at least one measure: the largest
 * difference as the answer, the others after it, and then what did not differ.
 */
export const comparisonOf = (
  first: Kind,
  second: Kind,
  compared: ReadonlyArray<Compared>,
): Comparison => {
  const differing = compared.filter((item) => !item.contrast.same);
  const same = compared.filter((item) => item.contrast.same);
  const [lead, ...others] = differing;
  const parts = compared.map((item) => item.part);
  if (lead === undefined) {
    return { ...alike(first, second, same), strength: 0, parts };
  }
  return {
    answer: `${capitalized(first.name)} ${lead.measure.said(lead.contrast.difference)} than ${second.name} (${lead.figures}).`,
    detail: [
      ...others.map(
        (item) =>
          `They ${item.measure.said(item.contrast.difference)} (${item.figures}).`,
      ),
      alikeSentences(
        same,
        (names, count) =>
          `${capitalized(names)} ${count === 1 ? 'was' : 'were'} about the same.`,
        (names) => `Too few days to tell whether they differ in ${names}.`,
      ),
    ]
      .filter((sentence) => sentence !== '')
      .join(' '),
    unclear: false,
    strength: lead.contrast.strength,
    parts,
  };
};
