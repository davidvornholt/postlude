import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import { journalLanguage } from '../src/features/journal/journal-language.ts';
import {
  mountDayPage,
  mountUnhydratedDayPage,
  scan,
} from './day-page-test-support.ts';

const shortViewportHeight = 560;
const paragraphs = 30;
const stepsUp = 20;
// In page order, which is the order their settings are read in. The evening
// is the day's own text and is set a size above the morning's notes.
const writingAreas = [
  {
    fontSize: '18px',
    label: 'Morning scripture notes',
    lineHeight: '28px',
    minHeight: '112px',
  },
  {
    fontSize: '20px',
    label: 'Evening journal',
    lineHeight: '32px',
    minHeight: '384px',
  },
] as const;

const caretGeometry = (page: playwright.Page) =>
  page.evaluate(() => {
    const range = getSelection()?.getRangeAt(0);
    const caret = range?.getClientRects()[0] ?? range?.getBoundingClientRect();
    // The bar of the part being written in, which is the one pinned over it.
    const bar = document.activeElement
      ?.closest('section')
      ?.querySelector('[data-formatting-toolbar]')
      ?.getBoundingClientRect();
    return {
      barBottom: bar?.bottom ?? Number.NaN,
      caretBottom: caret?.bottom ?? Number.NaN,
      caretTop: caret?.top ?? Number.NaN,
      viewportHeight: globalThis.innerHeight,
    };
  });

test('the caret stays clear of the pinned writing tools in a long entry', async ({
  page,
}) => {
  const { width } = page.viewportSize() ?? { width: 0 };
  await page.setViewportSize({ width, height: shortViewportHeight });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountDayPage(page, ['stored']);
  const evening = page.getByRole('textbox', { name: 'Evening journal' });
  await evening.focus();
  for (let paragraph = 1; paragraph <= paragraphs; paragraph += 1) {
    await page.keyboard.type(`Paragraph ${paragraph} of a long evening.`);
    await page.keyboard.press('Enter');
  }

  const afterTyping = await caretGeometry(page);
  expect(afterTyping.caretBottom).toBeLessThanOrEqual(
    afterTyping.viewportHeight,
  );

  // Arrow keys move the native caret, and the browser alone would scroll only
  // until it reaches the top of the window, under the pinned toolbar.
  for (let step = 0; step < stepsUp; step += 1) {
    await page.keyboard.press('ArrowUp');
  }
  await expect
    .poll(async () => {
      const geometry = await caretGeometry(page);
      return geometry.caretTop >= geometry.barBottom;
    })
    .toBe(true);
  expect(await page.evaluate(() => globalThis.scrollY)).toBeGreaterThan(0);
});

test('the pinned writing tools stay one row on every screen', async ({
  page,
}) => {
  await mountDayPage(page, ['stored']);
  const evening = page.getByRole('region', { name: 'Evening', exact: true });
  const bar = evening.locator('[data-formatting-toolbar]');
  const tools = evening.getByRole('toolbar');
  const [barBox, toolsBox] = await Promise.all([
    bar.boundingBox(),
    tools.boundingBox(),
  ]);
  // The bar is the row of tools plus its padding and rules. On a phone the
  // name of the part they act on gives way to them rather than taking a second
  // row, which would cover that much more of the writing it is pinned over.
  const toolsHeight = toolsBox?.height ?? 0;
  expect(toolsHeight).toBeGreaterThan(0);
  expect((barBox?.height ?? 0) - toolsHeight).toBeLessThan(toolsHeight / 2);
  await page.getByRole('textbox', { name: 'Evening journal' }).focus();
  await expect(tools).toHaveAccessibleName('Formatting Evening journal');
});

const writingSettings = (areas: playwright.Locator) =>
  areas.evaluateAll((elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element);
      return {
        fontSize: style.fontSize,
        lang: element.getAttribute('lang'),
        lineHeight: style.lineHeight,
        minHeight: style.minHeight,
        whiteSpace: style.whiteSpace,
      };
    }),
  );

const expectedSettings = writingAreas.map(
  ({ fontSize, lineHeight, minHeight }) => ({
    fontSize,
    lang: journalLanguage,
    lineHeight,
    minHeight,
    whiteSpace: 'pre-wrap',
  }),
);

test('the writing is set in its own language, at reading size, before and after hydration', async ({
  page,
}) => {
  await mountUnhydratedDayPage(page);
  // The prompts wear the prose recipe too, but stand beside the writing.
  expect(
    await writingSettings(page.locator('.journal-prose:not([aria-hidden])')),
  ).toEqual(expectedSettings);

  await mountDayPage(page, ['stored']);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const editors = page.locator(
    writingAreas
      .map(({ label }) => `[role="textbox"][aria-label="${label}"]`)
      .join(', '),
  );
  await expect(editors).toHaveCount(writingAreas.length);
  expect(await writingSettings(editors)).toEqual(expectedSettings);
  await scan(page);
});
