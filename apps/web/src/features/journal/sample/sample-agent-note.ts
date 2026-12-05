/**
 * A made-up agent note and day in brief for a rated day. Real ones are written
 * in the journal's language, so these are German: the note speaks to David
 * directly and says "du", and the brief records the day for a later reader.
 * They go through `agentNoteTextOf` and `dayBriefTextOf` like a model's answer
 * does, so they are stored exactly as real ones would be.
 */

import { agentNoteTextOf, dayBriefTextOf } from '../agent-note-text.ts';
import { journalDateWeekday } from '../journal-day.ts';
import type { DayRating, Progress } from '../schemas/day-rating.ts';
import { pick, type Random } from './sample-random.ts';
import { fillTemplate } from './sample-text.ts';

export const agentNoteModel = 'Postlude preview sample';

type Rated = Pick<DayRating, 'energy' | 'progress' | 'repeatDay'>;

const energyLines = {
  drained: [
    'Du warst heute ziemlich erschöpft, und nach dieser Woche ist das kein Wunder.',
    'Heute war wenig Kraft da. Das darf auch einmal so sein.',
  ],
  okay: [
    'Deine Energie lag heute im Mittelfeld, ohne große Ausschläge.',
    'Du bist ruhig und gleichmäßig durch den Tag gekommen.',
  ],
  fresh: [
    'Du bist heute mit viel Schwung durch den Tag gegangen.',
    'Heute hattest du spürbar Energie, schon am Vormittag.',
  ],
} as const;

/** A list rather than an object, because `a_lot` is no property name. */
const progressLines: ReadonlyArray<{
  readonly progress: Progress;
  readonly lines: ReadonlyArray<string>;
}> = [
  {
    progress: 'little',
    lines: [
      'Vorangekommen bist du nur wenig, aber nicht jeder Tag muss etwas abliefern.',
      'Es ist nicht viel fertig geworden. Vielleicht lag das eher an den Umständen als an dir.',
    ],
  },
  {
    progress: 'solid',
    lines: [
      'Du bist ordentlich vorangekommen, Schritt für Schritt.',
      'Was du dir vorgenommen hattest, hast du zum großen Teil geschafft.',
    ],
  },
  {
    progress: 'a_lot',
    lines: [
      'Du hast heute richtig viel geschafft.',
      'Es war ein Tag, an dem vieles auf einmal fertig geworden ist.',
    ],
  },
];

const repeatLines = {
  yes: [
    'Diesen Tag würdest du so wiederholen. Merk dir, was ihn getragen hat.',
  ],
  partly: ['Einiges davon würdest du wieder so machen, anderes lieber nicht.'],
  no: [
    'So einen Tag willst du nicht noch einmal, und das ist eine ehrliche Antwort.',
  ],
} as const;

const suggestions: ReadonlyArray<string> = [
  'Vielleicht hilft morgen {ein kurzer Spaziergang nach dem Mittagessen|ein früherer Feierabend|eine feste Stunde ohne Nachrichten}.',
  'Für morgen könnte {eine kurze Liste am Morgen|ein ruhiger Start ohne Termine|ein Anruf bei jemandem, der dir guttut} reichen.',
  'Gönn dir heute Abend {etwas Ruhe|ein Kapitel in deinem Buch|einen Tee auf dem Balkon}, bevor der nächste Tag beginnt.',
];

/** Three or four sentences on the day, as the note would be stored. */
export const sampleAgentNote = (random: Random, rating: Rated): string => {
  const lines = [
    rating.energy === null
      ? undefined
      : pick(random, energyLines[rating.energy]),
    rating.progress === null
      ? undefined
      : pick(
          random,
          progressLines.find(({ progress }) => progress === rating.progress)
            ?.lines ?? [],
        ),
    rating.repeatDay === null
      ? undefined
      : pick(random, repeatLines[rating.repeatDay]),
    fillTemplate(random, pick(random, suggestions)),
  ].filter((line) => line !== undefined);
  const note = agentNoteTextOf(lines.join(' '));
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

/** A switch rather than an object, because `a_lot` is no property name. */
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
