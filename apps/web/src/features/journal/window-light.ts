/**
 * What a day's window shows, everywhere a day is drawn as one: the week above
 * a day, a month, a year and the pictures of Insights.
 *
 * A window is dark until something is written or rated on its day. How much
 * was written sets how high the light stands, and the energy the day was rated
 * at sets its colour, so a glance at a month tells how much was written and
 * how the days felt without a number on it.
 */

import { dayWords, type WordCounts } from './activity.ts';
import {
  energyOptions,
  type RatingStep,
  ratingStepOf,
} from './evening-labels.ts';
import { journalCountLabel } from './journal-labels.ts';
import type { Energy } from './schemas/day-rating.ts';

/** The colour of a window's light: a rating's step, or the grey of a day not rated. */
export type WindowLight = RatingStep | 'none';

/** A window's glass is divided into this many slats, lit from the sill upward. */
export const windowSlats = 8;

/**
 * One more slat for every 75 words. The scale is fixed rather than fitted to the days on show, so the same
 * height means the same amount of writing in every month and every year.
 */
const wordsPerSlat = 75;

/** How many slats a count of words lights: none for none, and never more than all. */
export const litSlats = (words: number): number =>
  words <= 0 ? 0 : Math.min(windowSlats, Math.ceil(words / wordsPerSlat));

export const windowLightOf = (energy: Energy | null): WindowLight =>
  ratingStepOf(energyOptions, energy) ?? 'none';

/** A day as its window needs it. */
export type WindowDay = WordCounts & {
  readonly energy: Energy | null;
};

export type WindowLook =
  /** Nothing written and nothing rated: dark glass. */
  | { readonly state: 'empty' }
  | {
      readonly state: 'lit';
      readonly light: WindowLight;
      /** From one to `windowSlats`. A day rated but not written still shows one. */
      readonly slats: number;
    };

/** The window of a day that has begun. */
export const windowLookOf = (day: WindowDay): WindowLook => {
  const slats = litSlats(dayWords(day));
  if (slats === 0 && day.energy === null) {
    return { state: 'empty' };
  }
  return {
    state: 'lit',
    light: windowLightOf(day.energy),
    slats: Math.max(1, slats),
  };
};

/** What a window shows, in words for a reader who cannot see it. */
export const windowWords = (day: WindowDay): ReadonlyArray<string> => {
  const words = dayWords(day);
  const energy = energyOptions.find((option) => option.value === day.energy);
  return [
    ...(words > 0 ? [journalCountLabel(words, 'word')] : []),
    ...(energy === undefined ? [] : [`energy ${energy.label.toLowerCase()}`]),
  ];
};
