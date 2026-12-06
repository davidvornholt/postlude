/**
 * Which words mark the days: the words that come up far more on fresh days
 * than on drained ones and the other way round, the words that keep
 * returning, and the words the range holds for the first time. What counts
 * as marking a day and as new is in `word-marks.ts`.
 */

import { journalCountLabel } from '../journal-labels.ts';
import { type FindingContext, findingOf, ratedAt } from './context.ts';
import type { Finding, FindingPart, WordList, WordNote } from './finding.ts';
import { countOf, listOf } from './phrases.ts';
import { minimumGroup } from './stats.ts';
import { shortDate, windowRow } from './windows.ts';
import {
  daysByWord,
  type Evening,
  eveningsOf,
  fewestNew,
  type Marked,
  markedWords,
  type New,
  newWords,
} from './word-marks.ts';

const wordsListed = 6;
const wordsSaid = 3;
const wordsPictured = 4;

const shownList = (
  context: FindingContext,
  list: ReadonlyArray<string>,
): string =>
  listOf(list.slice(0, wordsSaid).map((word) => context.words.shown(word)));

const listsOf = (
  context: FindingContext,
  evenings: ReadonlyArray<Evening>,
  marked: ReadonlyArray<Marked>,
  fresh: ReadonlyArray<New> | undefined,
): ReadonlyArray<WordList> => {
  const noted = (word: string, note: string): WordNote => ({
    word: context.words.shown(word),
    note,
  });
  const onFresh = marked.filter((item) => item.gap > 0).slice(0, wordsListed);
  const onDrained = marked.filter((item) => item.gap < 0).slice(0, wordsListed);
  // A word on a single evening does not return, and is never sent.
  const returning = [...daysByWord(evenings)]
    .filter(([, days]) => days >= fewestNew(context))
    .sort((one, other) => other[1] - one[1] || one[0].localeCompare(other[0]))
    .slice(0, wordsListed);
  const lists: ReadonlyArray<WordList> = [
    {
      heading: 'On fresh days',
      caption:
        'Far more frequent on the days rated fresh than on those rated drained, more than their longer or shorter entries explain.',
      words: onFresh.map((item) =>
        noted(
          item.word,
          `on ${countOf(item.fresh)} fresh days, ${countOf(item.drained)} drained`,
        ),
      ),
    },
    {
      heading: 'On drained days',
      caption: 'The other way round.',
      words: onDrained.map((item) =>
        noted(
          item.word,
          `on ${countOf(item.drained)} drained days, ${countOf(item.fresh)} fresh`,
        ),
      ),
    },
    {
      heading: 'For the first time',
      caption: `Words no evening before ${context.here} holds.`,
      words: (fresh ?? [])
        .slice(0, wordsListed)
        .map((item) =>
          noted(
            item.word,
            `from ${shortDate(item.first, context.withYear)}, on ${journalCountLabel(item.days, 'day')}`,
          ),
        ),
    },
    {
      heading: 'Keeps returning',
      caption: 'The words on the most evenings.',
      words: returning.map(([word, days]) =>
        noted(word, `on ${days} of ${evenings.length} evenings`),
      ),
    },
  ];
  return lists.filter((list) => list.words.length > 0);
};

const newSentence = (
  context: FindingContext,
  fresh: ReadonlyArray<New> | undefined,
): string => {
  if (fresh === undefined) {
    return `Too little was written before ${context.here} to call a word new.`;
  }
  return fresh.length === 0
    ? `No word came up for the first time on ${fewestNew(context)} evenings or more.`
    : `${shownList(
        context,
        fresh.map((item) => item.word),
      )} came up for the first time.`;
};

const markSentence = (
  context: FindingContext,
  marked: ReadonlyArray<Marked>,
): string => {
  const onFresh = marked
    .filter((item) => item.gap > 0)
    .map((item) => item.word);
  const onDrained = marked
    .filter((item) => item.gap < 0)
    .map((item) => item.word);
  const sides = [
    onFresh.length === 0
      ? ''
      : `${shownList(context, onFresh)} ${onFresh.length === 1 ? 'marks' : 'mark'} fresh days`,
    onDrained.length === 0
      ? ''
      : `${shownList(context, onDrained)} ${onDrained.length === 1 ? 'marks' : 'mark'} drained ${onFresh.length === 0 ? 'days' : 'ones'}`,
  ].filter((side) => side !== '');
  return sides.length === 0
    ? 'No word comes up clearly more on fresh days than on drained ones, or the other way round.'
    : `${sides.join('; ')}.`;
};

type Pictured = { readonly word: string; readonly value: string };

/**
 * The words the picture draws: the strongest marks of both kinds of day,
 * turn about, and after them the new words while there is room.
 */
