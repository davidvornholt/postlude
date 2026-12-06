import { expect, it } from 'bun:test';

import type { ExcerptSegment } from './search-contract.ts';
import { readableExcerpts } from './search-excerpt.ts';

const longTail = 'und danach war der Abend still, bis alle im Haus schliefen';

/** Segments from texts, with a found word wherever a text is in brackets. */
const excerpt = (...texts: ReadonlyArray<string>): Array<ExcerptSegment> => {
  let at = 0;
  return texts.map((raw) => {
    const match = raw.startsWith('[');
    const text = match ? raw.slice(1, -1) : raw;
    const segment = { text, match, at };
    at += text.length;
    return segment;
  });
};

/** What a reader sees, with every found word back in brackets. */
const read = (
  excerpts: ReadonlyArray<ReadonlyArray<ExcerptSegment>>,
  kind: Parameters<typeof readableExcerpts>[1] = 'evening',
): ReadonlyArray<string> =>
  readableExcerpts(excerpts, kind).map((segments) =>
    segments.map(({ match, text }) => (match ? `[${text}]` : text)).join(''),
  );

it('leaves out a word the cut began in the middle of', () => {
  expect(
    read([excerpt('eiten Lesen fiel mir der ', '[Kaffee]', ' auf.')]),
  ).toEqual(['… Lesen fiel mir der [Kaffee] auf.']);
});

it('leaves out what is left of the sentence before, down to its comma', () => {
  expect(
    read([excerpt(', freundlicher zu sein. Mit dem ', '[Kaffee]')]),
  ).toEqual(['… freundlicher zu sein. Mit dem [Kaffee]']);
});

it('keeps a beginning that is the beginning of a sentence', () => {
  expect(read([excerpt('Mit dem ', '[Kaffee]', ' am Fenster.')])).toEqual([
    'Mit dem [Kaffee] am Fenster.',
  ]);
});

it('never cuts into a found word, or into what is joined to it', () => {
  expect(read([excerpt('[kaffee]', 'tasse am Fenster.')])).toEqual([
    '[kaffee]tasse am Fenster.',
  ]);
  expect(read([excerpt('„', '[Kaffee]', '“, sagte sie.')])).toEqual([
    '„[Kaffee]“, sagte sie.',
  ]);
});

it('leaves out a word a long excerpt was cut in the middle of', () => {
  expect(
    read([excerpt('Der ', '[Kaffee]', ` ${longTail} und der Reg`)]),
  ).toEqual([`Der [Kaffee] ${longTail} und der …`]);
});

it('keeps the end of a long excerpt that ends its sentence', () => {
  expect(read([excerpt('Der ', '[Kaffee]', ` ${longTail}.`)])).toEqual([
    `Der [Kaffee] ${longTail}.`,
  ]);
});

it('keeps the last word of a short note that has no full stop', () => {
  expect(read([excerpt('[Kaffee]', ' mit Lea')])).toEqual(['[Kaffee] mit Lea']);
});

it('shows a passage reference whole', () => {
  expect(
    read([excerpt('sprüche 12, ', '[Psalm]', ' 23')], 'passage-reference'),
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
  const early = excerpt('Mit dem ', '[Kaffee]', ' am Fenster gelesen, während');
  const late = excerpt(
    'Kaffee am ',
    '[Fenster]',
    ' gelesen, während es draußen dunkel war.',
  );
  const whole = [
    'Mit dem [Kaffee] am [Fenster] gelesen, während es draußen dunkel war.',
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
