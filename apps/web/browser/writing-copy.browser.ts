import { mobileDeviceTag } from '@davidvornholt/browser-testing/playwright-config';
import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  markdownSemanticsChecklist,
  markdownSemanticsFixture,
  markdownSemanticsLinks,
} from '../src/features/journal/ui/markdown-semantics.fixture.ts';
import { scan } from './pages.ts';
import { seedDays, signIn } from './sign-in.ts';
import {
  allSaved,
  field,
  openDay,
  routeSaves,
  writingDay,
} from './writing-pages.ts';

const desktopViewportWidth = 1280;
const mobileViewportWidth = 412;
const cssViewportByProject: Record<string, number> = {
  'desktop-chromium': desktopViewportWidth,
  'mobile-chromium': mobileViewportWidth,
};
// The evening is set at 20px, and its headings step up from that.
const subordinateHeadingSizes = [32, 27, 23, 20, 20, 20];
// Headings stand in the sans face, apart from the serif the day is written in.
const headingTypeface = 'Signika Variable';
const levelSixWeight = '600';

/**
 * Stands in for the system clipboard, which the page writes the day to: it
 * keeps what was written, and answers as the test tells it, at once or when
 * the page later hears `settle-clipboard` with `accept` or `refuse`.
 */
const stubClipboard = (
  page: playwright.Page,
  answer: 'accept' | 'refuse' | 'later',
): Promise<void> =>
  page.evaluate((answerWith) => {
    const root = document.documentElement;
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (markdown: string) => {
          root.dataset.copiedMarkdown = markdown;
          root.dataset.clipboardWrites = String(
            Number(root.dataset.clipboardWrites ?? '0') + 1,
          );
          if (answerWith !== 'later') {
            return answerWith === 'accept'
              ? Promise.resolve()
              : Promise.reject(new Error('Clipboard denied.'));
          }
          return new Promise<void>((resolve, reject) => {
            document.addEventListener(
              'settle-clipboard',
              (event) =>
                (event as CustomEvent<string>).detail === 'accept'
                  ? resolve()
                  : reject(new Error('Clipboard denied.')),
              { once: true },
            );
          });
        },
      },
    });
  }, answer);

const settleClipboard = (page: playwright.Page, answer: 'accept' | 'refuse') =>
  page.evaluate((detail) => {
    document.dispatchEvent(new CustomEvent('settle-clipboard', { detail }));
  }, answer);

test('copying the day takes the live draft, and a refused or slow clipboard stays actionable', async ({
  page,
}, testInfo) => {
  const date = writingDay(testInfo, 5);
  await signIn(page);
  await openDay(page, date);
  await stubClipboard(page, 'accept');
  // The words are still on their way to the server when the day is copied.
  const saves = await routeSaves(page, 'hold');
  await field(page, 'Passage or topic').fill('Proverbs 12:5');
  await field(page, 'Morning scripture notes').fill('Morning draft.');
  await field(page, 'Evening journal').fill('Evening draft.');
  const copy = page.getByRole('button', { name: 'Copy day as Markdown' });
  await copy.scrollIntoViewIfNeeded();
  const positionBefore = await copy.boundingBox();
  await copy.click();
  await expect(copy).toHaveAttribute('data-copy-state', 'succeeded');
  await expect(page.getByText('Day copied as Markdown.')).toBeVisible();
  // Their save's answer leaves the words as they were copied.
  await saves.release();
  await expect(allSaved(page)).toBeVisible();
  await expect(copy).toHaveAttribute('data-copy-state', 'succeeded');
  const positionAfter = await copy.boundingBox();
  expect(positionAfter?.x).toBe(positionBefore?.x);
  expect(positionAfter?.y).toBe(positionBefore?.y);
  const heading = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`));
  await expect(page.locator('html')).toHaveAttribute(
    'data-copied-markdown',
    `# ${heading}

## Morning

Passage: Proverbs 12:5

Morning draft.

## Evening

Evening draft.
`,
  );
  await scan(page);

  // A refused clipboard leaves a way to try again.
  await stubClipboard(page, 'refuse');
  await copy.click();
  await expect(page.getByText('Could not copy. Try again.')).toBeVisible();
  await scan(page);

  // A slow clipboard keeps focus on the control, and a second press while
  // the first is on its way asks for nothing more.
  await stubClipboard(page, 'later');
  await copy.focus();
  await page.keyboard.press('Enter');
  await expect(copy).toHaveAttribute('data-copy-state', 'copying');
  await expect(copy).toBeFocused();
  await page.keyboard.press('Enter');
  await settleClipboard(page, 'accept');
  await expect(copy).toHaveAttribute('data-copy-state', 'succeeded');
  await expect(copy).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute(
    'data-clipboard-writes',
    '3',
  );

  // A late refusal after the draft changed still says to try again.
  await copy.click();
  await expect(copy).toHaveAttribute('data-copy-state', 'copying');
  await field(page, 'Evening journal').fill('Edited while copying.');
  await settleClipboard(page, 'refuse');
  await expect(copy).toHaveAttribute('data-copy-state', 'failed');
  await expect(page.getByText('Could not copy. Try again.')).toBeVisible();
  await scan(page);
});

test(
  'stored Markdown opens in the editor at the production viewport, with its headings, links, table and checklist',
  { tag: mobileDeviceTag },
  async ({ page }, testInfo) => {
    const date = writingDay(testInfo, 6);
    await signIn(page);
    await seedDays(page, [
      { date, entry: { journalMarkdown: markdownSemanticsFixture } },
    ]);
    await openDay(page, date);
    expect(await page.evaluate(() => globalThis.innerWidth)).toBe(
      cssViewportByProject[testInfo.project.name],
    );

    const evening = field(page, 'Evening journal');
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
    for (const link of markdownSemanticsLinks) {
      await expect(
        evening.getByRole('link', { name: link.name }),
      ).toHaveAttribute('href', link.href);
    }
    const table = evening.getByRole('table');
    await expect(table.getByRole('columnheader')).toHaveText(['Hour', 'Mood']);
    await expect(table.getByRole('cell', { name: 'Dusk' })).toBeVisible();
    await expect(table.getByRole('cell', { name: 'Tired' })).toHaveCSS(
      'text-align',
      'right',
    );
    for (const item of markdownSemanticsChecklist) {
      await expect(
        evening.getByRole('checkbox', { name: item.name }),
      ).toBeChecked({ checked: item.checked });
    }
    for (const colorScheme of ['light', 'dark'] as const) {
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

    // Copying from the editor keeps the Markdown as plain text, and the
    // drawn HTML for destinations that take it.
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
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+c');
    expect(await copied).toEqual({
      html: expect.stringContaining('<h3'),
      text: markdownSemanticsFixture,
    });
  },
);
