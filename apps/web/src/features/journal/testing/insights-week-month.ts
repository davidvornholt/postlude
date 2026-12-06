/**
 * A week and a month of an invented journal, written out by hand, for the
 * tests that need to know every day of a range.
 */

import { calendarWeekdayIndex } from '../calendar.ts';
import { dayMinuteAt } from '../insights-clock.ts';
import { rangeDates } from '../insights-range.ts';
import type { InsightsView } from '../insights-view.ts';
import type { JournalDate } from '../journal-day.ts';
import {
  at,
  blankDay,
  books,
  energies,
  evening,
  everydayWords,
  measured,
  minutesFloor,
  minutesSpread,
  moodWords,
  morning,
  progresses,
  repeats,
  type SampleDay,
  sampleInsightsView,
} from './insights-view.ts';

const weekToday = '2026-10-30';

/** The week of October 26, 2026, as stored, looked at on its Friday. */
export const sampleWeekJournal: ReadonlyArray<SampleDay> = [
  {
    ...blankDay('2026-10-26'),
    journalWords: 640,
    scriptureWords: 90,
    hasScripture: true,
    scriptureBook: 'Psalms',
    energy: 'fresh',
    progress: 'a_lot',
    repeatDay: 'yes',
    closed: true,
    closeMinute: at('22:10'),
    writeMinute: evening,
    morningMinute: morning,
    report: measured('2026-10-26', {
      metricsVersion: 1,
      activeMinutes: 380,
    }),
    text: 'Garten Sonne Regal Garten',
  },
  {
    ...blankDay('2026-10-27'),
    journalWords: 410,
    energy: 'okay',
    progress: 'solid',
    repeatDay: 'partly',
    closed: true,
    closeMinute: at('22:40'),
    writeMinute: evening,
    report: measured('2026-10-27'),
    text: 'Regal Werkstatt Bahn',
  },
  {
    ...blankDay('2026-10-28'),
    journalWords: 220,
    hasScripture: true,
    scriptureBook: 'John',
    energy: 'drained',
    progress: 'little',
    repeatDay: 'no',
    closed: true,
    closeMinute: at('00:35'),
    writeMinute: evening,
    morningMinute: morning,
    text: 'Regal Bildschirm Bahn',
  },
  {
    ...blankDay('2026-10-29'),
    energy: 'okay',
    report: measured('2026-10-29', {
      activeMinutes: 505,
      sentMails: [
        { mailbox: 'Work', count: 2 },
        { mailbox: 'Home', count: null },
      ],
    }),
  },
  {
    ...blankDay('2026-10-30'),
    report: measured('2026-10-30', { activeMinutes: null }),
  },
];

export const sampleInsightsWeek: InsightsView = sampleInsightsView(
  sampleWeekJournal,
  { kind: 'week', start: '2026-10-26' },
  weekToday,
);

const minutesStep = 37;
const wordsStep = 53;
const wordsSpread = 700;
const wordsFloor = 120;
const reportEvery = 6;
const scriptureEvery = 3;
const saturdayIndex = 5;
const closeHour = 22;
const closeStep = 7;
const minutesPerHour = 60;

const turn = <T>(values: ReadonlyArray<T>, index: number): T | null =>
  values[index % values.length] ?? null;

/** What a written weekday of the month holds beyond a blank day. */
const monthEvening = (index: number): Partial<SampleDay> => {
  const energy = turn(energies, index);
  return {
    journalWords: wordsFloor + ((index * wordsStep) % wordsSpread),
    energy,
    progress: turn(progresses, index),
    repeatDay: turn(repeats, index),
    closed: true,
    closeMinute: dayMinuteAt(closeHour, (index * closeStep) % minutesPerHour),
    writeMinute: evening,
    text: [
      everydayWords[index % everydayWords.length],
      ...(energy === null ? [] : moodWords[energy]),
    ].join(' '),
  };
};

const monthDay = (date: JournalDate, index: number): SampleDay => {
  const weekend = calendarWeekdayIndex(date) >= saturdayIndex;
  const book = index % scriptureEvery === 0 ? turn(books, index) : null;
  return {
    ...blankDay(date),
    hasScripture: book !== null,
    scriptureBook: book,
    morningMinute: book === null ? null : morning,
    report:
      index % reportEvery === reportEvery - 1
        ? null
        : measured(date, {
            activeMinutes:
              minutesFloor + ((index * minutesStep) % minutesSpread),
          }),
    ...(weekend ? {} : monthEvening(index)),
  };
};

/**
 * October 2026 looked at on its 30th, in one metrics version, with every sixth
 * day missing its report and the weekends left unwritten and unrated.
 */
export const sampleMonthJournal: ReadonlyArray<SampleDay> = rangeDates({
  kind: 'month',
  month: '2026-10',
})
  .filter((date) => date <= weekToday)
  .map(monthDay);

export const sampleInsightsMonth: InsightsView = sampleInsightsView(
  sampleMonthJournal,
  { kind: 'month', month: '2026-10' },
  weekToday,
);
