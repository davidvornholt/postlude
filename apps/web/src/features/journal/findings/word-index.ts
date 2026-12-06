/**
 * Which words each evening holds, read from the entries' stored search text.
 *
 * `search-document.ts` already keeps every evening's visible text as written,
 * without its Markdown. The index is worked out from that on each read
 * instead of being stored a second time: on a journal of three years this
 * takes a few tens of milliseconds, and a derived table would have to be kept
 * right in every save for the same answer. Should the journal outgrow that, the place to store an index is the
 * save transaction that writes the search document.
 *
 * A word counts once a day, however often the day says it. Words are compared
 * in lower case, so "Zäh" at the start of a sentence is "zäh", and shown the
 * way they were written most often, so a noun keeps its capital and an umlaut
 * stays one. Nothing is stemmed: "Deich" and "Deiche" are two words, which is
 * cruder than a dictionary and never wrong about what was written.
 */

import type { JournalDate } from '../journal-day.ts';
import { stopWords } from './stop-words.ts';

export type EveningText = {
  readonly date: JournalDate;
  /** The evening's visible text, as written. */
  readonly text: string;
};

export type WordIndex = {
  /** The words of each written evening, each once, in lower case. */
  readonly days: ReadonlyMap<JournalDate, ReadonlySet<string>>;
  /** The first evening each word was written on. */
  readonly firstSeen: ReadonlyMap<string, JournalDate>;
  /** A word as it was written most often. */
  readonly shown: (word: string) => string;
};

/** Letters, with the hyphens that join a compound such as "E-Mail". */
const wordPattern = /\p{L}+(?:-\p{L}+)*/gu;

const shortestWord = 3;

type Forms = {
  /** Times the word was written all in lower case. */
  plain: number;
  /** Times it was written any other way, and the first such way. */
  styled: number;
  form: string;
};

const noteForm = (
  forms: Map<string, Forms>,
  folded: string,
  written: string,
): void => {
  const known = forms.get(folded) ?? { plain: 0, styled: 0, form: written };
  if (written === folded) {
    known.plain += 1;
  } else {
    if (known.styled === 0) {
      known.form = written;
    }
    known.styled += 1;
  }
  forms.set(folded, known);
};

const wordsOf = (text: string, forms: Map<string, Forms>): Set<string> => {
  const words = new Set<string>();
  for (const written of text.match(wordPattern) ?? []) {
    if (written.length >= shortestWord) {
      const folded = written.toLowerCase();
      if (!stopWords.has(folded)) {
        words.add(folded);
        noteForm(forms, folded, written);
      }
    }
  }
  return words;
};

export const wordIndexOf = (texts: ReadonlyArray<EveningText>): WordIndex => {
  const forms = new Map<string, Forms>();
  const days = new Map<JournalDate, ReadonlySet<string>>();
  const firstSeen = new Map<string, JournalDate>();
  const oldestFirst = [...texts].sort((first, second) =>
    first.date.localeCompare(second.date),
  );
  for (const { date, text } of oldestFirst) {
    const words = wordsOf(text, forms);
    if (words.size > 0) {
      days.set(date, words);
      for (const word of words) {
        if (!firstSeen.has(word)) {
          firstSeen.set(word, date);
        }
      }
    }
  }
  return {
    days,
    firstSeen,
    shown: (word) => {
      const known = forms.get(word);
      return known === undefined || known.plain >= known.styled
        ? word
        : known.form;
    },
  };
};

export const emptyWordIndex: WordIndex = wordIndexOf([]);
