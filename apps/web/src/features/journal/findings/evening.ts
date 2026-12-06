/**
 * How long the evening takes: from the first word of the evening's entry to
 * closing the day.
 *
 * Only an entry begun in the evening counts. One begun at noon and closed at
 * night says how long the day was, not how long the writing took.
 */

import { dayMinuteAt } from '../insights-clock.ts';
import type { InsightsDay } from '../insights-view.ts';
import { journalCountLabel } from '../journal-labels.ts';
import { type FindingContext, findingOf, ratedAt, tooFew } from './context.ts';
import type { Finding, FindingPart } from './finding.ts';
import { cannotTell, minutesLabel } from './phrases.ts';
import { contrastOf, median, minimumRecent } from './stats.ts';
import { heightBy, windowRow } from './windows.ts';

const question = 'How long does the evening take?';
const eveningHour = 17;
const eveningBegins = dayMinuteAt(eveningHour);
const lengthFloor = 5;

type Sitting = InsightsDay & { readonly length: number };

const sittingsOf = (days: ReadonlyArray<InsightsDay>): ReadonlyArray<Sitting> =>
  days.flatMap((day) =>
    day.writeMinute !== null &&
    day.closeMinute !== null &&
    day.writeMinute >= eveningBegins &&
    day.closeMinute >= day.writeMinute
      ? [{ ...day, length: day.closeMinute - day.writeMinute }]
      : [],
  );

const lengthOf = (sitting: Sitting): number => sitting.length;

const energyPart = (sittings: ReadonlyArray<Sitting>): FindingPart => {
  const height = heightBy(sittings, lengthOf);
  return {
    heading: 'By energy',
    caption:
      'One window an evening, by the energy the day was rated at. The light stands as high as the time from the first word to closing the day. The time is the middle one of the group.',
    picture: {
      kind: 'rows',
      rows: (
        [
          ['Fresh', 'fresh'],
          ['Okay', 'okay'],
          ['Drained', 'drained'],
        ] as const
      ).flatMap(([label, energy]) => {
        const days = ratedAt(sittings, energy);
        return days.length === 0
          ? []
          : [
              windowRow(
                {
                  label,
                  value: minutesLabel(median(days.map(lengthOf))),
                  days,
                },
                height,
              ),
            ];
      }),
    },
  };
};

const byEnergy = (
  sittings: ReadonlyArray<Sitting>,
): { readonly sentence: string; readonly strength: number } => {
  const drained = ratedAt(sittings, 'drained');
  const fresh = ratedAt(sittings, 'fresh');
  const contrast = contrastOf(drained.map(lengthOf), fresh.map(lengthOf), {
    centre: 'median',
    floor: lengthFloor,
  });
  if (contrast === undefined) {
    return { sentence: '', strength: 0 };
  }
  const figures = `${minutesLabel(contrast.first)} against ${minutesLabel(contrast.second)}, on ${drained.length} and ${fresh.length} days`;
  const alike = contrast.unclear
    ? cannotTell(
        'the evening takes longer on drained or on fresh days',
        figures,
      )
    : `On drained and on fresh days the evening took about as long (${figures}).`;
  return {
    sentence: contrast.same
      ? alike
      : `On drained days the evening took ${minutesLabel(contrast.difference)} ${contrast.difference > 0 ? 'longer' : 'less'} than on fresh ones (${figures}).`,
    strength: contrast.strength,
  };
};

/** Left out of a range without a single evening that was begun and closed. */
export const evening = (context: FindingContext): Finding | undefined => {
  const sittings = sittingsOf(context.days);
  if (sittings.length === 0) {
    return;
  }
  const draft = {
    id: 'evening',
    question,
    basis: journalCountLabel(sittings.length, 'evening'),
  } as const;
  if (sittings.length < minimumRecent) {
    return tooFew(
      draft,
      `${context.the} has ${draft.basis} that ${sittings.length === 1 ? 'was' : 'were'} begun after 17:00 and closed the same night.`,
    );
  }
  const energy = byEnergy(sittings);
  return findingOf({
    ...draft,
    answer: `Usually ${minutesLabel(median(sittings.map(lengthOf)))} from the first word to closing the day.`,
    ...(energy.strength === 0 ? {} : { headline: energy.sentence }),
    detail: energy.sentence,
    strength: energy.strength,
    parts: [energyPart(sittings)],
  });
};
