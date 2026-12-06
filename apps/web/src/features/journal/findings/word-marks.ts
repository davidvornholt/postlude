/**
 * Which words mark a kind of day, and which are new: the counting behind the
 * words finding (`words.ts`).
 *
 * A word marks a kind of day only when both kinds have enough days
 * (`stats.ts`), the word stands on at least `fewestDays` days of the range,
 * its share among the two kinds differs by `widestGap`, and it is at least
 * `manyTimes` as frequent on the one kind as on the other. A longer evening
 * holds more words, so where one kind of day is written longer, every word
 * would seem to mark it. Each share is therefore first evened to the length
 * an evening of either kind usually has. A word is new when no earlier
 * evening of the journal holds it, which can only be said once the journal
 * has `fewestEarlier` evenings before the range.
 */

import { rangeDates } from '../insights-range.ts';
import type { InsightsDay } from '../insights-view.ts';
import type { FindingContext } from './context.ts';
import {
  fractionOf,
  manyBar,
  mean,
  minimumGroup,
  type Share,
  shareContrastOf,
} from './stats.ts';

const fewestDays = 4;
const widestGap = 0.12;
const manyTimes = 2;
const fewestEarlier = 20;

export type Evening = {
  readonly day: InsightsDay;
  readonly words: ReadonlySet<string>;
};

export const eveningsOf = (context: FindingContext): ReadonlyArray<Evening> =>
  context.days.flatMap((day) => {
    const words = context.words.days.get(day.date);
    return words === undefined ? [] : [{ day, words }];
  });

/** On how many of the evenings each word stands. */
export const daysByWord = (
  evenings: ReadonlyArray<Evening>,
): ReadonlyMap<string, number> => {
  const counts = new Map<string, number>();
  for (const { words } of evenings) {
    for (const word of words) {
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  return counts;
};

export type Marked = {
  readonly word: string;
  readonly fresh: Share;
  readonly drained: Share;
  /** The fresh share less the drained one, both evened for length. */
  readonly gap: number;
  readonly strength: number;
};

/** How many different words an evening of these usually holds. */
const lengthOf = (evenings: ReadonlyArray<Evening>): number =>
  mean(evenings.map(({ words }) => words.size));

/** Every word frequent enough to say something, with its share on each kind of day. */
export const markedWords = (
  evenings: ReadonlyArray<Evening>,
): ReadonlyArray<Marked> => {
  const fresh = evenings.filter(({ day }) => day.energy === 'fresh');
  const drained = evenings.filter(({ day }) => day.energy === 'drained');
  if (fresh.length < minimumGroup || drained.length < minimumGroup) {
    return [];
  }
  const onFresh = daysByWord(fresh);
  const onDrained = daysByWord(drained);
  const usual = lengthOf([...fresh, ...drained]);
  const evened = (share: Share, length: number): number =>
    length === 0 ? 0 : Math.min(1, (fractionOf(share) * usual) / length);
  const freshLength = lengthOf(fresh);
  const drainedLength = lengthOf(drained);
  return [...daysByWord(evenings)]
    .filter(([, days]) => days >= fewestDays)
    .flatMap(([word]) => {
      const freshShare = { hits: onFresh.get(word) ?? 0, total: fresh.length };
      const drainedShare = {
        hits: onDrained.get(word) ?? 0,
        total: drained.length,
      };
      const plain = fractionOf(freshShare) - fractionOf(drainedShare);
      const onFreshDays = evened(freshShare, freshLength);
      const onDrainedDays = evened(drainedShare, drainedLength);
      const gap = onFreshDays - onDrainedDays;
      const contrast = shareContrastOf(freshShare, drainedShare, manyBar);
      // Length alone can turn a gap round, and such a word marks nothing.
      const marks =
        contrast !== undefined &&
        !contrast.same &&
        Math.abs(gap) >= widestGap &&
        Math.sign(gap) === Math.sign(plain) &&
        Math.max(onFreshDays, onDrainedDays) >=
          manyTimes * Math.min(onFreshDays, onDrainedDays);
      return marks
        ? [
            {
              word,
              fresh: freshShare,
              drained: drainedShare,
              gap,
              strength: contrast.strength * Math.min(1, Math.abs(gap / plain)),
            },
          ]
        : [];
    });
};

export type New = {
  readonly word: string;
  readonly days: number;
  readonly first: string;
};

const fewestNewInWeek = 2;
const fewestNewElsewhere = 3;

/**
 * On how many evenings of the range a word must stand before the page names
 * it, as new or as returning. A word written once stays on the server.
 */
export const fewestNew = (context: FindingContext): number =>
  context.range.kind === 'week' ? fewestNewInWeek : fewestNewElsewhere;

/** The words no evening before the range holds, the most frequent first. */
export const newWords = (
  context: FindingContext,
  evenings: ReadonlyArray<Evening>,
): ReadonlyArray<New> | undefined => {
  const [start] = rangeDates(context.range);
  const earlier = [...context.words.days.keys()].filter(
    (date) => start !== undefined && date < start,
  );
  if (start === undefined || earlier.length < fewestEarlier) {
    return;
  }
  const fewest = fewestNew(context);
  return [...daysByWord(evenings)]
    .flatMap(([word, days]) => {
      const first = context.words.firstSeen.get(word) ?? '';
      return days >= fewest && first >= start ? [{ word, days, first }] : [];
    })
    .sort(
      (one, other) =>
        other.days - one.days || one.first.localeCompare(other.first),
    );
};
