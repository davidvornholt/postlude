/**
 * What the screen takes: how much of a day went to it, which areas /wrap put
 * that time in, and how drained days differ from fresh ones in it.
 */

import { comparableDays, type MeasuredDay } from '../day-measures.ts';
import type { InsightsDay } from '../insights-view.ts';
import { journalCountLabel } from '../journal-labels.ts';
import { compare, comparisonOf, type Kind } from './compare.ts';
import {
  type FindingContext,
  findingOf,
  ratedAt,
  tooFew,
  valuesOf,
} from './context.ts';
import type { Finding, FindingPart } from './finding.ts';
import { measuredBasis } from './kinds.ts';
import { screenStart, screenTime, timeAway } from './measures.ts';
import { minutesLabel } from './phrases.ts';
import { mean, minimumRecent, sum } from './stats.ts';
import { heightBy, windowRow } from './windows.ts';

type Measured = MeasuredDay<InsightsDay>;

const question = 'What does the screen take?';
const mostAreas = 5;

type Area = {
  readonly id: string;
  readonly label: string;
  readonly days: ReadonlyArray<Measured>;
  readonly minutes: number;
};

const minutesIn =
  (id: string) =>
  (day: Measured): number | null =>
    day.metrics.areas.find((area) => area.id === id)?.minutes ?? null;

/** The areas the days hold, the one with the most time first. */
const areasOf = (days: ReadonlyArray<Measured>): ReadonlyArray<Area> => {
  const labels = new Map<string, string>();
  for (const day of days) {
    for (const area of day.metrics.areas) {
      labels.set(area.id, area.label);
    }
  }
  return [...labels]
    .map(([id, label]) => {
      const held = days.filter((day) => minutesIn(id)(day) !== null);
      return {
        id,
        label,
        days: held,
        minutes: sum(valuesOf(held, minutesIn(id))),
      };
    })
    .filter((area) => area.days.length > 0)
    .sort((first, second) => second.minutes - first.minutes);
};

const perDay = (area: Area): string =>
  `${minutesLabel(area.minutes / area.days.length)} a day`;

const areasPart = (areas: ReadonlyArray<Area>): FindingPart => {
  const shown = areas.slice(0, mostAreas);
  const largest = heightBy(
    shown.flatMap((area) => valuesOf(area.days, minutesIn(area.id))),
    (minutes: number) => minutes,
  );
  return {
    heading: 'Where it went',
    caption:
      'One window a measured day in each row. The light stands as high as the time /wrap put in that area, which is an estimate.',
    picture: {
      kind: 'rows',
      rows: shown.map((area) =>
        windowRow(
          { label: area.label, value: perDay(area), days: area.days },
          (day) => largest(minutesIn(area.id)(day) ?? 0),
        ),
      ),
    },
  };
};

const allDaysPart = (days: ReadonlyArray<Measured>): FindingPart => ({
  heading: 'Screen time',
  caption: `One window a measured day. ${screenTime.height}`,
  picture: {
    kind: 'rows',
    rows: [
      windowRow(
        {
          label: 'Measured days',
          value: minutesLabel(mean(valuesOf(days, screenTime.value))),
          days,
        },
        heightBy(days, screenTime.value),
      ),
    ],
  },
});

/** Left out of a range in which /wrap measured no screen time. */
export const screen = (context: FindingContext): Finding | undefined => {
  const measured = comparableDays(context.days).filter(
    (day) => day.metrics.activeMinutes !== null,
  );
  if (measured.length === 0) {
    return;
  }
  const draft = {
    id: 'screen',
    question,
    basis: measuredBasis(context, context.days),
  } as const;
  if (measured.length < minimumRecent) {
    return tooFew(
      draft,
      `${context.the} has ${journalCountLabel(measured.length, 'measured day')}.`,
    );
  }
  const areas = areasOf(measured);
  const [largest] = areas;
  const drained: Kind = {
    name: 'drained days',
    label: 'Drained',
    days: ratedAt(measured, 'drained'),
  };
  const fresh: Kind = {
    name: 'fresh ones',
    label: 'Fresh',
    days: ratedAt(measured, 'fresh'),
  };
  const compared = compare(drained, fresh, [screenTime, screenStart, timeAway]);
  const comparison =
    compared.length === 0 ? undefined : comparisonOf(drained, fresh, compared);
  return findingOf({
    ...draft,
    answer: `${minutesLabel(mean(valuesOf(measured, screenTime.value)))} of screen time on an average measured day.`,
    ...(comparison === undefined || comparison.strength === 0
      ? {}
      : { headline: comparison.answer }),
    detail: [
      largest === undefined
        ? ''
        : `Most of it went to ${largest.label} (${perDay(largest)}, by /wrap's estimate).`,
      comparison?.answer ?? '',
      comparison?.detail ?? '',
    ]
      .filter((sentence) => sentence !== '')
      .join(' '),
    strength: comparison?.strength ?? 0,
    parts: [
      ...(comparison?.parts ?? [allDaysPart(measured)]),
      ...(areas.length === 0 ? [] : [areasPart(areas)]),
    ],
  });
};
