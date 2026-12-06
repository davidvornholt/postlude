import { expect, it } from 'bun:test';

import {
  colorTokenNames,
  lightFindings,
  lightMarkNames,
  schemeDeclarations,
  shadowTokenNames,
  textPairFindings,
  timelineFindings,
  timelineMarkFamilies,
} from './theme-audit.ts';

const squareElementDefault =
  /\*,\s*::before,\s*::after\s*\{\s*border-radius:\s*0;/u;

const themeUrl = new URL('./theme.css', import.meta.url);
const theme = await Bun.file(themeUrl).text();

const light = schemeDeclarations(theme, ':root', 'light');
const dark = schemeDeclarations(theme, ':root', 'dark');

it('every semantic color is defined in both light and dark mode', () => {
  // Sorted whole-list equality, not one-way containment: a token dropped from
  // either block has to fail, because a token missing from dark silently
  // inherits the light value (and the reverse leaves dark unreachable).
  expect(colorTokenNames(light).length).toBeGreaterThan(0);
  expect(colorTokenNames(dark)).toEqual(colorTokenNames(light));
});

it('declares the type faces once, outside the color schemes', () => {
  // A face token that appeared in the dark block would be a claim that the
  // color scheme changes which typeface is right, which it never does.
  const faces = (palette: Record<string, string>) =>
    Object.keys(palette).filter((token) => token.startsWith('--pl-font-'));
  expect(faces(light)).toEqual([
    '--pl-font-sans',
    '--pl-font-serif',
    '--pl-font-mono',
  ]);
  expect(faces(dark)).toEqual([]);
});

it('draws light type on the dark wall at a thinner grade than dark type on the pale one', () => {
  // The grade is a number on the face's own axis, so it follows the scheme
  // the way a color does, and a scheme without one would inherit the other's.
  expect(Number(light['--pl-type-grade'])).toBe(0);
  expect(Number(dark['--pl-type-grade'])).toBeLessThan(0);
});

it('every mapped Tailwind value resolves to a defined token', () => {
  const defined = new Set(Object.keys(light));
  const references = Array.from(
    theme.matchAll(/var\((?<token>--pl-[a-z\d-]+)\)/gu),
    (match) => match.groups?.token ?? '',
  );
  expect(references.length).toBeGreaterThan(0);
  for (const token of references) {
    expect(defined).toContain(token);
  }
});

it('color tokens use oklch, and nothing casts a shadow', () => {
  const schemes = [light, dark];
  const notOklch = schemes.flatMap((palette) =>
    colorTokenNames(palette).filter(
      (token) => !palette[token]?.startsWith('oklch('),
    ),
  );
  expect(notOklch).toEqual([]);

  // Nothing in Postlude floats: structure comes from hairline rules and type
  // rather than from raised material, so both shadow tokens stay off in both
  // schemes. They still exist so a utility that names one resolves.
  const shadows = schemes.flatMap((palette) =>
    shadowTokenNames(palette).map((token) => palette[token]),
  );
  expect(shadows.length).toBeGreaterThan(0);
  expect(new Set(shadows)).toEqual(new Set(['none']));
});

/*
 * The accessibility scan in apps/web can only measure the token pairs the
 * pages it can reach actually render, so a pair no component has used yet is
 * invisible to it. These audits are what keep the rest of the palette safe:
 * they recompute every pair straight from the token values.
 */
it('every token pair that can carry normal-size text meets WCAG AA', () => {
  // Whole-list equality, so one run names every failing pair at once.
  expect([
    ...textPairFindings('light', light),
    ...textPairFindings('dark', dark),
  ]).toEqual([]);
});

it('keeps the lights of a window apart and in order for every common kind of color vision', () => {
  expect([
    ...lightFindings('light', light),
    ...lightFindings('dark', dark),
  ]).toEqual([]);
});

it('rejects lights that climb too little to keep their order', () => {
  const crowded = {
    ...dark,
    '--pl-rating-low': 'oklch(0.62 0.105 62)',
    '--pl-rating-middle': 'oklch(0.69 0.115 72)',
  };
  expect(lightFindings('crowded', crowded)).toContain(
    'crowded: --pl-rating-middle is only 0.070 lighter than the step below it',
  );
});

it('rejects lights that blend into the glass', () => {
  for (const [scheme, palette] of [
    ['light', light],
    ['dark', dark],
  ] as const) {
    for (const token of lightMarkNames) {
      const mutated = { ...palette, [token]: palette['--pl-pane'] };
      expect(lightFindings(`mutated ${scheme}`, mutated)).toContain(
        `mutated ${scheme}: ${token} on --pl-pane = 1.000:1`,
      );
    }
  }
});

it('rejects two lights of one color', () => {
  const twins = { ...dark, '--pl-rating-none': dark['--pl-rating-low'] ?? '' };
  expect(lightFindings('twins', twins)).toContain(
    'twins: --pl-rating-none and --pl-rating-low are 0.0 apart with full color vision',
  );
});

it('keeps the timeline marks of one shape apart for every common kind of color vision', () => {
  expect([
    ...timelineFindings('light', light, '--pl-room'),
    ...timelineFindings('light', light, '--pl-room-sunken'),
    ...timelineFindings('dark', dark, '--pl-room'),
    ...timelineFindings('dark', dark, '--pl-room-sunken'),
  ]).toEqual([]);
});

it('rejects a pull request mark in the ink of the prompts beside it', () => {
  const inked = { ...light, '--pl-timeline-pr': light['--pl-ink'] ?? '' };
  expect(timelineFindings('inked', inked, '--pl-room')).toContain(
    'inked points: --pl-ink and --pl-timeline-pr are 0.0 apart with full color vision',
  );
});

it('rejects two area colors that only sit apart in the list, since any two areas can meet in a row', () => {
  const twins = {
    ...light,
    '--pl-timeline-area-8': light['--pl-timeline-area-1'] ?? '',
  };
  expect(timelineFindings('twins', twins, '--pl-room')).toContain(
    'twins areas: --pl-timeline-area-1 and --pl-timeline-area-8 are 0.0 apart with full color vision',
  );
});

it('rejects timeline marks that blend into the page', () => {
  for (const token of timelineMarkFamilies.bars) {
    const mutated = { ...dark, [token]: dark['--pl-room'] };
    expect(timelineFindings('mutated', mutated, '--pl-room')).toContain(
      `mutated bars: ${token} on --pl-room = 1.000:1`,
    );
  }
});

it('disables intermediate corner radii and makes every element square by default', () => {
  const declarations = Array.from(
    theme.matchAll(
      /(?<property>--radius(?:-[\w*-]+)?|border(?:-[a-z]+)*-radius)\s*:\s*(?<value>[^;}]+)/gu,
    ),
    (match) => [match.groups?.property, match.groups?.value?.trim()],
  );
  expect(declarations).toEqual([
    ['--radius-*', 'initial'],
    ['--radius', '0'],
    ['border-radius', '0'],
  ]);
  expect(theme).toMatch(squareElementDefault);
});
