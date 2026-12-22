import { describe, expect, it } from 'bun:test';

import { monthShownFor, readTypedDate, withHyphens } from './typed-date.ts';

/** Types a text one character at a time, as the field sees it. */
const typing = (text: string): string =>
  [...text].reduce((typed, next) => withHyphens(`${typed}${next}`), '');

describe('reading a typed date', () => {
  it('reads a day, a month and a year, year first', () => {
    expect(readTypedDate('2025-03-17')).toEqual({
      kind: 'day',
      date: '2025-03-17',
    });
    expect(readTypedDate(' 2025-3-7 ')).toEqual({
      kind: 'day',
      date: '2025-03-07',
    });
    expect(readTypedDate('20250317')).toEqual({
      kind: 'day',
      date: '2025-03-17',
    });
    expect(readTypedDate('2025/3/7')).toEqual({
      kind: 'day',
      date: '2025-03-07',
    });
    expect(readTypedDate('2025-03')).toEqual({
      kind: 'month',
      month: '2025-03',
    });
    expect(readTypedDate('2025')).toEqual({ kind: 'year', year: 2025 });
  });

  it('reads the German order by its dots', () => {
    expect(readTypedDate('17.3.2025')).toEqual({
      kind: 'day',
      date: '2025-03-17',
    });
    expect(readTypedDate('04.03.2025')).toEqual({
      kind: 'day',
      date: '2025-03-04',
    });
  });

  it('waits for the rest of a date that is still being typed', () => {
    for (const text of ['', '2', '202', '17.', '17.3', '17.3.20']) {
      expect(readTypedDate(text)).toEqual({ kind: 'unfinished' });
    }
    expect(readTypedDate('2025-')).toEqual({ kind: 'year', year: 2025 });
    expect(readTypedDate('2025-0')).toEqual({ kind: 'year', year: 2025 });
    expect(readTypedDate('2025-03-0')).toEqual({
      kind: 'month',
      month: '2025-03',
    });
  });

  it('reads a leap day only in a leap year', () => {
    expect(readTypedDate('2024-02-29')).toEqual({
      kind: 'day',
      date: '2024-02-29',
    });
    expect(readTypedDate('2025-02-29')).toEqual({
      kind: 'problem',
      message: 'February 2025 has only the days 01 to 28.',
      month: '2025-02',
    });
  });

  it('says what is wrong with a date the calendar cannot go to', () => {
    const messageOf = (text: string) => {
      const typed = readTypedDate(text);
      return typed.kind === 'problem' ? typed.message : undefined;
    };
    expect(messageOf('2025-13')).toBe('A year has only the months 01 to 12.');
    expect(messageOf('2025-00')).toBe('A year has only the months 01 to 12.');
    expect(messageOf('2025-03-00')).toBe(
      'March 2025 has only the days 01 to 31.',
    );
    // A part that is missing before one that is there is not still to come.
    expect(messageOf('17.0.2025')).toBe('A year has only the months 01 to 12.');
    expect(messageOf('2025--17')).toBe('A year has only the months 01 to 12.');
    expect(messageOf('0.3.2025')).toBe(
      'March 2025 has only the days 01 to 31.',
    );
    for (const text of [
      '3-17-2025',
      '2025-03-171',
      'March',
      '0000',
      '0000-01-01',
    ]) {
      expect(messageOf(text)).toBe('Write the date like 2025-03-17.');
    }
  });

  it('reads a day long past or still ahead, because both can be written', () => {
    expect(readTypedDate('1990-05-04')).toEqual({
      kind: 'day',
      date: '1990-05-04',
    });
    expect(readTypedDate('2031-01-02')).toEqual({
      kind: 'day',
      date: '2031-01-02',
    });
  });
});

describe('putting in the hyphens', () => {
  it('completes digits typed or pasted alone', () => {
    expect(typing('20250317')).toBe('2025-03-17');
    expect(typing('2025-3-7')).toBe('2025-03-7');
    expect(typing('2025/03/17')).toBe('2025-03-17');
    expect(withHyphens(' 20250317 ')).toBe('2025-03-17');
  });

  it('leaves a German date alone', () => {
    expect(typing('17.3.2025')).toBe('17.3.2025');
  });
});

describe('the month shown beside the text', () => {
  it('follows the text and otherwise stays at the calendar’s month', () => {
    const shown = (text: string) =>
      monthShownFor(readTypedDate(text), '2026-05');
    expect(shown('')).toBe('2026-05');
    expect(shown('2025')).toBe('2025-05');
    expect(shown('2025-03')).toBe('2025-03');
    expect(shown('2025-03-17')).toBe('2025-03');
    expect(shown('2025-02-30')).toBe('2025-02');
  });
});
