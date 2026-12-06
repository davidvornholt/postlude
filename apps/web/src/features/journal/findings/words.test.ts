import { describe, expect, it } from 'bun:test';

import { dayMinuteAt } from '../insights-clock.ts';
import type { InsightsRange } from '../insights-range.ts';
import type { InsightsView } from '../insights-view.ts';
import { type JournalDate, shiftJournalDate } from '../journal-day.ts';
import type { Energy } from '../schemas/day-rating.ts';
import {
  blankDay,
  type SampleDay,
  sampleInsightsView,
} from '../testing/insights-view.ts';
import type { Finding } from './finding.ts';

/* Every word here is made up for the test. */

const today = '2026-06-30';
const year: InsightsRange = { kind: 'year', year: 2026 };
const lastWeek: InsightsRange = { kind: 'week', start: '2026-06-22' };

const evening = (
  date: JournalDate,
  energy: Energy | null,
  text: string,
): SampleDay => ({
  ...blankDay(date),
  journalWords: 100,
  energy,
  writeMinute: dayMinuteAt(21),
  text,
});

/** One evening a day from `start`, with the energy and text `write` gives it. */
const eveningsFrom = (
  start: JournalDate,
  count: number,
  write: (index: number) => readonly [Energy | null, string],
): ReadonlyArray<SampleDay> =>
  Array.from({ length: count }, (_, index) =>
    evening(shiftJournalDate(start, index), ...write(index)),
  );

const letters = 'abcdefghijklmnopqrstuvwxyz';

/** A word no other index gives, made of letters only. */
const uniqueWord = (index: number): string =>
  `x${[...String(index)].map((digit) => letters[Number(digit)]).join('')}yz`;

const wordsOf = (
  journal: ReadonlyArray<SampleDay>,
  range: InsightsRange,
): { readonly view: InsightsView; readonly finding: Finding } => {
  const view = sampleInsightsView(journal, range, today);
  const finding = view.findings.find((item) => item.id === 'words');
  if (finding === undefined) {
    throw new Error('The range has no words finding.');
  }
  return { view, finding };
};

describe('the words that mark fresh and drained days', () => {
  // Sixty evenings, fresh and drained turn about.
  const journal = eveningsFrom('2026-03-01', 60, (index) => {
    const fresh = index % 2 === 0;
    return [
      fresh ? 'fresh' : 'drained',
      [
        'Suppe',
        fresh ? 'Wald' : 'Stau',
        index < 6 && fresh ? 'Selten' : '',
        index === 10 ? 'Geheimnis' : '',
      ].join(' '),
    ];
  });
  const { view, finding } = wordsOf(journal, year);

  it('names the words that stand on one kind of day and not the other', () => {
    expect(finding.question).toBe('Which words mark fresh and drained days?');
    expect(finding.answer).toBe(
      'Wald marks fresh days; Stau marks drained ones.',
    );
    expect(finding.thin).toBe(false);
    expect(finding.strength).toBeGreaterThan(0);
    expect(view.standouts).toContain('words');
  });

  it('leaves out a word every evening holds and a word on a few evenings only', () => {
    expect(finding.answer).not.toContain('Suppe');
    expect(finding.answer).not.toContain('Selten');
  });

  it('shows one window for each evening that holds a marked word', () => {
    const [evenings] = finding.parts;
    expect(evenings?.heading).toBe('The evenings that hold them');
    expect(evenings?.picture).toMatchObject({ kind: 'rows', written: true });
    const rows = evenings?.picture.kind === 'rows' ? evenings.picture.rows : [];
    expect(rows.map((row) => row.label)).toEqual(['Wald', 'Stau']);
    expect(rows[0]?.lights).toBe('h'.repeat(30));
    expect(rows[1]?.lights).toBe('l'.repeat(30));
  });

  it('sends no word that a single evening holds', () => {
    expect(JSON.stringify(view).toLowerCase().includes('geheimnis')).toBe(
      false,
    );
  });

  it('says there are too few days while one kind of day is rare', () => {
    const lopsided = eveningsFrom('2026-03-01', 40, (index) => [
      index < 5 ? 'drained' : 'fresh',
      index < 5 ? 'Stau' : 'Wald',
    ]);
    expect(wordsOf(lopsided, year).finding).toMatchObject({
      answer: 'Too few days to say.',
      detail:
        'The year has 35 written evenings rated fresh and 5 rated drained.',
      thin: true,
      strength: 0,
    });
  });

  it('does not let longer evenings alone mark a word', () => {
    // Drained evenings hold five times the words of fresh ones, so they hold
    // most words more often. "Kaffee" stands on every drained evening and on
    // half the fresh ones, which for evenings of that length is not often.
    const uneven = eveningsFrom('2026-03-01', 60, (index) => {
      const fresh = index % 2 === 0;
      const filler = Array.from({ length: fresh ? 3 : 19 }, (_, place) =>
        uniqueWord(index * 100 + place),
      );
      const coffee = !fresh || index % 4 === 0;
      return [
        fresh ? 'fresh' : 'drained',
        [...filler, coffee ? 'Kaffee' : ''].join(' '),
      ];
    });
    const { finding: found } = wordsOf(uneven, year);
    expect(found.answer).not.toContain('Kaffee');
    expect(found.strength).toBe(0);
  });
});

