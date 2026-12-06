import { expect, it } from 'bun:test';

import { wordIndexOf } from './word-index.ts';

/* Every text here is made up for the test. */

it('holds each word of an evening once, in lower case', () => {
  const index = wordIndexOf([
    { date: '2026-03-02', text: 'Garten, Garten und nochmal Garten.' },
  ]);
  expect([...(index.days.get('2026-03-02') ?? [])]).toEqual([
    'garten',
    'nochmal',
  ]);
});

it('leaves out very common words and words shorter than three letters', () => {
  const index = wordIndexOf([
    { date: '2026-03-02', text: 'Ich war am Abend im Garten, es zog' },
    { date: '2026-03-03', text: 'The day was long and so on' },
  ]);
  expect([...(index.days.get('2026-03-02') ?? [])]).toEqual(['garten', 'zog']);
  expect([...(index.days.get('2026-03-03') ?? [])]).toEqual(['long']);
});

it('keeps a hyphenated compound whole and its umlauts as written', () => {
  const index = wordIndexOf([
    { date: '2026-03-02', text: 'Eine E-Mail über die Glühbirne (3 Stück)' },
  ]);
  expect([...(index.days.get('2026-03-02') ?? [])]).toEqual([
    'e-mail',
    'glühbirne',
    'stück',
  ]);
});

it('shows a word the way it was written most often', () => {
  const index = wordIndexOf([
    { date: '2026-03-02', text: 'Zäh ging es los. Der Garten blieb zäh.' },
    { date: '2026-03-03', text: 'zäh, wieder zäh, und der Garten' },
  ]);
  expect(index.shown('zäh')).toBe('zäh');
  expect(index.shown('garten')).toBe('Garten');
  expect(index.shown('unbekannt')).toBe('unbekannt');
});

it('remembers the first evening each word was written on, whatever order the texts come in', () => {
  const index = wordIndexOf([
    { date: '2026-03-04', text: 'Garten Werkstatt' },
    { date: '2026-03-02', text: 'Garten' },
  ]);
  expect(index.firstSeen.get('garten')).toBe('2026-03-02');
  expect(index.firstSeen.get('werkstatt')).toBe('2026-03-04');
});

it('holds no day for an evening without a word that counts', () => {
  const index = wordIndexOf([{ date: '2026-03-02', text: 'Und so, na ja.' }]);
  expect(index.days.size).toBe(0);
});
