/**
 * How each made-up day went: its three ratings, and whether the evening ran
 * late.
 *
 * Ratings drawn one by one from a hat would leave Insights nothing to find,
 * so these days lean the way a real run of days does. Midweek is heavy and
 * the weekend light, summer is brighter than winter, a morning with scripture
 * helps a little, and a late night or a drained day carries into the next
 * one. Progress goes with energy, and whether a day is worth repeating goes
 * with both. Chance still decides most of it, so every pattern has plenty of
 * days that go against it.
 */

import {
  type JournalDate,
  journalDateWeekday,
  parseJournalDate,
  shiftJournalDate,
} from '../journal-day.ts';
import type { Energy, Progress, RepeatDay } from '../schemas/day-rating.ts';
import { inSeason, summer, winter } from './sample-evening-topics.ts';
import { chance, type Random, seededRandom } from './sample-random.ts';

export type SampleMood = {
  readonly energy: Energy;
  readonly progress: Progress;
  readonly repeatDay: RepeatDay;
  /** The evening ran long, so the day was closed late. */
  readonly lateNight: boolean;
};

/** From Sunday on, as `journalDateWeekday` numbers them. */
const sundayLean = 0.15;
const mondayLean = -0.1;
const wednesdayLean = -0.3;
const thursdayLean = 0.05;
const saturdayLean = 0.3;
const weekdayLean = [
  sundayLean,
  mondayLean,
  0,
  wednesdayLean,
  thursdayLean,
  0,
  saturdayLean,
];
const friday = 5;
const seasonLean = 0.12;
const morningLean = 0.2;
const noMorningLean = -0.24;
const afterLateNight = -0.35;
const afterDrained = -0.25;
const lateNightChance = 0.07;
const weekendLateNightChance = 0.16;

/** A level is low under the first mark and high over the second. */
const energyMarks = { low: -0.5, high: 0.3 };
const progressMarks = { low: -0.42, high: 0.3 };
const repeatMarks = { low: -0.62, high: -0.05 };
const energyInProgress = 0.2;
const energyInRepeat = 0.45;
const progressInRepeat = 0.2;

/** Its own sequence, so the moods never shift what else the seed draws. */
const moodSalt = 7919;

/** From −1 to 1 and mostly near 0, like the sum of a day's small things. */
const swing = (random: Random): number => random() + random() - 1;

const levelOf = (
  score: number,
  { low, high }: typeof energyMarks,
): -1 | 0 | 1 => {
  if (score < low) {
    return -1;
  }
  return score > high ? 1 : 0;
};

const energies = { '-1': 'drained', '0': 'okay', '1': 'fresh' } as const;
const progresses = { '-1': 'little', '0': 'solid', '1': 'a_lot' } as const;
const repeats = { '-1': 'no', '0': 'partly', '1': 'yes' } as const;

const seasonOf = (date: JournalDate): number => {
  const { month } = parseJournalDate(date);
  if (inSeason(summer, month)) {
    return seasonLean;
  }
  return inSeason(winter, month) ? -seasonLean : 0;
};

const isLateNight = (random: Random, date: JournalDate): boolean => {
  const weekday = journalDateWeekday(date);
  return chance(
    random,
    weekday === friday || weekday === friday + 1
      ? weekendLateNightChance
      : lateNightChance,
  );
};

type Before = Pick<SampleMood, 'energy' | 'lateNight'> | undefined;

const moodOf = (
  random: Random,
  date: JournalDate,
  hasMorning: boolean,
  before: Before,
): SampleMood => {
  const lean =
    (weekdayLean[journalDateWeekday(date)] ?? 0) +
    seasonOf(date) +
    (hasMorning ? morningLean : noMorningLean) +
    (before?.lateNight === true ? afterLateNight : 0) +
    (before?.energy === 'drained' ? afterDrained : 0);
  const energy = levelOf(lean + swing(random), energyMarks);
  const progress = levelOf(
    energy * energyInProgress + swing(random),
    progressMarks,
  );
  const repeatDay = levelOf(
    energy * energyInRepeat + progress * progressInRepeat + swing(random),
    repeatMarks,
  );
  return {
    energy: energies[energy],
    progress: progresses[progress],
    repeatDay: repeats[repeatDay],
    lateNight: isLateNight(random, date),
  };
};

export type MoodsInput = {
  readonly today: JournalDate;
  readonly dayCount: number;
  readonly seed: number;
  /** Whether the day began with scripture. */
  readonly hasMorning: (date: JournalDate) => boolean;
};

/**
 * The mood of each of the `dayCount` days ending on `today`, drawn from the
 * oldest day forward, because a day leans on the one before it.
 */
export const sampleMoods = ({
  today,
  dayCount,
  seed,
  hasMorning,
}: MoodsInput): ReadonlyMap<JournalDate, SampleMood> => {
  const random = seededRandom(seed + moodSalt);
  const moods = new Map<JournalDate, SampleMood>();
  let before: Before;
  for (let daysAgo = dayCount - 1; daysAgo >= 0; daysAgo -= 1) {
    const date = shiftJournalDate(today, -daysAgo);
    const mood = moodOf(random, date, hasMorning(date), before);
    moods.set(date, mood);
    before = mood;
  }
  return moods;
};
