import { mobileDeviceTag } from '@davidvornholt/a11y-testing/playwright-config';
import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';
import { journalLanguage } from '../src/features/journal/journal-language.ts';

import {
  mountDayPage,
  mountUnhydratedDayPage,
  scan,
} from './day-page-test-support.ts';

const shortViewportHeight = 560;
const transparent = 'rgba(0, 0, 0, 0)';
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

test('the tools leave the outline of the focused evening whole', async ({
  page,
}) => {
  await mountDayPage(page, ['stored']);
  const editor = page.getByRole('textbox', { name: 'Evening journal' });
  await editor.focus();
  const outline = await editor.evaluate((element) => {
    const style = getComputedStyle(element);
    const bar = element
      .closest('section')
      ?.querySelector('[data-formatting-toolbar]')
      ?.getBoundingClientRect();
    return {
      barBottom: bar?.bottom ?? Number.NaN,
      outlineColor: style.outlineColor,
      outlineStyle: style.outlineStyle,
      outlineWidth: Number.parseFloat(style.outlineWidth),
      outlineTop:
        element.getBoundingClientRect().top -
        Number.parseFloat(style.outlineOffset) -
        Number.parseFloat(style.outlineWidth),
    };
  });
  // The tools have a ground of their own, which would cover an outline that
  // reached up behind them.
  expect(outline.outlineStyle).toBe('solid');
  expect(outline.outlineWidth).toBeGreaterThanOrEqual(2);
  expect(outline.outlineColor).not.toBe(transparent);
  expect(outline.outlineTop).toBeGreaterThanOrEqual(outline.barBottom);
});

/** How much of an element shows through it and everything it stands in. */
const opacityOf = (part: playwright.Locator) =>
  part.evaluate((element) => {
    let opacity = 1;
    for (
      let node: Element | null = element;
      node !== null;
      node = node.parentElement
    ) {
      opacity *= Number.parseFloat(getComputedStyle(node).opacity);
    }
    return opacity;
  });

/** The count under the evening, such as "12 words · 64 characters". */
const countLine = /^[\d,.]+ words? · [\d,.]+ characters?$/u;

test('the page recedes while the evening is typed in, its count and save state with it, and returns when the writer turns to it', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountDayPage(page, ['stored']);
  const editor = page.getByRole('textbox', { name: 'Evening journal' });
  const evening = page.getByRole('region', { name: 'Evening', exact: true });
  const around = [
    page.getByRole('navigation', { name: 'Week 35' }),
    page.getByRole('heading', { level: 1 }),
    evening.getByRole('heading', { name: 'Evening' }),
    evening.getByRole('toolbar'),
    evening.getByText(countLine),
    evening.locator('[data-save-status]'),
    page.getByRole('region', { name: 'Morning scripture' }),
  ];
  const shown = () => Promise.all(around.map(opacityOf));
  const all = (opacity: number) => around.map(() => opacity);

  // The mouse rests where the writer left it.
  await page.mouse.move(40, 40);
  // Focus alone leaves the page as it is.
  await editor.focus();
  expect(await shown()).toEqual(all(1));

  await page.keyboard.type('A sentence of the evening.');
  await expect.poll(shown).toEqual(all(0));
  // The writing stays, and no outline stands around it.
  expect(await opacityOf(editor)).toBe(1);
  expect(
    await editor.evaluate((element) => getComputedStyle(element).outlineColor),
  ).toBe(transparent);

  // A pointer that only twitches is a bumped mouse or a brushing palm.
  await page.mouse.move(45, 43);
  await page.mouse.move(38, 44);
  expect(await shown()).toEqual(all(0));

  // A pointer that moves across the screen is the writer looking for the page.
  await page.mouse.move(80, 90);
  await expect.poll(shown).toEqual(all(1));
  await expect(editor).toBeFocused();

  // So is leaving the writing by keyboard.
  await page.keyboard.type(' Another.');
  await expect.poll(shown).toEqual(all(0));
  await page.keyboard.press('Shift+Tab');
  await expect.poll(shown).toEqual(all(1));
});

/**
 * Drags the page down under a finger, which scrolls it up as a swipe does:
 * the finger touches down, moves and lifts.
 */
const swipeDown = async (page: playwright.Page, distance: number) => {
  const cdp = await page.context().newCDPSession(page);
  const x = Math.round((page.viewportSize()?.width ?? 0) / 2);
  const from = 100;
  const steps = 10;
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y: from }],
  });
  for (let step = 1; step <= steps; step += 1) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: from + (distance * step) / steps }],
    });
  }
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await cdp.detach();
};

