/**
 * The report's timeline widens past the text column to the window, less the
 * panel's padding, on the screens and scale factors David reads it at, keeps
 * the text column still while it does, and moves in one steady motion. The
 * report's panel widens with it to the window's edges, so the timeline never
 * runs off the panel.
 */

import type * as playwright from '@playwright/test';
import { expect, test as it, test } from '@playwright/test';

import {
  drawingOf,
  figureOf,
  openReport,
  panelOf,
  type Span,
  scrollsSideways,
  slotOf,
  spanOf,
  widen,
} from './report-drawing.ts';
import { type Sample, startRecording, stopRecording } from './report-motion.ts';
import { signIn } from './sign-in.ts';

/** The panel's padding at `sm` and wider, sm:px-7, which the wide figure keeps from the window's edges. */
const panelPaddingPx = 28;
/** The widths David reads the report at, and the device scale factors of his screens. */
const screenWidths = [1280, 1400, 1728, 2560] as const;
const deviceScaleFactors = [1, 1.5, 5 / 3] as const;

/** Where the text column's parts are, which widening must leave in place. */
const columnPartsOf = (page: playwright.Page): Promise<ReadonlyArray<Span>> =>
  Promise.all(
    [
      page.getByRole('heading', { name: 'Timeline', exact: true }),
      page.getByRole('button', widen),
      page.getByRole('group', { name: 'The day in numbers' }),
      slotOf(page),
      page.getByRole('heading', { name: 'The day in parts', exact: true }),
      page.getByRole('heading', { name: 'How the day went', exact: true }),
    ].map(spanOf),
  );

/** Chromium lays boxes out in 64ths of a CSS pixel, and paints them snapped to device pixels. */
const layoutUnitsPerPx = 64;

/**
 * Whether a length in CSS pixels falls on a whole device pixel, as near as
 * layout can put it: at a scale factor of 5/3 a device pixel is 0.6 CSS
 * pixels, which no 64th of one meets, so an edge set on one lands up to a
 * 64th off it.
 */
const onDevicePixel = (px: number, ratio: number): boolean =>
  Math.abs(px * ratio - Math.round(px * ratio)) <=
  ratio / layoutUnitsPerPx + Number.EPSILON;

const expectInColumn = async (page: playwright.Page): Promise<void> => {
  const slot = await spanOf(slotOf(page));
  const figure = await spanOf(figureOf(page));
  expect(figure.left).toBeCloseTo(slot.left, 1);
  expect(figure.right).toBeCloseTo(slot.right, 1);
};

/** The panel reaches the window's edges and the figure its padding inside them, all on whole device pixels. */
const expectWide = async (
  page: playwright.Page,
  ratio: number,
): Promise<void> => {
  const window = await page.evaluate(
    () => document.documentElement.clientWidth,
  );
  const panel = await spanOf(panelOf(page));
  const figure = await spanOf(figureOf(page));
  expect(Math.abs(panel.left)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(window - panel.right)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(figure.left - panelPaddingPx)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(window - panelPaddingPx - figure.right)).toBeLessThanOrEqual(
    0.5,
  );
  for (const edge of [panel.left, panel.right, figure.left, figure.right]) {
    expect(onDevicePixel(edge, ratio)).toBe(true);
  }
  expect(await scrollsSideways(page)).toBe(false);
};

for (const [index, deviceScaleFactor] of deviceScaleFactors.entries()) {
  test.describe(`at a device scale factor of ${deviceScaleFactor.toFixed(2)}`, () => {
    it.use({ deviceScaleFactor });

    it('the timeline widens to the window less the panel padding, from the control beside its heading, while the text column keeps still', async ({
      page,
    }) => {
      await signIn(page);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 1280, height: 900 });
      await openReport(page, `2020-08-${17 + index}`);
      const control = page.getByRole('button', widen);

      for (const width of screenWidths) {
        await page.setViewportSize({ width, height: 900 });
        await expect(control).toHaveAttribute('aria-pressed', 'false');
        await expectInColumn(page);
        const column = await columnPartsOf(page);

        // An ordinary toggle button, pressed from the keyboard, that keeps the focus.
        await control.focus();
        await page.keyboard.press('Enter');
        await expect(control).toHaveAttribute('aria-pressed', 'true');
        await expect(control).toBeFocused();
        await expectWide(page, deviceScaleFactor);
        expect(await columnPartsOf(page)).toEqual(column);

        await page.keyboard.press('Space');
        await expect(control).toHaveAttribute('aria-pressed', 'false');
        await expectInColumn(page);
        expect(await columnPartsOf(page)).toEqual(column);
      }
    });
  });
}

test('the timeline stays wide until the page is left, and opens in the column again', async ({
  page,
}) => {
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1400, height: 900 });
  await openReport(page, '2020-08-20');
  const control = page.getByRole('button', widen);
  await control.click();
  await expect(control).toHaveAttribute('aria-pressed', 'true');
  const ratio = await page.evaluate(() => globalThis.devicePixelRatio);

  // A screen without room for it keeps the timeline in the column, and hides the control.
  await page.setViewportSize({ width: 1000, height: 900 });
  await expect(control).toBeHidden();
  await expectInColumn(page);
  await page.setViewportSize({ width: 1400, height: 900 });
  await expect(control).toHaveAttribute('aria-pressed', 'true');
  // Wide again by the first frame the browser paints at the new width.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(resolve);
      }),
  );
  await expectWide(page, ratio);

  await openReport(page, '2020-08-20');
  await expect(control).toHaveAttribute('aria-pressed', 'false');
  await expectInColumn(page);
});