const picturedWords = (
  context: FindingContext,
  marked: ReadonlyArray<Marked>,
  fresh: ReadonlyArray<New> | undefined,
): ReadonlyArray<Pictured> => {
  const marks = (side: ReadonlyArray<Marked>): ReadonlyArray<Pictured> =>
    side.map((item) => ({
      word: item.word,
      value: `${item.fresh.hits} fresh, ${item.drained.hits} drained`,
    }));
  const onFresh = marks(marked.filter((item) => item.gap > 0));
  const onDrained = marks(marked.filter((item) => item.gap < 0));
  const turnAbout = Array.from(
    { length: Math.max(onFresh.length, onDrained.length) },
    (_, index) => [onFresh[index], onDrained[index]],
  )
    .flat()
    .filter((item) => item !== undefined)
    .slice(0, wordsPictured);
  const marking = new Set(turnAbout.map((item) => item.word));
  const firsts = (fresh ?? [])
    .filter((item) => !marking.has(item.word))
    .map((item) => ({
      word: item.word,
      value: `from ${shortDate(item.first, context.withYear)}`,
    }));
  // Fresh words first, as the sentence above the picture names them.
  return [
    ...turnAbout.filter((item) => onFresh.includes(item)),
    ...turnAbout.filter((item) => onDrained.includes(item)),
    ...firsts,
  ].slice(0, wordsPictured);
};

/** Fresh evenings stand first, then okay, drained and those not rated. */
const energyOrder = { fresh: 0, okay: 1, drained: 2 } as const;
const unratedPlace = 3;

const placeOf = ({ day }: Evening): number =>
  day.energy === null ? unratedPlace : energyOrder[day.energy];

/** Every evening that holds a word as one window, a row a word. */
const eveningsPart = (
  context: FindingContext,
  evenings: ReadonlyArray<Evening>,
  pictured: ReadonlyArray<Pictured>,
): FindingPart => ({
  heading: 'The evenings that hold them',
  caption:
    'One window for each evening that holds the word, lit in the energy the day was rated at.',
  picture: {
    kind: 'rows',
    written: true,
    rows: pictured.map(({ word, value }) =>
      windowRow(
        {
          label: context.words.shown(word),
          value,
          days: evenings
            .filter((evening) => evening.words.has(word))
            .sort((one, other) => placeOf(one) - placeOf(other))
            .map(({ day }) => day),
          unit: 'evening',
        },
        () => 1,
        'dated',
      ),
    ),
  },
});

/** The picture of the words comes first, and the lists it is drawn from after. */
const partsOf = (
  context: FindingContext,
  evenings: ReadonlyArray<Evening>,
  marked: ReadonlyArray<Marked>,
  fresh: ReadonlyArray<New> | undefined,
): Finding['parts'] => {
  const lists = listsOf(context, evenings, marked, fresh);
  const pictured = picturedWords(context, marked, fresh);
  return [
    ...(pictured.length === 0
      ? []
      : [eveningsPart(context, evenings, pictured)]),
    ...(lists.length === 0
      ? []
      : [
          {
            heading: 'The words',
            caption:
              'A word counts once an evening, however often the evening says it. Very common words are left out.',
            picture: { kind: 'words' as const, lists },
          },
        ]),
  ];
};

const newWordStrength = 0.3;

/** Left out of a range without a written evening. */
export const words = (context: FindingContext): Finding | undefined => {
  const evenings = eveningsOf(context);
  if (evenings.length === 0) {
    return;
  }
  const fresh = context.range.kind === 'all' ? [] : newWords(context, evenings);
  const basis = journalCountLabel(evenings.length, 'written evening');
  if (context.range.kind === 'week' || context.range.kind === 'month') {
    return findingOf({
      id: 'words',
      question: `Which words are new ${context.here}?`,
      answer: newSentence(context, fresh),
      basis,
      thin: fresh === undefined,
      strength: fresh === undefined || fresh.length === 0 ? 0 : newWordStrength,
      parts: partsOf(context, evenings, [], fresh),
    });
  }
  const days = evenings.map(({ day }) => day);
  const enough =
    ratedAt(days, 'fresh').length >= minimumGroup &&
    ratedAt(days, 'drained').length >= minimumGroup;
  const marked = [...markedWords(evenings)].sort(
    (one, other) => Math.abs(other.gap) - Math.abs(one.gap),
  );
  return findingOf({
    id: 'words',
    question: 'Which words mark fresh and drained days?',
    answer: enough ? markSentence(context, marked) : 'Too few days to say.',
    detail: [
      enough
        ? ''
        : `${context.the} has ${ratedAt(days, 'fresh').length} written evenings rated fresh and ${ratedAt(days, 'drained').length} rated drained.`,
      fresh === undefined || fresh.length === 0
        ? ''
        : `New ${context.here}: ${shownList(
            context,
            fresh.map((item) => item.word),
          )}.`,
    ]
      .filter((sentence) => sentence !== '')
      .join(' '),
    basis,
    thin: !enough,
    strength: Math.max(0, ...marked.map((item) => item.strength)),
    parts: partsOf(context, evenings, marked, fresh),
  });
};