test('scrolling back through the writing keeps the page away, and scrolling past it brings the page back', {
  tag: mobileDeviceTag,
}, async ({ page, isMobile }) => {
  const { width } = page.viewportSize() ?? { width: 0 };
  await page.setViewportSize({ width, height: shortViewportHeight });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountDayPage(page, ['stored']);
  const week = page.getByRole('navigation', { name: 'Week 35' });
  await page.getByRole('textbox', { name: 'Evening journal' }).focus();
  for (let paragraph = 1; paragraph <= paragraphs; paragraph += 1) {
    await page.keyboard.type(`Paragraph ${paragraph} of a long evening.`);
    await page.keyboard.press('Enter');
  }
  await expect.poll(() => opacityOf(week)).toBe(0);
  const scrolled = () => page.evaluate(() => globalThis.scrollY);
  const atTheEnd = await scrolled();

  // A finger on a phone, a wheel elsewhere.
  const scrollUp = (distance: number) =>
    isMobile ? swipeDown(page, distance) : page.mouse.wheel(0, -distance);

  // Rereading a few paragraphs up is still writing.
  await scrollUp(200);
  await expect.poll(scrolled).toBeLessThan(atTheEnd);
  expect(await opacityOf(week)).toBe(0);

  // Scrolling on, past the top of the evening, is turning to the page.
  for (let turn = 1; turn <= 10; turn += 1) {
    await scrollUp(400);
  }
  await expect.poll(() => opacityOf(week)).toBe(1);
});

test('the tools stay through typing on a touch screen, where they are the only way to format', {
  tag: mobileDeviceTag,
}, async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountDayPage(page, ['stored']);
  const editor = page.getByRole('textbox', { name: 'Evening journal' });
  const evening = page.getByRole('region', { name: 'Evening', exact: true });
  const tools = evening.getByRole('toolbar');
  const week = page.getByRole('navigation', { name: 'Week 35' });
  await editor.focus();
  await page.keyboard.type('A sentence of the evening.');
  await expect.poll(() => opacityOf(week)).toBe(0);
  // Under a mouse the tools recede with the page, and the keyboard formats.
  expect(await opacityOf(tools)).toBe(isMobile ? 1 : 0);

  // A touch on a tool is part of the writing, so the page stays away. A
  // mouse has to move to reach the tool, and the move brings the page back.
  const bold = tools.getByRole('button', { name: 'Bold' });
  await (isMobile ? bold.tap() : bold.click());
  await expect.poll(() => opacityOf(week)).toBe(isMobile ? 0 : 1);

  // A press on the page itself brings it back either way.
  await page.keyboard.type(' Another.');
  await expect.poll(() => opacityOf(week)).toBe(0);
  await (isMobile ? editor.tap() : editor.click());
  await expect.poll(() => opacityOf(week)).toBe(1);
});

test('focus that moves on within the part is seen where it lands', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountDayPage(page, ['stored']);
  const week = page.getByRole('navigation', { name: 'Week 35' });
  await page.getByRole('textbox', { name: 'Passage or topic' }).focus();
  await page.keyboard.type('John 3:16');
  await expect.poll(() => opacityOf(week)).toBe(0);

  await page.keyboard.press('Tab');
  const link = page.getByRole('link', {
    name: 'Read John 3:16 on bibleserver.com',
  });
  await expect(link).toBeFocused();
  await expect.poll(() => opacityOf(week)).toBe(1);
  expect(
    await link.evaluate((element) => getComputedStyle(element).outlineColor),
  ).not.toBe(transparent);
});

test('a save that fails brings the page back to the morning being typed in', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountDayPage(page, ['failed', 'stored']);
  const notes = page.getByRole('textbox', { name: 'Morning scripture notes' });
  await notes.focus();
  await page.keyboard.type('What the reading said.');
  // The save state stands under the evening, which had receded.
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  await expect.poll(() => opacityOf(retry)).toBe(1);
  await expect(notes).toBeFocused();
  // And typing on does not send it away again.
  await page.keyboard.type(' More.');
  expect(await opacityOf(retry)).toBe(1);
});

test('a save that fails while the evening is typed in stays in sight under it', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountDayPage(page, ['failed', 'stored']);
  await page.getByRole('textbox', { name: 'Evening journal' }).focus();
  await page.keyboard.type('A sentence of the evening.');
  // The save state recedes with the page, but not once a save has failed.
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  await expect.poll(() => opacityOf(retry)).toBe(1);
  await page.keyboard.type(' More.');
  expect(await opacityOf(retry)).toBe(1);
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
