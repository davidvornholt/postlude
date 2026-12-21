/**
 * The audit machinery `theme-contract.test.ts` runs over the tokens in
 * `theme.css`: contrast, the lights of a window, which are told apart by
 * color and climb in lightness, and which tokens have to exist in both color
 * schemes. Postlude has one palette: the `--pl-*` tokens declared at `:root`,
 * in a light and a dark color scheme. The rules sit apart from the test so
 * each reads as a stated contract rather than as an assertion buried in a
 * case, and so a failure names the rule it broke.
 *
 * The reader of a failure gets the whole list at once, so every check returns
 * findings as strings instead of asserting: a caller compares the list to `[]`
 * and one run names every pair that is out.
 */

import { perceivedDistance, visions } from './color-vision.ts';
import { contrastRatio, oklchLightness } from './oklch-contrast.ts';

export type Scheme = 'light' | 'dark';
export type Palette = Record<string, string>;

const darkQuery = 'prefers-color-scheme: dark';
const declarationPattern = /^(?<token>--pl-[a-z\d-]+)\s*:\s*(?<value>.+)$/su;

/**
 * The `--pl-*` declarations a selector carries in one color scheme.
 *
 * `theme.css` nests: the dark `:root` sits inside a top-level media query, so
 * slicing on the first `}` would read that block's close as the end of the
 * query around it. Tracking the open preludes instead is what keeps a nested
 * block from being mistaken for its parent's end.
 *
 * Every caller passes `:root`, because that is where the palette is declared.
 * The selector stays a parameter deliberately rather than by requirement: it
 * costs one argument, and it is what would let a palette scoped somewhere else
 * — a subtree redefining tokens, a scheme under test — be read by this code
 * rather than by a second copy of it.
 */
