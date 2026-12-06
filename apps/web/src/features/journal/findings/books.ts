/** What was read in the morning: the books the passages came from. */

import type { InsightsDay } from '../insights-view.ts';
import { journalCountLabel } from '../journal-labels.ts';
import { scriptureBooks } from '../scripture-books.ts';
import { type FindingContext, findingOf } from './context.ts';
import type { Finding, FindingPart } from './finding.ts';
import { heightBy, shortDate, windowRow } from './windows.ts';

const canonicalIndex = new Map(
  scriptureBooks.map((book, index) => [book.english, index]),
);

type Book = {
  readonly name: string;
  readonly mornings: ReadonlyArray<InsightsDay>;
};

/** The books read from, the most read first and then in the bible's order. */
const booksOf = (mornings: ReadonlyArray<InsightsDay>): ReadonlyArray<Book> => {
  const byBook = new Map<string, Array<InsightsDay>>();
  for (const day of mornings) {
    if (day.scriptureBook !== null) {
      byBook.set(day.scriptureBook, [
        ...(byBook.get(day.scriptureBook) ?? []),
        day,
      ]);
    }
  }
  const order = (name: string): number =>
    canonicalIndex.get(name) ?? scriptureBooks.length;
  return [...byBook]
    .map(([name, days]) => ({ name, mornings: days }))
    .sort(
      (first, second) =>
        second.mornings.length - first.mornings.length ||
        order(first.name) - order(second.name),
    );
};

const mostBooks = 8;

/**
 * The book read most, named only where one is ahead: where the first two
 * were read equally often, naming either would say more than the days do.
 */
const mostOften = (read: ReadonlyArray<Book>): string => {
  const [most, next] = read;
  if (most === undefined) {
    return '';
  }
  if (next === undefined) {
    return `: ${most.name}`;
  }
  return most.mornings.length === next.mornings.length
    ? ''
    : `, most often ${most.name} (${most.mornings.length})`;
};

const booksPart = (
  context: FindingContext,
  shelf: ReadonlyArray<Book>,
): FindingPart => {
  const shown = shelf.slice(0, mostBooks);
  const height = heightBy(
    shown.flatMap((book) => book.mornings),
    (day) => day.scriptureWords,
  );
  return {
    heading: 'By book',
    caption: `One window a morning, by the book its passage came from${shelf.length > shown.length ? `, for the ${shown.length} books read most` : ''}. The light stands as high as the morning's notes are long, in the colour of the energy the day was rated at.`,
    picture: {
      kind: 'rows',
      rows: shown.map((book) =>
        windowRow(
          {
            label: book.name,
            value: `last on ${shortDate(book.mornings.at(-1)?.date ?? '', context.withYear)}`,
            days: book.mornings,
            unit: 'morning',
          },
          height,
        ),
      ),
    },
  };
};

/** Left out of a range without a morning scripture. */
export const books = (context: FindingContext): Finding | undefined => {
  const mornings = context.days.filter((day) => day.hasScripture);
  if (mornings.length === 0) {
    return;
  }
  const read = booksOf(mornings);
  const topics = mornings.filter((day) => day.scriptureBook === null).length;
  const [most] = read;
  const count = journalCountLabel(mornings.length, 'morning');
  return findingOf({
    id: 'books',
    question: 'What was read in the morning?',
    answer:
      most === undefined
        ? `${count}, each with a topic instead of a passage.`
        : `${count} in ${read.length} of the ${scriptureBooks.length} books${mostOften(read)}.`,
    detail:
      most === undefined || topics === 0
        ? ''
        : `${journalCountLabel(topics, 'morning')} noted a topic instead of a passage.`,
    basis: count,
    parts: read.length === 0 ? [] : [booksPart(context, read)],
  });
};
