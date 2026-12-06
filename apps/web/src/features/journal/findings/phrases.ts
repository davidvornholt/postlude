/** The wording the findings share, so every one counts and names alike. */

import { clockLabel } from '../insights-clock.ts';
import { durationLabel } from '../insights-labels.ts';
import { journalNumberLabel } from '../journal-labels.ts';
import { fractionOf, type Share } from './stats.ts';

const percent = 100;

/** "a, b and c". */
export const listOf = (items: ReadonlyArray<string>): string => {
  const last = items.at(-1);
  if (last === undefined) {
    return '';
  }
  return items.length === 1
    ? last
    : `${items.slice(0, -1).join(', ')} and ${last}`;
};

/** "5 of 13": the count a share is always said with. */
export const countOf = ({ hits, total }: Share): string =>
  `${journalNumberLabel(hits)} of ${journalNumberLabel(total)}`;

export const percentOf = (share: Share): string =>
  `${Math.round(fractionOf(share) * percent)}%`;

/** "2 h 31 min" for a difference in either direction. */
export const minutesLabel = (minutes: number): string =>
  durationLabel(Math.round(Math.abs(minutes)));

export const timeLabel = (dayMinute: number): string => clockLabel(dayMinute);

export const wordsLabel = (words: number): string =>
  journalNumberLabel(Math.round(words));

const tenth = 10;

/** A count that may be a fraction, to one decimal: "2.7". */
export const averageLabel = (value: number): string =>
  journalNumberLabel(Math.round(value * tenth) / tenth);

/** "later" or "earlier", "more" or "fewer", by the sign of a difference. */
export const directionOf = (
  difference: number,
  above: string,
  below: string,
): string => (difference > 0 ? above : below);

/**
 * What a finding says where two groups lie apart on too few days to rule out
 * chance: neither that they differ nor that they are the same (`stats.ts`).
 */
export const cannotTell = (whether: string, figures: string): string =>
  `Too few days to tell whether ${whether} (${figures}).`;

export const capitalized = (text: string): string =>
  text.charAt(0).toUpperCase() + text.slice(1);