export const schemeDeclarations = (
  css: string,
  selector: string,
  scheme: Scheme,
): Palette => {
  const source = css.replace(/\/\*.*?\*\//gsu, '');
  const preludes: Array<string> = [];
  const palette: Palette = {};
  let pending = '';

  for (const character of source) {
    if (character === '{') {
      preludes.push(pending.trim());
      pending = '';
    } else if (character === '}') {
      preludes.pop();
      pending = '';
    } else if (character === ';') {
      const groups = declarationPattern.exec(pending.trim())?.groups;
      const scoped = preludes.some((prelude) => prelude.includes(selector));
      const dark = preludes.some((prelude) => prelude.includes(darkQuery));
      if (groups !== undefined && scoped && dark === (scheme === 'dark')) {
        palette[groups.token ?? ''] = (groups.value ?? '').trim();
      }
      pending = '';
    } else {
      pending += character;
    }
  }

  return palette;
};

/**
 * Token names that name a color, sorted. Faces, the grade type is drawn at,
 * and shadows are declared with the same `--pl-` prefix but answer to none of
 * the color rules: a face has no contrast ratio, the grade is a number, and a
 * shadow is a whole `box-shadow` value.
 */
export const colorTokenNames = (palette: Palette): ReadonlyArray<string> =>
  Object.keys(palette)
    .filter(
      (token) =>
        !(
          token.startsWith('--pl-font-') ||
          token.startsWith('--pl-type-') ||
          token.startsWith('--pl-shadow-')
        ),
    )
    .toSorted((left, right) => left.localeCompare(right));

/** Shadow tokens are audited separately because their values are not colors. */
export const shadowTokenNames = (palette: Palette): ReadonlyArray<string> =>
  Object.keys(palette)
    .filter((token) => token.startsWith('--pl-shadow-'))
    .toSorted((left, right) => left.localeCompare(right));

/*
 * Every ground text can sit on, against every color text can be set in. The
 * only pairings left out are the ones the palette makes impossible:
 * `on-primary` exists solely for the filled primary control, and a filled
 * primary control carries no other text color; each `on-rating` color is set
 * only on its own step's fill, as the label of a chosen answer; the `on-pane`
 * colors are set only on a window's glass; and a day's own ink is set only in
 * the room, where the day is written.
 */
const textBackgrounds = [
  '--pl-background',
  '--pl-surface',
  '--pl-surface-sunken',
  '--pl-room',
  '--pl-room-sunken',
  '--pl-critical-subtle',
] as const;

const textForegrounds = [
  '--pl-ink',
  '--pl-ink-muted',
  '--pl-ink-faint',
  '--pl-primary',
  '--pl-primary-strong',
  '--pl-critical',
] as const;

const filledBackgrounds = ['--pl-primary', '--pl-primary-strong'] as const;
const ratingSteps = ['low', 'middle', 'high'] as const;
const paneForegrounds = ['--pl-on-pane', '--pl-on-pane-muted'] as const;
const roomGrounds = ['--pl-room', '--pl-room-sunken'] as const;
const dayInks = [
  '--pl-day-ink-none',
  '--pl-day-ink-low',
  '--pl-day-ink-middle',
  '--pl-day-ink-high',
] as const;

const textPairs: ReadonlyArray<readonly [string, string]> = [
  ...textBackgrounds.flatMap((background) =>
    textForegrounds.map(
      (foreground) => [foreground, background] as readonly [string, string],
    ),
  ),
  ...filledBackgrounds.map(
    (background) =>
      ['--pl-on-primary', background] as readonly [string, string],
  ),
  ...ratingSteps.map(
    (step) =>
      [`--pl-on-rating-${step}`, `--pl-rating-${step}`] as readonly [
        string,
        string,
      ],
  ),
  ...paneForegrounds.map(
    (foreground) => [foreground, '--pl-pane'] as readonly [string, string],
  ),
  ...roomGrounds.flatMap((ground) =>
    dayInks.map((ink) => [ink, ground] as readonly [string, string]),
  ),
];

const normalTextMinimum = 4.5;
const nonTextMinimum = 3;
const reportedDecimals = 3;

const ratio = (palette: Palette, foreground: string, background: string) =>
  contrastRatio(palette[foreground] ?? '', palette[background] ?? '');

/** Every text pair below WCAG AA for normal-size text, named with its ratio. */
export const textPairFindings = (
  label: string,
  palette: Palette,
): ReadonlyArray<string> =>
  textPairs.flatMap(([foreground, background]) => {
    const measured = ratio(palette, foreground, background);
    return measured >= normalTextMinimum
      ? []
      : [
          `${label}: ${foreground} on ${background} = ${measured.toFixed(reportedDecimals)}:1`,
        ];
  });

const markMinimum = nonTextMinimum;

/** The lights a window can show, dimmest first. */
export const lightMarkNames = [
  '--pl-rating-none',
  '--pl-rating-low',
  '--pl-rating-middle',
  '--pl-rating-high',
] as const;

/*
 * The thresholds of the dataviz palette check, in OKLab ×100: 15 is the least
 * two neighbouring categories can differ by and still be told apart at a
 * glance with full color vision, and 8 is the target under a simulated
 * deficiency, where a smaller gap is legal only with a second encoding.
 */
const normalVisionMinimum = 15;
const deficientVisionMinimum = 8;
const distanceDecimals = 1;

/**
 * Marks named by their color rather than by a step of lightness are judged on
 * being told apart: every pair in a set has to stay far enough apart with full
 * color vision and under each simulated dichromacy, and every mark has to
 * clear WCAG's non-text minimum against the ground it is drawn on, as the
 * ramp's steps do.
 */
export const markSetFindings = (
  label: string,
  palette: Palette,
  ground: string,
  marks: ReadonlyArray<string>,
): ReadonlyArray<string> => {
  const contrast = marks.flatMap((mark) => {
    const measured = ratio(palette, mark, ground);
    return measured >= markMinimum
      ? []
      : [
          `${label}: ${mark} on ${ground} = ${measured.toFixed(reportedDecimals)}:1`,
        ];
  });
  const pairs = marks.flatMap((first, index) =>
    marks.slice(index + 1).map((second) => [first, second] as const),
  );
  const separation = pairs.flatMap(([first, second]) =>
    visions.flatMap((vision) => {
      const distance = perceivedDistance(
        palette[first] ?? '',
        palette[second] ?? '',
        vision,
      );
      const minimum =
        vision === 'normal' ? normalVisionMinimum : deficientVisionMinimum;
      return distance >= minimum
        ? []
        : [
            `${label}: ${first} and ${second} are ${distance.toFixed(distanceDecimals)} apart ${vision === 'normal' ? 'with full color vision' : `under ${vision}`}`,
          ];
    }),
  );
  return [...contrast, ...separation];
};

const minimumLightnessStep = 0.1;
const stepDecimals = 3;

/**
 * The lights are drawn on a window's glass, so that is the ground each has to
 * clear, and every pair has to stay apart for every kind of color vision.
 * They also climb: each step is at least a tenth lighter than the one below
 * it, so the scale keeps its order where its hues cannot be told apart.
 */
export const lightFindings = (
  label: string,
  palette: Palette,
): ReadonlyArray<string> => {
  const lightnesses = lightMarkNames.map((token) =>
    oklchLightness(palette[token] ?? ''),
  );
  const order = lightnesses.flatMap((lightness, index) => {
    const previous = lightnesses[index - 1];
    if (previous === undefined) {
      return [];
    }
    const step = lightness - previous;
    return step >= minimumLightnessStep
      ? []
      : [
          `${label}: ${lightMarkNames[index]} is only ${step.toFixed(stepDecimals)} lighter than the step below it`,
        ];
  });
  return [
    ...order,
    ...markSetFindings(label, palette, '--pl-pane', lightMarkNames),
  ];
};

/**
 * The day report timeline's marks, in the families that share a shape: bars
 * for screen time, an agent running, and an appointment, and points for a
 * prompt, which is drawn in ink, a landed pull request, and a sent mail. The
 * areas color screen time, runs and prompts in a timeline that names
 * them, where any two areas can sit side by side, so every pair of them is
 * held apart.
 */
export const timelineMarkFamilies = {
  bars: [
    '--pl-timeline-screen',
    '--pl-timeline-run',
    '--pl-timeline-appointment',
  ],
  points: ['--pl-ink', '--pl-timeline-pr', '--pl-timeline-mail'],
  areas: [
    '--pl-timeline-area-1',
    '--pl-timeline-area-2',
    '--pl-timeline-area-3',
    '--pl-timeline-area-4',
    '--pl-timeline-area-5',
    '--pl-timeline-area-6',
    '--pl-timeline-area-7',
    '--pl-timeline-area-8',
    '--pl-timeline-area-9',
  ],
} as const;

export const timelineFindings = (
  label: string,
  palette: Palette,
  ground: string,
): ReadonlyArray<string> =>
  Object.entries(timelineMarkFamilies).flatMap(([family, marks]) =>
    markSetFindings(`${label} ${family}`, palette, ground, marks),
  );
