import { mobileDeviceTag } from '@davidvornholt/browser-testing/playwright-config';
import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import { closeDay, closedLine, rateDay } from './evening-days.ts';
import { scan } from './pages.ts';
import { signIn } from './sign-in.ts';
import {
  allSaved,
  connectionMessage,
  editAndLeave,
  field,
  opacityOf,
  openDay,
  routeSaves,
  saveLine,
  writingDay,
} from './writing-pages.ts';

const shortViewportHeight = 560;
const transparent = 'rgba(0, 0, 0, 0)';
const paragraphs = 30;
const stepsUp = 20;

const weekName = /^Week \d+$/u;

const week = (page: playwright.Page) =>
  page.getByRole('navigation', { name: weekName });

const typeLongEvening = async (page: playwright.Page) => {
  await field(page, 'Evening journal').focus();
  for (let paragraph = 1; paragraph <= paragraphs; paragraph += 1) {
    await page.keyboard.type(`Paragraph ${paragraph} of a long evening.`);
    await page.keyboard.press('Enter');
  }
};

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

test('the pinned tools stay one row, leave the focused evening its outline, and keep clear of the caret in a long entry', async ({
  page,
}, testInfo) => {
  const date = writingDay(testInfo, 11);
  await signIn(page);
  const { width } = page.viewportSize() ?? { width: 0 };
  await page.setViewportSize({ width, height: shortViewportHeight });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDay(page, date);
  const region = page.getByRole('region', { name: 'Evening', exact: true });
  const tools = region.getByRole('toolbar');
  const [barBox, toolsBox] = await Promise.all([
    region.locator('[data-formatting-toolbar]').boundingBox(),
    tools.boundingBox(),
  ]);
  // The bar is the row of tools plus its padding and rules: the name of the
  // part gives way to the tools rather than taking a second row.
  const toolsHeight = toolsBox?.height ?? 0;
  expect(toolsHeight).toBeGreaterThan(0);
  expect((barBox?.height ?? 0) - toolsHeight).toBeLessThan(toolsHeight / 2);

  const evening = field(page, 'Evening journal');
  await evening.focus();
  await expect(tools).toHaveAccessibleName('Formatting Evening journal');
  // The tools have a ground of their own, which would cover an outline that
  // reached up behind them.
  const outline = await evening.evaluate((element) => {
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
  expect(outline.outlineStyle).toBe('solid');
  expect(outline.outlineWidth).toBeGreaterThanOrEqual(2);
  expect(outline.outlineColor).not.toBe(transparent);
  expect(outline.outlineTop).toBeGreaterThanOrEqual(outline.barBottom);
  await scan(page);

  await typeLongEvening(page);
  const afterTyping = await caretGeometry(page);
  expect(afterTyping.caretBottom).toBeLessThanOrEqual(
    afterTyping.viewportHeight,
  );
  // Arrow keys move the native caret, and the browser alone would scroll only
  // until it reaches the top of the window, under the pinned tools.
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

/** The count under the evening, such as "12 words · 64 characters". */
const countLine = /^[\d,.]+ words? · [\d,.]+ characters?$/u;

test('the page recedes while the writer types, and returns when they turn to it or focus lands on it', async ({
  page,
}, testInfo) => {
  const date = writingDay(testInfo, 12);
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDay(page, date);

  // Focus that moves on within the part is seen where it lands.
  await field(page, 'Passage or topic').focus();
  await page.keyboard.type('John 3:16');
  await expect.poll(() => opacityOf(week(page))).toBe(0);
  await page.keyboard.press('Tab');
  const link = page.getByRole('link', {
    name: 'Read John 3:16 on bibleserver.com',
  });
  await expect(link).toBeFocused();
  await expect.poll(() => opacityOf(week(page))).toBe(1);
  expect(
    await link.evaluate((element) => getComputedStyle(element).outlineColor),
  ).not.toBe(transparent);

  const editor = field(page, 'Evening journal');
  const evening = page.getByRole('region', { name: 'Evening', exact: true });
  const around = [
    week(page),
    page.getByRole('heading', { level: 1 }),
    evening.getByRole('heading', { name: 'Evening' }),
    evening.getByRole('toolbar'),
    evening.getByText(countLine),
    evening.locator('[data-save-status]'),
    page.getByRole('region', { name: 'Morning scripture' }),
  ];
  const shown = () => Promise.all(around.map(opacityOf));
  const all = (opacity: number) => around.map(() => opacity);

  // The mouse rests where the writer left it, and focus alone leaves the
  // page as it is.
  await page.mouse.move(40, 40);
  await editor.focus();
  expect(await shown()).toEqual(all(1));
  await scan(page);

  await page.keyboard.type('A sentence of the evening.');
  await expect.poll(shown).toEqual(all(0));
  // The writing stays, and no outline stands around it.
  expect(await opacityOf(editor)).toBe(1);
  expect(
    await editor.evaluate((element) => getComputedStyle(element).outlineColor),
  ).toBe(transparent);
  await scan(page);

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

test('a save that fails while the writer types brings its state into sight, in the morning, under the evening and on a closed day', async ({
  page,
}, testInfo) => {
  const date = writingDay(testInfo, 13);
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDay(page, date);
  const saves = await routeSaves(page, 'fail');
  const retry = page.getByRole('button', { name: 'Try again' });

  // The save state stands under the evening, which had receded with the page.
  const notes = field(page, 'Morning scripture notes');
  await notes.focus();
  await page.keyboard.type('What the reading said.');
  await expect(retry).toBeVisible();
  await expect.poll(() => opacityOf(retry)).toBe(1);
  await expect(notes).toBeFocused();
  // And typing on does not send it away again.
  const failedSaves = saves.count();
  await page.keyboard.type(' More.');
  expect(await opacityOf(retry)).toBe(1);
  await scan(page);

  // The words typed on go out by themselves after a pause. Let through, that
  // save would store them and leave nothing to try again, so it fails first.
  await expect.poll(saves.count).toBeGreaterThan(failedSaves);
  await expect(retry).toBeVisible();
  saves.next('pass');
  await retry.click();
  // The retry has to land before the evening's save is turned away, or that
  // save could turn away the retry instead.
  await expect(allSaved(page)).toBeVisible();
  await expect(retry).toHaveCount(0);

  saves.next('fail');
  await field(page, 'Evening journal').focus();
  await page.keyboard.type('A sentence of the evening.');
  await expect(retry).toBeVisible();
  await expect.poll(() => opacityOf(retry)).toBe(1);
  await page.keyboard.type(' More.');
  expect(await opacityOf(retry)).toBe(1);

  // Closing the day folds the evening. A save of the morning that fails then
  // still says so, and can be tried again there.
  saves.next('pass');
  await retry.click();
  await expect(allSaved(page)).toBeVisible();
  await rateDay(page);
  await closeDay(page);
  await expect(closedLine(page)).toBeVisible();
  await page
    .getByRole('button', { name: 'Show the morning scripture' })
    .click();
  saves.next('fail');
  await editAndLeave(page, 'Morning scripture notes', 'A later thought.');
  await expect(field(page, 'Evening journal')).toBeHidden();
  await expect(saveLine(page)).toHaveText(connectionMessage);
  await expect(retry).toBeVisible();
  await scan(page);
  // Unfolded, the evening says it once, in its usual place.
  await page.getByRole('button', { name: 'Show the evening' }).click();
  await expect(retry).toHaveCount(1);
  await expect(retry).toBeVisible();
  await page.getByRole('button', { name: 'Hide the evening' }).click();
  await expect(retry).toBeVisible();
  saves.next('pass');
  await retry.click();
  await expect(retry).toHaveCount(0);
  await expect(allSaved(page)).toHaveCount(1);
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

test(
  'on a touch screen the tools stay through typing, and scrolling back through the writing keeps the page away until it passes the writing',
  { tag: mobileDeviceTag },
  async ({ page, isMobile }, testInfo) => {
    const date = writingDay(testInfo, 14);
    await signIn(page);
    const { width } = page.viewportSize() ?? { width: 0 };
    await page.setViewportSize({ width, height: shortViewportHeight });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openDay(page, date);
    const editor = field(page, 'Evening journal');
    const tools = page
      .getByRole('region', { name: 'Evening', exact: true })
      .getByRole('toolbar');
    await editor.focus();
    await page.keyboard.type('A sentence of the evening.');
    await expect.poll(() => opacityOf(week(page))).toBe(0);
    // Under a mouse the tools recede with the page, and the keyboard formats;
    // on a touch screen they are the only way to format.
    expect(await opacityOf(tools)).toBe(isMobile ? 1 : 0);
    await scan(page);

    // A touch on a tool is part of the writing, so the page stays away. A
    // mouse has to move to reach the tool, and the move brings the page back.
    const bold = tools.getByRole('button', { name: 'Bold' });
    await (isMobile ? bold.tap() : bold.click());
    await expect.poll(() => opacityOf(week(page))).toBe(isMobile ? 0 : 1);
    // A press on the page itself brings it back either way.
    await page.keyboard.type(' Another.');
    await expect.poll(() => opacityOf(week(page))).toBe(0);
    await (isMobile ? editor.tap() : editor.click());
    await expect.poll(() => opacityOf(week(page))).toBe(1);

    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.press('Enter');
    await typeLongEvening(page);
    await expect.poll(() => opacityOf(week(page))).toBe(0);
    const scrolled = () => page.evaluate(() => globalThis.scrollY);
    const atTheEnd = await scrolled();
    // A finger on a phone, a wheel elsewhere.
    const scrollUp = (distance: number) =>
      isMobile ? swipeDown(page, distance) : page.mouse.wheel(0, -distance);
    // Rereading a few paragraphs up is still writing.
    await scrollUp(200);
    await expect.poll(scrolled).toBeLessThan(atTheEnd);
    expect(await opacityOf(week(page))).toBe(0);
    // Scrolling on, past the top of the evening, is turning to the page.
    for (let turn = 1; turn <= 10; turn += 1) {
      await scrollUp(400);
    }
    await expect.poll(() => opacityOf(week(page))).toBe(1);
  },
);
