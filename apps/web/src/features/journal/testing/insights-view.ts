/**
 * Made-up journals for the Insights page, for tests and fixtures only. Nothing
 * here is anyone's writing: the days carry counts, ratings, times and day
 * metrics, and for their text a handful of words from the lists below.
 *
 * The hand-made week and month hold the cases the page has to tell apart: a
 * change of metrics version, a day without a report, numbers that were not
 * measured, days without a rating, and days still to come. The generated
 * journal spans years, so a year and all time have something to find.
 *
 * It is generated without a clock and without `Math.random`, so a test asserts
 * against the same journal every time it runs. The run-and-gap shape comes from
 * a two-state walk, in which writing tends to continue and a lapse tends to
 * last a few days, because a flat coin toss per day produces neither a streak
 * nor an empty week. The generated days lean the way the findings look for:
 * a drained day sits longer at the screen, is closed later and has its own
 * words, so a test can ask for a finding by name and get it.
 *
 * Views are assembled by the function the server function uses
 * (`insights-view-of.ts`), so a test reads the answers the page would show.
 */

import { measuresOf } from '../day-measures.ts';
import { dayMinuteAt } from '../insights-clock.ts';
import type { InsightsRange } from '../insights-range.ts';
import type { InsightsDay, InsightsView } from '../insights-view.ts';
import { insightsViewOf } from '../insights-view-of.ts';
import { type JournalDate, shiftJournalDate } from '../journal-day.ts';
import type { DayMetrics } from '../schemas/day-metrics.ts';
import type { Energy } from '../schemas/day-rating.ts';
import { sampleDayMetrics, testTimeZone } from './evening-view.ts';

/**
 * A day as a fixture writes it: with the full report the server cuts down,
 * and the evening's text, which the server reads its words from.
 */
export type SampleDay = Omit<InsightsDay, 'metrics'> & {
  readonly report: DayMetrics | null;
  readonly text: string;
};

export const blankDay = (date: JournalDate): SampleDay => ({
  date,
  journalWords: 0,
  scriptureWords: 0,
  hasScripture: false,
  scriptureBook: null,
  energy: null,
  progress: null,
  repeatDay: null,
  closed: false,
  closeMinute: null,
  writeMinute: null,
  morningMinute: null,
  report: null,
  text: '',
});

const insightsDayOf = ({
  report,
  text: _,
  ...day
}: SampleDay): InsightsDay => ({
  ...day,
  metrics: report === null ? null : measuresOf(report, testTimeZone),
});

/** A day with nothing stored, as the server reads it. */
export const unratedDay = (date: JournalDate): InsightsDay =>
  insightsDayOf(blankDay(date));

export const measured = (
  date: string,
  changes: Partial<DayMetrics> = {},
): DayMetrics => ({ ...sampleDayMetrics(date), ...changes });

const isWritten = (day: SampleDay): boolean =>
  day.journalWords + day.scriptureWords > 0 || day.hasScripture;

/** Insights opens on the first day with writing, a rating or a report. */
const isStored = (day: SampleDay): boolean =>
  isWritten(day) ||
  day.energy !== null ||
  day.progress !== null ||
  day.repeatDay !== null ||
  day.report !== null;

/** The range that holds the whole of this journal up to today. */
export const allTimeOf = (
  journal: ReadonlyArray<SampleDay>,
  today: JournalDate,
): InsightsRange => ({
  kind: 'all',
  from: journal.find(isStored)?.date ?? today,
  to: today,
});

/** The view the server function would send for this journal and range. */
export const sampleInsightsView = (
  journal: ReadonlyArray<SampleDay>,
  range: InsightsRange,
  today: JournalDate,
): InsightsView => {
  const stored = journal.filter((day) => day.date <= today && isStored(day));
  return insightsViewOf({
    range,
    today,
    earliest: journal.find(isStored)?.date,
    journal: stored.map(insightsDayOf),
    texts: stored
      .filter((day) => day.journalWords > 0)
      .map(({ date, text }) => ({ date, text })),
    exportAvailable: journal.some(isWritten),
  });
};

/** A time of day as the journal counts it, from the clock time it is said as. */
export const at = (clock: `${number}:${number}`): number => {
  const [hours = 0, minutes = 0] = clock.split(':').map(Number);
  return dayMinuteAt(hours, minutes);
};

export const evening = at('21:00');
export const morning = at('07:00');

export const energies = ['fresh', 'okay', 'okay', 'drained'] as const;
export const progresses = [
  'solid',
  'a_lot',
  'little',
  'solid',
  'solid',
] as const;
export const repeats = ['yes', 'partly', 'yes', 'no', 'partly', 'yes'] as const;
export const books = [
  'Psalms',
  'John',
  'Romans',
  'Isaiah',
  'Mark',
  'Genesis',
] as const;

