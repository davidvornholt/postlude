import { describe, expect, it } from 'bun:test';

import {
  contrastOf,
  median,
  minimumGroup,
  quantile,
  shareContrastOf,
  shareExtremesOf,
  strongestFirst,
  valueExtremesOf,
} from './stats.ts';

const minutes = { centre: 'median', floor: 10 } as const;

/** `count` values that step evenly from `from` to `to`. */
const spreadOver = (from: number, to: number, count: number) =>
  Array.from(
    { length: count },
    (_, index) => from + ((to - from) * index) / (count - 1),
  );

describe('quantile', () => {
  it('reads the value a share of the way through the sorted values', () => {
    expect(quantile([30, 10, 20], 0)).toBe(10);
    expect(quantile([30, 10, 20], 1)).toBe(30);
    expect(median([30, 10, 20])).toBe(20);
    expect(median([10, 20])).toBe(15);
    expect(median([])).toBe(0);
  });
});

describe('contrastOf', () => {
  it('says nothing while either group has too few days', () => {
    const enough = spreadOver(0, 60, minimumGroup);
    const short = spreadOver(200, 260, minimumGroup - 1);
    expect(contrastOf(short, enough, minutes)).toBeUndefined();
    expect(contrastOf(enough, short, minutes)).toBeUndefined();
    expect(contrastOf(enough, enough, minutes)).toBeDefined();
  });

  it('lets a recent group count with fewer days when asked to', () => {
    const recent = spreadOver(200, 260, 3);
    const usual = spreadOver(0, 60, 20);
    expect(
      contrastOf(recent, usual, { ...minutes, firstNeeds: 3 }),
    ).toBeDefined();
  });

  it('calls a clear gap a difference and gives it strength', () => {
    const late = spreadOver(100, 160, 20);
    const early = spreadOver(0, 60, 20);
    const contrast = contrastOf(late, early, minutes);
    expect(contrast?.same).toBe(false);
    expect(contrast?.difference).toBe(100);
    expect(contrast?.strength).toBeGreaterThan(0);
  });

  it('calls two groups the same when the gap is small against their spread', () => {
    const one = spreadOver(0, 300, 30);
    const other = spreadOver(20, 320, 30);
    const contrast = contrastOf(one, other, minutes);
    expect(contrast?.same).toBe(true);
    expect(contrast?.strength).toBe(0);
  });

  it('calls two groups the same under the floor of the measure, however tight they are', () => {
    const one = spreadOver(100, 101, 30);
    const other = spreadOver(105, 106, 30);
    expect(contrastOf(one, other, minutes)?.same).toBe(true);
    expect(contrastOf(one, other, { ...minutes, floor: 2 })?.same).toBe(false);
  });

  it('asks for more days before it believes a moderate gap', () => {
    const gapOver = (count: number) =>
      contrastOf(
        spreadOver(40, 140, count),
        spreadOver(0, 100, count),
        minutes,
      );
    expect(gapOver(minimumGroup)?.same).toBe(true);
    expect(gapOver(80)?.same).toBe(false);
  });

  it('does not trust a median that jumps between two piles of values', () => {
    // Both groups hold the same two values in nearly the same numbers, and
    // only the medians land on different piles.
    const mostlyLow = [...new Array(11).fill(0), ...new Array(9).fill(60)];
    const mostlyHigh = [...new Array(9).fill(0), ...new Array(11).fill(60)];
    const contrast = contrastOf(mostlyHigh, mostlyLow, minutes);
    expect(contrast?.difference).toBe(60);
    expect(contrast?.same).toBe(true);
  });

  it('tells a wide gap on too few days from two groups that lie close', () => {
    const wide = contrastOf(
      spreadOver(40, 140, minimumGroup),
      spreadOver(0, 100, minimumGroup),
      minutes,
    );
    expect(wide).toMatchObject({ same: true, unclear: true, strength: 0 });
    const close = contrastOf(
      spreadOver(5, 305, 30),
      spreadOver(0, 300, 30),
      minutes,
    );
    expect(close).toMatchObject({ same: true, unclear: false });
    const real = contrastOf(
      spreadOver(100, 160, 20),
      spreadOver(0, 60, 20),
      minutes,
    );
    expect(real).toMatchObject({ same: false, unclear: false });
  });

  it('takes two groups that each hold one value throughout as far apart', () => {
    const all = (value: number) => new Array<number>(12).fill(value);
    const apart = contrastOf(all(1), all(0), { centre: 'mean', floor: 0.1 });
    expect(apart?.same).toBe(false);
    expect(apart?.strength).toBeGreaterThan(0);
    expect(
      contrastOf(all(1), all(1), { centre: 'mean', floor: 0.1 }),
    ).toMatchObject({ same: true, unclear: false, strength: 0 });
  });

  it('weighs a gap on few days less than the same gap on many', () => {
    const strengthOver = (count: number) =>
      contrastOf(spreadOver(200, 260, count), spreadOver(0, 60, count), minutes)
        ?.strength ?? 0;
    expect(strengthOver(10)).toBeLessThan(strengthOver(40));
    expect(strengthOver(40)).toBe(strengthOver(400));
  });
});

