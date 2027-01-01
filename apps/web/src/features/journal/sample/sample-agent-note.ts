/**
 * A made-up day in brief for a rated day, and a made-up note on a week. Real
 * ones are written in the journal's language, so these are German: the note
 * speaks to David directly and says "du", and the brief records the day for him
 * to read years later. They go through `weekNoteTextOf` and `dayBriefTextOf` like a model's answer
 * does, so they are stored exactly as real ones would be.
 */

import { dayBriefTextOf, weekNoteTextOf } from '../agent-note-text.ts';
import { journalDateWeekday } from '../journal-day.ts';
import type { DayRating, Progress } from '../schemas/day-rating.ts';
import { pick, type Random } from './sample-random.ts';
import { fillTemplate } from './sample-text.ts';

export const agentNoteModel = 'Postlude preview sample';

type Rated = Pick<DayRating, 'energy' | 'progress' | 'repeatDay'>;

const openings: ReadonlyArray<string> = [
  'Der {Mittwoch am See|Samstag im Garten|Donnerstag mit deinen Nachbarn} war der beste Tag dieser Woche, und das lag nicht am Wetter. Du hast abends geschrieben, wie lang dir der Nachmittag vorkam.',
];

const patterns: ReadonlyArray<string> = [
  'Am Montag, Donnerstag und Samstag {hast du vor dem Frühstück gelesen|warst du vor der Arbeit spazieren}. An allen drei Tagen warst du abends zufrieden, in den Wochen davor war das seltener. Die frühe Stunde scheint dir zu liegen.',
];

const endings: ReadonlyArray<string> = [
  '{Das Regal steht noch immer halb fertig im Flur|Der Brief an die Versicherung liegt noch auf dem Tisch}. Wenn es dich stört, nimm dir dafür einen festen Nachmittag, sonst darf es auch noch warten.',
];

/** Three short paragraphs on the week, as the note would be stored. */
export const sampleWeekNote = (random: Random): string => {
  const note = weekNoteTextOf(
    [openings, patterns, endings]
      .map((part) => fillTemplate(random, pick(random, part)))
      .join('\n\n'),
  );
  if (note === undefined) {
    throw new TypeError('A sample note must be one Postlude can store.');
  }
  return note;
};

const weekdays = [
  'Sonntag',
  'Montag',
  'Dienstag',
  'Mittwoch',
  'Donnerstag',
  'Freitag',
  'Samstag',
] as const;

const briefEnergy = {
  drained: 'Die Kraft war früh aufgebraucht.',
  okay: 'Die Kraft reichte für einen gleichmäßigen Tag.',
  fresh: 'Energie war reichlich da.',
} as const;

const briefProgress = (progress: Progress): string => {
  switch (progress) {
    case 'little':
      return 'Vorangekommen ist an diesem Tag wenig.';
    case 'solid':
      return 'Die Arbeit kam ordentlich voran.';
    case 'a_lot':
      return 'Es ist viel fertig geworden.';
    default:
      return progress satisfies never;
  }
};

const briefRepeat = {
  yes: 'Ein Tag, der gern wiederkommen darf.',
  partly: 'Manches davon wäre eine Wiederholung wert, anderes nicht.',
  no: 'Ein Tag, der sich nicht wiederholen muss.',
} as const;

/** `a`, `a und b`, or `a, b und c`. */
const listOf = (items: ReadonlyArray<string>) =>
  items.length < 2
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} und ${items.at(-1)}`;

/** How many of the evening's topics the brief names. */
const briefTopics = 3;

/**
 * A short record of the day from what the evening was about and how it was
 * rated. It draws nothing at random, so it leaves the rest of the sample as it
 * was.
 */
export const sampleDayBrief = (
  date: string,
  rating: Rated,
  topics: ReadonlyArray<string>,
): string => {
  const weekday = weekdays[journalDateWeekday(date)];
  const named = topics.slice(0, briefTopics);
  const lines = [
    named.length === 0
      ? `Ein ${weekday}, über den abends nichts geschrieben wurde.`
      : `Ein ${weekday}, an dem es vor allem um ${listOf(named)} ging.`,
    rating.energy === null ? undefined : briefEnergy[rating.energy],
    rating.progress === null ? undefined : briefProgress(rating.progress),
    rating.repeatDay === null ? undefined : briefRepeat[rating.repeatDay],
  ].filter((line) => line !== undefined);
  const brief = dayBriefTextOf(lines.join(' '));
  if (brief === undefined) {
    throw new TypeError('A sample brief must be one Postlude can store.');
  }
  return brief;
};