/** The words an evening is made of. They are the whole of its text. */
export const everydayWords = [
  'Arbeit',
  'Bahn',
  'Garten',
  'Küche',
  'Musik',
  'Regen',
  'Werkstatt',
  'Zeitung',
] as const;
export const moodWords: Readonly<Record<Energy, ReadonlyArray<string>>> = {
  fresh: ['draußen', 'Sonne', 'leicht'],
  okay: [],
  drained: ['Bildschirm', 'zäh', 'Kopfschmerzen'],
};

export const minutesSpread = 300;
export const minutesFloor = 150;

const lehmerMultiplier = 48_271;
/** 2^31 − 1, prime, so the sequence visits every state before repeating. */
const lehmerModulus = 2_147_483_647;
const lehmerStates = lehmerModulus - 1;

const randomFrom = (seed: number) => {
  let state = (Math.abs(Math.trunc(seed)) % lehmerStates) + 1;
  return (): number => {
    state = (state * lehmerMultiplier) % lehmerModulus;
    return (state - 1) / lehmerStates;
  };
};

const pick = <Item>(items: ReadonlyArray<Item>, random: () => number) =>
  items[Math.floor(random() * items.length)] ?? null;

const continueChance = 0.72;
const returnChance = 0.3;
const minimumWords = 80;
const wordSpread = 820;
const scriptureChance = 0.55;
const scriptureWords = 40;
const ratedChance = 0.85;
const reportChance = 0.8;
const closedChance = 0.9;
const moodWordChance = 0.7;
const everydayWordCount = 3;

/** What a drained day adds to the screen time and to the close time. */
const drainedScreenMinutes = 150;
const drainedCloseMinutes = 45;
const earliestClose = at('22:00');
const closeSpread = 70;

/** The days at the end of the journal that hold a word no day before does. */
const newWordDays = 5;
const newWord = 'Töpferkurs';

const eveningText = (
  energy: Energy | null,
  hasNewWord: boolean,
  random: () => number,
): string =>
  [
    ...Array.from({ length: everydayWordCount }, () =>
      pick(everydayWords, random),
    ),
    ...(energy === null ? [] : moodWords[energy]).filter(
      () => random() < moodWordChance,
    ),
    ...(hasNewWord ? [newWord] : []),
  ].join(' ');

type Drawn = {
  readonly date: JournalDate;
  readonly writing: boolean;
  readonly version: number;
  readonly daysAgo: number;
};

/**
 * The ratings of a rated day. The energy is drawn before them, since the
 * screen time and the close lean on it.
 */
const ratingsOf = (
  energy: Energy | null,
  random: () => number,
): Partial<SampleDay> =>
  energy === null
    ? {}
    : {
        energy,
        progress: pick(progresses, random),
        repeatDay: pick(repeats, random),
      };

const morningOf = (noted: boolean, random: () => number): Partial<SampleDay> =>
  noted
    ? {
        scriptureWords,
        hasScripture: true,
        scriptureBook: pick(books, random),
        morningMinute: morning,
      }
    : {};

/** One generated day: written or not, and with whatever else the dice give it. */
const generatedDay = (
  { date, writing, version, daysAgo }: Drawn,
  random: () => number,
): SampleDay => {
  const morningNote = writing && random() < scriptureChance;
  const rated = writing && random() < ratedChance;
  const energy = rated ? pick(energies, random) : null;
  const drained = energy === 'drained';
  const active =
    minutesFloor +
    Math.floor(random() * minutesSpread) +
    (drained ? drainedScreenMinutes : 0);
  const report =
    random() < reportChance
      ? measured(date, { metricsVersion: version, activeMinutes: active })
      : null;
  const words = minimumWords + Math.floor(random() * wordSpread);
  const closed = rated && random() < closedChance;
  const close =
    earliestClose +
    Math.floor(random() * closeSpread) +
    (drained ? drainedCloseMinutes : 0);
  return {
    ...blankDay(date),
    ...ratingsOf(energy, random),
    closed,
    closeMinute: closed ? close : null,
    ...morningOf(morningNote, random),
    report,
    ...(writing
      ? {
          journalWords: words,
          writeMinute: evening,
          text: eveningText(energy, daysAgo < newWordDays, random),
        }
      : {}),
  };
};

/**
 * `dayCount` days ending on `today`, walked forwards. Written days are mostly
 * rated and mostly carry a report; the first half of the reports is measured
 * under metrics version 1 and the rest under version 2. The last few days are
 * all written and hold a word no day before them does, so the week and the
 * month the journal ends in have something new to name.
 */
export const sampleJournal = (
  today: JournalDate,
  dayCount: number,
  seed: number,
): ReadonlyArray<SampleDay> => {
  const random = randomFrom(seed);
  const days: Array<SampleDay> = [];
  let writing = true;
  for (let daysAgo = dayCount - 1; daysAgo >= 0; daysAgo -= 1) {
    const drawn: boolean = random() < (writing ? continueChance : returnChance);
    writing = drawn || daysAgo < newWordDays;
    days.push(
      generatedDay(
        {
          date: shiftJournalDate(today, -daysAgo),
          writing,
          version: daysAgo > dayCount / 2 ? 1 : 2,
          daysAgo,
        },
        random,
      ),
    );
  }
  return days;
};
