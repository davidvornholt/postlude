/**
 * A day's excerpts as they are read.
 *
 * The database returns one excerpt for every word that was asked for, and
 * cuts each out of its text by a count of characters. Two things follow that
 * a reader should not have to see. Words that stand near each other come back
 * as two excerpts of the same lines, so excerpts that share text are joined
 * here into one that marks every found word. And an excerpt can begin or end
 * in the middle of a word, so the half word is left out, and an ellipsis says
 * where text was. A found word is never touched, and a passage reference is
 * shown whole, because it is a line of its own.
 */

import type {
  ExcerptEdge,
  ExcerptSegment,
  SearchExcerpt,
  SearchHitSourceKind,
} from './search-contract.ts';

type Excerpt = ReadonlyArray<ExcerptSegment>;

/** An excerpt as one text, with the places of its found words. */
type MarkedText = {
  readonly text: string;
  readonly marks: ReadonlyArray<readonly [start: number, end: number]>;
  readonly start: ExcerptEdge;
  readonly end: ExcerptEdge;
};

/**
 * Two excerpts are taken for the same lines when one ends with at least this
 * much of the other's beginning. Less than that could be a phrase the writer
 * used twice.
 */
const sharedLength = 12;

const markedTextOf = ({ segments, start, end }: SearchExcerpt): MarkedText => {
  const marks: Array<readonly [number, number]> = [];
  let at = 0;
  for (const { match, text } of segments) {
    if (match) {
      marks.push([at, at + text.length]);
    }
    at += text.length;
  }
  return { text: segments.map(({ text }) => text).join(''), marks, start, end };
};

const segmentsOf = ({ text, marks }: MarkedText): Excerpt => {
  const segments: Array<ExcerptSegment> = [];
  let at = 0;
  const add = (end: number, match: boolean) => {
    if (end > at) {
      segments.push({ text: text.slice(at, end), match, at });
      at = end;
    }
  };
  for (const [start, end] of [...marks].sort((a, b) => a[0] - b[0])) {
    add(start, false);
    add(end, true);
  }
  add(text.length, false);
  return segments;
};

/** How much of the beginning of `next` the end of `first` already holds. */
const sharedBy = (first: string, next: string): number => {
  for (
    let length = Math.min(first.length, next.length);
    length >= sharedLength;
    length -= 1
  ) {
    if (first.endsWith(next.slice(0, length))) {
      return length;
    }
  }
  return 0;
};

/** `next` laid over `first`, when it lies inside it or carries on from it. */
const laidOver = (
  first: MarkedText,
  next: MarkedText,
): MarkedText | undefined => {
  const inside = first.text.indexOf(next.text);
  const shared = inside === -1 ? sharedBy(first.text, next.text) : 0;
  if (inside === -1 && shared === 0) {
    return;
  }
  const offset = inside === -1 ? first.text.length - shared : inside;
  return {
    text: inside === -1 ? first.text + next.text.slice(shared) : first.text,
    start: first.start,
    end: inside === -1 ? next.end : first.end,
    marks: [
      ...first.marks,
      ...next.marks.map(
        ([start, end]) => [start + offset, end + offset] as const,
      ),
    ],
  };
};

const joined = (texts: ReadonlyArray<MarkedText>): Array<MarkedText> => {
  const kept: Array<MarkedText> = [];
  for (const text of texts) {
    const place = kept.findIndex(
      (candidate) =>
        laidOver(candidate, text) !== undefined ||
        laidOver(text, candidate) !== undefined,
    );
    const other = kept[place];
    if (other === undefined) {
      kept.push(text);
    } else {
      kept[place] = laidOver(other, text) ?? laidOver(text, other) ?? other;
    }
  }
  // A text that was joined may now reach one it did not reach before.
  return kept.length === texts.length ? kept : joined(kept);
};

/** What is left of the sentence before: marks that follow a word, and spaces. */
const sentenceLeftover = /^[\p{Pe}\p{Pf},.;:!?\s]+/u;
const smallLetterStart = /^\p{Ll}/u;
/** An end that a sentence or a clause can have. */
const sentenceEnd = /[.!?…:;\p{Pe}\p{Pf}"'»]\s*$/u;
/**
 * The half word a cut left at the start, and what separates it from the next
 * word: the marks that end it up to a space, or a mark that joins it to the
 * next word. So "kein" in "gestern/kein" stays, and so does the sign in
 * "gestern −5".
 */
const halfFirstWord =
  /^[\p{L}\p{M}\p{N}]+(?:[^\p{L}\p{M}\p{N}\s]*\s+|[^\p{L}\p{M}\p{N}\s]+(?=[\p{L}\p{M}\p{N}]))/u;
/**
 * The half word a cut left at the end, with what separates it from the word
 * before, read the same way from the other side, so "5%" in "5% ges" stays.
 */
const halfLastWord =
  /(?:\s+[^\p{L}\p{M}\p{N}\s]*|(?<=[\p{L}\p{M}\p{N}])[^\p{L}\p{M}\p{N}\s]+)[\p{L}\p{M}\p{N}]+$/u;

const withoutHalfStart = (
  segment: ExcerptSegment,
  edge: ExcerptEdge,
): ExcerptSegment => {
  if (segment.match || edge === 'none') {
    return segment;
  }
  if (edge === 'between') {
    const leftover = sentenceLeftover.exec(segment.text);
    if (leftover !== null) {
      return {
        ...segment,
        text: `… ${segment.text.slice(leftover[0].length)}`,
      };
    }
    // A whole word stays. One with a small letter carries on a sentence
    // whose beginning was left out.
    return smallLetterStart.test(segment.text)
      ? { ...segment, text: `… ${segment.text}` }
      : segment;
  }
  const half = halfFirstWord.exec(segment.text);
  // Without a word after it the fragment belongs to the found word, such as
  // the start of a word the found one ends, and stays.
  if (half === null) {
    return segment;
  }
  return { ...segment, text: `… ${segment.text.slice(half[0].length)}` };
};

const withoutHalfEnd = (
  segment: ExcerptSegment,
  edge: ExcerptEdge,
): ExcerptSegment => {
  if (segment.match || edge === 'none' || sentenceEnd.test(segment.text)) {
    return segment;
  }
  if (edge === 'between') {
    return { ...segment, text: `${segment.text.trimEnd()} …` };
  }
  const half = halfLastWord.exec(segment.text);
  // Without a word before it the fragment belongs to the found word and stays.
  return half === null
    ? segment
    : { ...segment, text: `${segment.text.slice(0, half.index)} …` };
};

const withoutHalfWords = (excerpt: MarkedText): Excerpt => {
  const segments = segmentsOf(excerpt);
  const last = segments.length - 1;
  return segments.map((segment, index) => {
    const started =
      index === 0 ? withoutHalfStart(segment, excerpt.start) : segment;
    return index === last ? withoutHalfEnd(started, excerpt.end) : started;
  });
};

/** The excerpts of one source of a day, joined and trimmed for reading. */
export const readableExcerpts = (
  excerpts: ReadonlyArray<SearchExcerpt>,
  kind: SearchHitSourceKind,
): ReadonlyArray<Excerpt> => {
  const whole = joined(excerpts.map(markedTextOf));
  return kind === 'passage-reference'
    ? whole.map(segmentsOf)
    : whole.map(withoutHalfWords);
};