describe('shareContrastOf', () => {
  it('says nothing while either group has too few days', () => {
    expect(
      shareContrastOf({ hits: 7, total: 7 }, { hits: 0, total: 30 }),
    ).toBeUndefined();
  });

  it('calls a wide gap between shares a difference', () => {
    const contrast = shareContrastOf(
      { hits: 20, total: 30 },
      { hits: 5, total: 30 },
    );
    expect(contrast?.same).toBe(false);
    expect(contrast?.strength).toBeGreaterThan(0);
  });

  it('says it cannot tell where shares lie far apart on few days', () => {
    expect(
      shareContrastOf({ hits: 6, total: 9 }, { hits: 2, total: 9 }),
    ).toMatchObject({ same: true, unclear: true });
    expect(
      shareContrastOf({ hits: 16, total: 30 }, { hits: 15, total: 30 }),
    ).toMatchObject({ same: true, unclear: false });
  });

  it('calls shares the same when chance could have made the gap', () => {
    expect(
      shareContrastOf({ hits: 5, total: 10 }, { hits: 3, total: 10 })?.same,
    ).toBe(true);
    expect(
      shareContrastOf({ hits: 16, total: 30 }, { hits: 15, total: 30 })?.same,
    ).toBe(true);
    expect(
      shareContrastOf({ hits: 0, total: 30 }, { hits: 0, total: 30 })?.same,
    ).toBe(true);
  });
});

describe('extremes among several groups', () => {
  const group = (name: string, hits: number, total: number) => ({
    name,
    share: { hits, total },
  });

  it('names the groups with the largest and the smallest share', () => {
    const extremes = shareExtremesOf([
      group('Mon', 10, 40),
      group('Wed', 2, 40),
      group('Sat', 30, 40),
      group('Sun', 1, 3),
    ]);
    expect(extremes?.most.name).toBe('Sat');
    expect(extremes?.least.name).toBe('Wed');
    expect(extremes?.same).toBe(false);
  });

  it('asks more of the widest of several gaps than of a gap looked for', () => {
    const most = { hits: 13, total: 20 };
    const least = { hits: 5, total: 20 };
    expect(shareContrastOf(most, least)?.same).toBe(false);
    expect(shareExtremesOf([{ share: most }, { share: least }])?.same).toBe(
      true,
    );
  });

  it('asks still more of the widest gap among more than a handful of groups', () => {
    const most = { share: { hits: 30, total: 40 } };
    const least = { share: { hits: 14, total: 40 } };
    const between = { share: { hits: 22, total: 40 } };
    expect(shareExtremesOf([most, least])?.same).toBe(false);
    expect(
      shareExtremesOf([most, least, ...new Array(5).fill(between)])?.same,
    ).toBe(false);
    expect(
      shareExtremesOf([most, least, ...new Array(10).fill(between)])?.same,
    ).toBe(true);
  });

  it('weighs a picked gap less than the same gap looked for', () => {
    const most = { hits: 30, total: 40 };
    const least = { hits: 2, total: 40 };
    const picked = shareExtremesOf([{ share: most }, { share: least }]);
    const lookedFor = shareContrastOf(most, least);
    expect(picked?.strength).toBeGreaterThan(0);
    expect(picked?.strength).toBeLessThan(lookedFor?.strength ?? 0);
  });

  it('needs two groups with enough days', () => {
    expect(shareExtremesOf([group('Mon', 10, 40)])).toBeUndefined();
    expect(
      valueExtremesOf(
        [{ values: spreadOver(0, 60, 20) }, { values: [1, 2, 3] }],
        10,
      ),
    ).toBeUndefined();
  });

  it('ranks groups of values by their median', () => {
    const extremes = valueExtremesOf(
      [
        { name: 'short', values: spreadOver(100, 160, 30) },
        { name: 'long', values: spreadOver(500, 560, 30) },
        { name: 'middle', values: spreadOver(300, 360, 30) },
      ],
      10,
    );
    expect(extremes?.most.name).toBe('long');
    expect(extremes?.least.name).toBe('short');
    expect(extremes?.same).toBe(false);
  });
});

describe('strongestFirst', () => {
  it('answers with the strongest sentence and keeps the others as detail', () => {
    expect(
      strongestFirst([
        { sentence: 'Weak.', strength: 0.2 },
        { sentence: '', strength: 0.9 },
        { sentence: 'Strong.', strength: 0.7 },
        { sentence: 'Same.', strength: 0 },
      ]),
    ).toEqual({ answer: 'Strong.', detail: 'Weak. Same.', strength: 0.7 });
  });

  it('is empty without a sentence', () => {
    expect(strongestFirst([])).toEqual({ answer: '', detail: '', strength: 0 });
  });
});
