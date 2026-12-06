import { mobileDeviceTag } from '@davidvornholt/a11y-testing/playwright-config';
import { expect, test } from '@playwright/test';

import {
  markdownSemanticsChecklist,
  markdownSemanticsFixture,
  markdownSemanticsLinks,
} from '../src/features/journal/ui/markdown-semantics.fixture.ts';
import { mountSemanticDayPage, scan } from './day-page-test-support.ts';

const desktopViewportWidth = 1280;
const mobileViewportWidth = 412;
const cssViewportByProject: Record<string, number> = {
  'desktop-chromium': desktopViewportWidth,
  'mobile-chromium': mobileViewportWidth,
};
// The evening is set at 20px, and its headings step up from that.
const headingLevelThreeSize = 32;
const headingLevelFourSize = 27;
const headingLevelFiveSize = 23;
const headingLevelSixSize = 20;
const colorSchemes = ['light', 'dark'] as const;
// Headings stand in the sans face, apart from the serif the day is written in.
const headingTypeface = 'Signika Variable';
const levelSixWeight = '600';
const subordinateHeadingSizes = [
  headingLevelThreeSize,
  headingLevelFourSize,
  headingLevelFiveSize,
  headingLevelSixSize,
  headingLevelSixSize,
  headingLevelSixSize,
];

test(
  'the hydrated editor keeps the production viewport and Markdown setting',
  { tag: mobileDeviceTag },
  async ({ page }, testInfo) => {
    await mountSemanticDayPage(page);

    expect(await page.evaluate(() => globalThis.innerWidth)).toBe(
      cssViewportByProject[testInfo.project.name],
    );

    const evening = page.getByRole('textbox', { name: 'Evening journal' });
    const headings = evening.locator('h3, h4, h5, h6');
    await expect(headings).toHaveText([
      'Entry heading',
      'Entry subheading',
      'Entry detail',
      'Entry note',
      'Entry aside',
      'Entry footnote',
    ]);
    const headingStyles = await headings.evaluateAll((elements) =>
      elements.map((element) => {
        const style = getComputedStyle(element);
        return {
          family: style.fontFamily,
          size: Number.parseFloat(style.fontSize),
          weight: style.fontWeight,
        };
      }),
    );
    expect(headingStyles.map(({ size }) => size)).toEqual(
      subordinateHeadingSizes,
    );
    expect(
      headingStyles.every(({ family }) => family.includes(headingTypeface)),
    ).toBe(true);
    expect(headingStyles.at(-1)?.weight).toBe(levelSixWeight);
    await Promise.all(
      markdownSemanticsLinks.map((link) =>
        expect(evening.getByRole('link', { name: link.name })).toHaveAttribute(
          'href',
          link.href,
        ),
      ),
    );
    const table = evening.getByRole('table');
    await expect(table.getByRole('columnheader')).toHaveText(['Hour', 'Mood']);
    await expect(table.getByRole('cell', { name: 'Dusk' })).toBeVisible();
    await expect(table.getByRole('cell', { name: 'Tired' })).toHaveCSS(
      'text-align',
      'right',
    );
    await Promise.all(
      markdownSemanticsChecklist.map((item) =>
        expect(evening.getByRole('checkbox', { name: item.name })).toBeChecked({
          checked: item.checked,
        }),
      ),
    );
    for (const colorScheme of colorSchemes) {
      await page.emulateMedia({ colorScheme });
      // The app draws the box: square, and filled with the primary colour
      // once it is ticked.
      const boxes = await evening.getByRole('checkbox').evaluateAll((inputs) =>
        inputs.map((input) => {
          const { backgroundColor, borderRadius } = getComputedStyle(input);
          return { corner: borderRadius, fill: backgroundColor };
        }),
      );
      // A probe resolves each fill to the serialization a box reports.
      const [primary, empty] = await page.evaluate(() =>
        ['var(--pl-primary)', 'transparent'].map((fill) => {
          const probe = document.createElement('span');
          probe.style.backgroundColor = fill;
          document.body.append(probe);
          const { backgroundColor } = getComputedStyle(probe);
          probe.remove();
          return backgroundColor;
        }),
      );
      expect(boxes).toEqual(
        markdownSemanticsChecklist.map((item) => ({
          corner: '0px',
          fill: item.checked ? primary : empty,
        })),
      );
      await scan(page);
    }
  },
);

test('editor copy keeps Markdown in plain text and rendered HTML for rich destinations', async ({
  page,
}) => {
  await mountSemanticDayPage(page);
  const evening = page.getByRole('textbox', { name: 'Evening journal' });
  const copied = page.evaluate(
    () =>
      new Promise<{ readonly html: string; readonly text: string }>(
        (resolve) => {
          document.addEventListener(
            'copy',
            (event) =>
              resolve({
                html: event.clipboardData?.getData('text/html') ?? '',
                text: event.clipboardData?.getData('text/plain') ?? '',
              }),
            { once: true },
          );
        },
      ),
  );

  await evening.focus();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+c');

  expect(await copied).toEqual({
    html: expect.stringContaining('<h3'),
    text: markdownSemanticsFixture,
  });
});