describe('the words that are new', () => {
  const eveningsBefore = (count: number) =>
    eveningsFrom(shiftJournalDate('2026-06-22', -count), count, () => [
      'okay',
      'Suppe Regal',
    ]);
  const week = (texts: ReadonlyArray<string>) =>
    texts.map((text, index) =>
      evening(shiftJournalDate('2026-06-22', index), 'okay', text),
    );

  it('names a word no earlier evening holds, on two evenings of a week', () => {
    const journal = [
      ...eveningsBefore(25),
      ...week(['Suppe Bootshaus', 'Bootshaus Regal', 'Einmalig']),
    ];
    const { view, finding } = wordsOf(journal, lastWeek);
    expect(finding).toMatchObject({
      question: 'Which words are new this week?',
      answer: 'Bootshaus came up for the first time.',
      thin: false,
    });
    expect(view.standouts).toContain('words');
    expect(JSON.stringify(view).toLowerCase().includes('einmalig')).toBe(false);
  });

  it('does not call a word new that an earlier evening holds', () => {
    const journal = [
      ...eveningsBefore(25),
      ...week(['Suppe Regal', 'Regal Suppe', 'Einmalig']),
    ];
    expect(wordsOf(journal, lastWeek).finding).toMatchObject({
      answer: 'No word came up for the first time on 2 evenings or more.',
      strength: 0,
      thin: false,
    });
  });

  it('calls no word new while little was written before the range', () => {
    const journal = [
      ...eveningsBefore(19),
      ...week(['Bootshaus', 'Bootshaus']),
    ];
    expect(wordsOf(journal, lastWeek).finding).toMatchObject({
      answer: 'Too little was written before this week to call a word new.',
      thin: true,
      strength: 0,
    });
  });

  it('asks a month for three evenings', () => {
    const journal = [
      ...eveningsBefore(25),
      ...week(['Bootshaus', 'Bootshaus']),
    ];
    const month: InsightsRange = { kind: 'month', month: '2026-06' };
    // The month begins on June 1, and 25 evenings before June 22 leave few
    // before the month, so the earlier evenings are moved back for it.
    const earlier = eveningsFrom('2026-04-01', 25, () => ['okay', 'Suppe']);
    expect(
      wordsOf([...earlier, ...journal.slice(-2)], month).finding.answer,
    ).toBe('No word came up for the first time on 3 evenings or more.');
    expect(
      wordsOf(
        [...earlier, ...week(['Bootshaus', 'Bootshaus', 'Bootshaus'])],
        month,
      ).finding.answer,
    ).toBe('Bootshaus came up for the first time.');
  });
});
