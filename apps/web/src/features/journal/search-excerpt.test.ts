import { expect, it } from 'bun:test';

import type { ExcerptEdge, SearchExcerpt } from './search-contract.ts';
import { readableExcerpts } from './search-excerpt.ts';

/**
 * An excerpt from texts, with a found word wherever a text is in brackets, and
 * with how its start and end meet the rest of the source.
 */
const cut =
  (start: ExcerptEdge, end: ExcerptEdge) =>
  (...texts: ReadonlyArray<string>): SearchExcerpt => {
    let at = 0;
    const segments = texts.map((raw) => {
      const match = raw.startsWith('[');
      const text = match ? raw.slice(1, -1) : raw;
      const segment = { text, match, at };
      at += text.length;
      return segment;
    });
    return { segments, start, end };
  };

/** An excerpt that holds its source whole. */
const excerpt = cut('none', 'none');

/** What a reader sees, with every found word back in brackets. */
const read = (
  excerpts: ReadonlyArray<SearchExcerpt>,
  kind: Parameters<typeof readableExcerpts>[1] = 'evening',
): ReadonlyArray<string> =>
  readableExcerpts(excerpts, kind).map((segments) =>
    segments.map(({ match, text }) => (match ? `[${text}]` : text)).join(''),
  );

it('leaves out a word the cut began in the middle of', () => {
  expect(
    read([
      cut('within', 'none')('eiten Lesen fiel mir der ', '[Kaffee]', ' auf.'),
    ]),
  ).toEqual(['… Lesen fiel mir der [Kaffee] auf.']);
});

it('leaves out what is left of the sentence before, down to its comma', () => {
  expect(
    read([
      cut('between', 'none')(', freundlicher zu sein. Mit dem ', '[Kaffee]'),
    ]),
  ).toEqual(['… freundlicher zu sein. Mit dem [Kaffee]']);
});

it('keeps a whole first word with a small letter, such as "kein"', () => {
  expect(read([excerpt('kein ', '[Problem]', ' mit dem Termin.')])).toEqual([
    'kein [Problem] mit dem Termin.',
  ]);
  expect(
    read([cut('between', 'none')('kein ', '[Problem]', ' mit dem Termin.')]),
  ).toEqual(['… kein [Problem] mit dem Termin.']);
});

it('keeps a beginning that is the beginning of a sentence', () => {
  expect(read([excerpt('Mit dem ', '[Kaffee]', ' am Fenster.')])).toEqual([
    'Mit dem [Kaffee] am Fenster.',
  ]);
  expect(
    read([cut('between', 'none')('Mit dem ', '[Kaffee]', ' am Fenster.')]),
  ).toEqual(['Mit dem [Kaffee] am Fenster.']);
});

it('never cuts into a found word, or into what is joined to it', () => {
  const split = cut('within', 'within');
  expect(read([split('[kaffee]', 'tasse')])).toEqual(['[kaffee]tasse']);
  expect(read([split('„', '[Kaffee]', '“, sagte sie.')])).toEqual([
    '„[Kaffee]“, sagte sie.',
  ]);
});

it('leaves out only the split word where a mark joins it to the next', () => {
  expect(
    read([cut('within', 'within')('tern/kein ', '[Problem]', ' ja/unge')]),
  ).toEqual(['… kein [Problem] ja …']);
});

it('keeps the marks that belong to the words it keeps', () => {
  expect(
    read([
      cut('within', 'within')(
        'tern −5 Grad vor dem ',
        '[Termin]',
        ' und nur 5% ges',
      ),
    ]),
  ).toEqual(['… −5 Grad vor dem [Termin] und nur 5% …']);
});

it('leaves out a word the cut ended in the middle of', () => {
  expect(
    read([cut('none', 'within')('Der ', '[Kaffee]', ' und der Reg')]),
  ).toEqual(['Der [Kaffee] und der …']);
});

it('keeps a whole last word where the cut fell after it', () => {
  expect(
    read([cut('none', 'between')('Der ', '[Kaffee]', ' und der Regen ')]),
  ).toEqual(['Der [Kaffee] und der Regen …']);
});

it('keeps the end of an excerpt that ends its sentence', () => {
  expect(
    read([cut('none', 'between')('Der ', '[Kaffee]', ' war kalt.')]),
  ).toEqual(['Der [Kaffee] war kalt.']);
});

it('keeps the last word of a long note that has no full stop', () => {
  const note =
    ' mit Lea am Fenster, und danach war der Abend still, bis alle im Haus schliefen';
  expect(read([excerpt('[Kaffee]', note)])).toEqual([`[Kaffee]${note}`]);
});

it('shows a passage reference whole', () => {
  expect(
    read(
      [cut('within', 'within')('sprüche 12, ', '[Psalm]', ' 23')],
      'passage-reference',
    ),
  ).toEqual(['sprüche 12, [Psalm] 23']);
});

/*
 * Two words in one sentence come back as two excerpts of that sentence, each
 * marking one of them.
 */
it('joins an excerpt that lies inside another, and marks both words', () => {
  expect(
    read([
      excerpt('Vers aufgefallen. Mit dem ', '[Kaffee]', ' am Fenster gelesen.'),
      excerpt('aufgefallen. Mit dem Kaffee am ', '[Fenster]', ' gelesen.'),
    ]),
  ).toEqual(['Vers aufgefallen. Mit dem [Kaffee] am [Fenster] gelesen.']);
});

it('joins excerpts that carry on from each other, whichever comes first', () => {
  const early = cut('none', 'within')(
    'mit dem ',
    '[Kaffee]',
    ' am Fenster gelesen, währ',
  );
  const late = cut('within', 'none')(
    'ffee am ',
    '[Fenster]',
    ' gelesen, während es draußen dunkel',
  );
  // The joined excerpt starts where the early one does and ends where the
  // late one does, so both its first and last words are whole.
  const whole = [
    'mit dem [Kaffee] am [Fenster] gelesen, während es draußen dunkel',
  ];
  expect(read([early, late])).toEqual(whole);
  expect(read([late, early])).toEqual(whole);
});

it('marks a word once when two excerpts found it', () => {
  expect(
    read([
      excerpt('Der ', '[Regen]', ' kam am Abend.'),
      excerpt('Der ', '[Regen]', ' kam am Abend.'),
    ]),
  ).toEqual(['Der [Regen] kam am Abend.']);
});

it('keeps excerpts apart that share only a few letters', () => {
  expect(
    read([
      excerpt('Der ', '[Regen]', ' kam. Am Abend'),
      excerpt('Am Abend war der ', '[Garten]', ' nass.'),
    ]),
  ).toEqual(['Der [Regen] kam. Am Abend', 'Am Abend war der [Garten] nass.']);
});

it('joins three excerpts when the middle one reaches both others', () => {
  expect(
    read([
      excerpt('Am Morgen der ', '[Regen]', ', am Mittag der Wind'),
      excerpt('und am Abend der ', '[Garten]', ', still.'),
      excerpt('am Mittag der ', '[Wind]', ' und am Abend der Garten'),
    ]),
  ).toEqual([
    'Am Morgen der [Regen], am Mittag der [Wind] und am Abend der [Garten], still.',
  ]);
});
