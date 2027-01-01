/**
 * The years before the last few days: which days were written comes from
 * `sampleJournal` and how each went from `sampleMoods`, and this decides what
 * else each one holds. Most written days are rated and closed, and every
 * closed day has its day in brief, and a closed Sunday its week's note, so the calendar and the
 * memories of earlier years show briefs. /wrap has been measuring for less
 * than a year, so older days have no report.
 *
 * How a day went shows in more than its ratings, so that Insights has
 * something to find: a drained day is written shorter, in its own words, and
 * closed later, summer evenings run longer than winter ones and are written
 * shorter, and a day begun with scripture is closed a little sooner.
 */

import { parseJournalDate, shiftJournalDate } from '../journal-day.ts';
import {
  at,
  type DayContext,
  latest,
  minutesAfter,
  ratedAt,
  readyNote,
  type SampleDay,
  type SampleEntry,
  type SampleRating,
  wrapFor,
} from './sample-day.ts';
import { inSeason, summer, winter } from './sample-evening-topics.ts';
import { sampleEvening } from './sample-evening.ts';
import type { ActivityDay } from './sample-journal.ts';
import type { SampleMood } from './sample-mood.ts';
import { sampleMorningNotes, sampleReference } from './sample-morning.ts';
import { between, chance, type Span, within } from './sample-random.ts';

/** The oldest day /wrap measured, counted back from today. */
export const wrapWindowDays = 330;
/** Before this many days ago, /wrap measured under its first version. */
export const firstVersionBefore = 290;

const wrapChance = 0.85;
const ratingChance = 0.85;
const partialRatingChance = 0.08;
const ratingOnlyChance = 0.04;
const writtenLaterChance = 0.03;
const morningHour = 6;
const morningMinutes = 110;
const eveningHour = 20;
const eveningMinutes = 115;
const nextMorningHour = 8;
const nextMorningMinutes = 200;
/** Days are closed after /wrap has run, so their notes can read its numbers. */
const closingHour = 22;
const closingDelay: Span = { low: 8, high: 48 };
/** Minutes a day's energy adds before it is closed, and what else does. */
const energyDelay = { drained: 32, okay: 8, fresh: 0 } as const;
const summerDelay = 26;
const noMorningDelay = 14;
const lateNightDelay: Span = { low: 70, high: 170 };
/** How much of the usual length an evening of each energy is written to. */
const energyLength = { drained: 0.8, okay: 1, fresh: 1.05 } as const;
/**
 * The share of a drawn length an ordinary evening is written to. The topics
 * run out near 500 words, so without it most evenings would be as long as
 * the topics allow and none would differ by mood or season.
 */
const usualLength = 0.62;
const summerLength = 0.85;
const winterLength = 1.2;

const seasonLength = (date: string): number => {
  const { month } = parseJournalDate(date);
  if (inSeason(summer, month)) {
    return summerLength;
  }
  return inSeason(winter, month) ? winterLength : 1;
};

/** How long after the closing hour a day of this mood is closed, in minutes. */
const closingMinutes = (
  context: DayContext,
  mood: SampleMood,
  hasMorning: boolean,
): number =>
  within(context.random, closingDelay) +
  energyDelay[mood.energy] +
  (inSeason(summer, parseJournalDate(context.date).month) ? summerDelay : 0) +
  (hasMorning ? 0 : noMorningDelay) +
  (mood.lateNight ? within(context.random, lateNightDelay) : 0);

/** An evening written the next morning, which its streak doesn't count. */
const writtenLater = (context: DayContext) =>
  at(
    { ...context, date: shiftJournalDate(context.date, 1) },
    nextMorningHour,
    between(context.random, 0, nextMorningMinutes),
  );

const historyEntry = (
  context: DayContext,
  activity: ActivityDay,
  mood: SampleMood,
): SampleEntry => {
  const { random } = context;
  const reference = activity.hasScripture ? sampleReference(random) : '';
  const notes = activity.scriptureWords > 0 ? sampleMorningNotes(random) : '';
  const scriptureFirstUsedAt =
    reference === '' && notes === ''
      ? null
      : at(context, morningHour, between(random, 0, morningMinutes));
  const journalFirstUsedAt = chance(random, writtenLaterChance)
    ? writtenLater(context)
    : at(context, eveningHour, between(random, 0, eveningMinutes));
  const evening = sampleEvening(
    random,
    context.date,
    Math.round(
      activity.journalWords *
        usualLength *
        energyLength[mood.energy] *
        seasonLength(context.date),
    ),
    { tone: mood.energy === 'okay' ? undefined : mood.energy },
  );
  return {
    journalMarkdown: evening.markdown,
    scriptureMarkdown: notes,
    scriptureReference: reference,
    journalFirstUsedAt,
    scriptureFirstUsedAt,
    updatedAt: latest(journalFirstUsedAt, scriptureFirstUsedAt),
    topics: evening.topics,
  };
};

const historyRating = (
  context: DayContext,
  entry: SampleEntry | undefined,
  mood: SampleMood,
  remembered: boolean,
): SampleRating | undefined => {
  const { random } = context;
  // The dice are thrown either way, so a remembered day shifts no other.
  const rated = chance(
    random,
    entry === undefined ? ratingOnlyChance : ratingChance,
  );
  if (!(rated || remembered)) {
    return;
  }
  const ratedTime = minutesAfter(
    latest(entry?.updatedAt ?? null, at(context, closingHour, 0)),
    closingMinutes(
      context,
      mood,
      entry !== undefined && entry.scriptureFirstUsedAt !== null,
    ),
  );
  const ratings = {
    energy: mood.energy,
    progress: mood.progress,
    repeatDay: mood.repeatDay,
  };
  const partly = chance(random, partialRatingChance);
  return partly && !remembered
    ? ratedAt({ ...ratings, progress: null, repeatDay: null }, ratedTime, false)
    : ratedAt(ratings, ratedTime, true);
};

export type HistoryDayInput = {
  /** How many days before today the day is. */
  readonly daysAgo: number;
  /** What was written, on a day that was. */
  readonly activity: ActivityDay | undefined;
  readonly mood: SampleMood;
  /**
   * The day is one "On this day" shows from an earlier year, so it is rated
   * in full and closed whatever the dice say, and has its day in brief.
   */
  readonly remembered: boolean;
};

/** One day of the history. */
export const sampleHistoryDay = (
  context: DayContext,
  { daysAgo, activity, mood, remembered }: HistoryDayInput,
): SampleDay => {
  const entry =
    activity === undefined ? undefined : historyEntry(context, activity, mood);
  const rating = historyRating(context, entry, mood, remembered);
  const measured =
    daysAgo <= wrapWindowDays && chance(context.random, wrapChance);
  const wrap = measured
    ? wrapFor(context, daysAgo > firstVersionBefore ? 1 : 2, mood)
    : undefined;
  const note =
    rating !== undefined && rating.closedAt !== null
      ? readyNote(context, rating, rating.closedAt, entry)
      : undefined;
  return {
    date: context.date,
    ...(entry === undefined ? {} : { entry }),
    ...(rating === undefined ? {} : { rating }),
    ...(wrap === undefined ? {} : { wrap }),
    ...(note === undefined ? {} : { note }),
  };
};