/** Marks the panel's background, the text column's parts around the timeline, and its figure, for recording. */
const watch = async (page: playwright.Page): Promise<void> => {
  for (const locator of [
    panelOf(page),
    page.getByRole('heading', { name: 'Timeline', exact: true }),
    page.getByRole('group', { name: 'The day in numbers' }),
    figureOf(page),
    page.getByRole('heading', { name: 'How the day went', exact: true }),
  ]) {
    await locator.evaluate((element) => {
      (element as HTMLElement).dataset.watched = '';
    });
  }
};

/** What `watch` marked, in each animation frame while the control is pressed and until it all holds still. */
const motionOfPress = async (
  page: playwright.Page,
): Promise<ReadonlyArray<Sample>> => {
  await page.evaluate(startRecording, '[data-watched]');
  await page.getByRole('button', widen).click();
  return page.evaluate(stopRecording);
};

/** In document order the panel's background comes first, and the figure after the heading and the numbers above it. */
const figureIn = ({ spans }: Sample): Span => {
  const [, , , figure] = spans;
  if (figure === undefined) {
    throw new Error('The figure was not recorded.');
  }
  return figure;
};

const expectStillText = (samples: ReadonlyArray<Sample>): void => {
  expect(samples.length).toBeGreaterThan(4);
  const text = samples.map(({ spans }) =>
    JSON.stringify([spans[1], spans[2], spans[4]]),
  );
  expect(new Set(text).size).toBe(1);
};

/** In every frame the panel's background reaches its padding past the figure at each side. */
const expectPanelAroundFigure = (samples: ReadonlyArray<Sample>): void => {
  for (const sample of samples) {
    const [panel] = sample.spans;
    const figure = figureIn(sample);
    expect(
      Math.abs((panel?.left ?? 0) - (figure.left - panelPaddingPx)),
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs((panel?.right ?? 0) - (figure.right + panelPaddingPx)),
    ).toBeLessThanOrEqual(1);
  }
};

const widthsOf = (samples: ReadonlyArray<Sample>): ReadonlyArray<number> => [
  ...new Set(
    samples.map((sample) => {
      const { left, right } = figureIn(sample);
      return Math.round(right - left);
    }),
  ),
];

/**
 * Each edge only ever moves the one way, through many widths. The right edge
 * is the figure's moving left edge plus its moving width, which layout rounds
 * to its 64ths each on its own, so in a frame where both barely move it can
 * step back by one 64th, as it does in the last frame before the figure
 * settles.
 */
const expectSteadyMotion = (
  samples: ReadonlyArray<Sample>,
  direction: 'out' | 'in',
): void => {
  const sign = direction === 'out' ? 1 : -1;
  const figures = samples.map(figureIn);
  const steps = figures.slice(1).map((span, index) => {
    const before = figures[index] ?? span;
    return Math.min(
      sign * (before.left - span.left),
      sign * (span.right - before.right),
    );
  });
  expect(Math.min(...steps)).toBeGreaterThanOrEqual(-1 / layoutUnitsPerPx);
  expect(widthsOf(samples).length).toBeGreaterThan(4);
};

test('the timeline widens and narrows in one steady motion while the text keeps still, or at once with reduced motion', async ({
  page,
}) => {
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1400, height: 900 });
  await openReport(page, '2020-08-21');
  await watch(page);
  const ratio = await page.evaluate(() => globalThis.devicePixelRatio);
  const column = await spanOf(slotOf(page));

  const widening = await motionOfPress(page);
  expectSteadyMotion(widening, 'out');
  expectStillText(widening);
  expectPanelAroundFigure(widening);
  await expectWide(page, ratio);
  const wide = await spanOf(figureOf(page));

  const narrowing = await motionOfPress(page);
  expectSteadyMotion(narrowing, 'in');
  expectStillText(narrowing);
  expectPanelAroundFigure(narrowing);
  await expectInColumn(page);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const atOnce = await motionOfPress(page);
  expect(
    widthsOf(atOnce).filter((width) =>
      [column, wide].every(
        ({ left, right }) => Math.abs(width - (right - left)) > 1,
      ),
    ),
  ).toEqual([]);
  await expectWide(page, ratio);
});

test('hiding a widened report narrows its panel and its timeline together as it folds away', async ({
  page,
}) => {
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1400, height: 900 });
  await openReport(page, '2020-08-22');
  const ratio = await page.evaluate(() => globalThis.devicePixelRatio);
  await motionOfPress(page);
  await expectWide(page, ratio);

  await watch(page);
  await page.evaluate(startRecording, '[data-watched]');
  await page.getByRole('button', { name: 'Hide the report' }).click();
  await expect(drawingOf(page)).toHaveCount(0);
  const samples = await page.evaluate(stopRecording);
  // Only the panel is left once the report has folded away.
  const folding = samples.filter(({ spans }) => spans.length > 1);
  expectSteadyMotion(folding, 'in');
  expectStillText(folding);
  expectPanelAroundFigure(folding);

  // Shown again, the timeline and its panel are wide at once.
  await page.getByRole('button', { name: 'Show the report' }).click();
  await expectWide(page, ratio);
});
