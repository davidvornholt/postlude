/**
 * "Go to date" on a month's front: typing a date, picking one, and leaving
 * without one. The journeys read August 2017, which they seed, and write
 * nothing.
 */

import { mobileDeviceTag } from '@davidvornholt/browser-testing/playwright-config';
import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import { journalDateLabel } from '../src/features/journal/day-label.ts';
import { closedDay, scriptureDay, seedYear2017 } from './calendar-days.ts';
import { scrollsSideways, untilHydrated } from './navigation-frame.ts';
import { scan } from './pages.ts';
import { signIn } from './sign-in.ts';

const colorSchemes = ['light', 'dark'] as const;
/** After August, because in this suite alone the journal starts there. */
const december = '/calendar?month=2017-12';
const closedDayRoom = /\/day\/2017-08-19$/u;
const olderRoom = /\/day\/1990-05-04$/u;
const septemberFront = /\/calendar\?month=2017-09$/u;
const wholeYear = /\/calendar\?year=2017$/u;
const closedDayFront =
  /\/calendar\?month=2017-08&day=2017-08-19$|\/calendar\?day=2017-08-19&month=2017-08$/u;
const scriptureDayFront =
  /\/calendar\?month=2017-08&day=2017-08-18$|\/calendar\?day=2017-08-18&month=2017-08$/u;

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await seedYear2017(page);
});

const trigger = (page: playwright.Page) =>
  page.getByRole('button', { name: 'Go to date' });

const panel = (page: playwright.Page) =>
  page.getByRole('form', { name: 'Go to date' });

const field = (page: playwright.Page) =>
  panel(page).getByRole('textbox', { name: 'Date, as year, month and day' });

const show = (page: playwright.Page) =>
  panel(page).getByRole('button', { exact: true, name: 'Show' });

const windowOf = (page: playwright.Page, date: string) =>
  page.getByRole('link', {
    name: new RegExp(`^${journalDateLabel(date)},`, 'u'),
  });

const openPicker = async (page: playwright.Page) => {
  await page.goto(december);
  await untilHydrated(trigger(page));
  await trigger(page).click();
  await expect(panel(page)).toBeVisible();
};

test('a date typed as digits is said back, Enter goes to its month, and Enter again opens the day', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPicker(page);
  await expect(trigger(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(field(page)).toBeFocused();
  await expect(show(page)).toBeDisabled();
  await page.keyboard.type('20170819');
  await expect(field(page)).toHaveValue('2017-08-19');
  await expect(field(page)).toHaveAccessibleDescription(
    'Saturday, August 19, 2017 4 words · Fresh',
  );
  // The choices follow the text.
  for (const name of ['2017', 'Aug']) {
    await expect(
      panel(page).getByRole('button', { exact: true, name }),
    ).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(
    panel(page).getByRole('link', {
      name: `Show ${journalDateLabel(closedDay)}`,
    }),
  ).toHaveAttribute('aria-current', 'date');
  for (const colorScheme of colorSchemes) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await scan(page);
  }

  // The picked day is framed already, and focus on it still shows.
  const picked = panel(page).getByRole('link', {
    name: `Show ${journalDateLabel(closedDay)}, 4 words, energy fresh`,
  });
  await expect(picked).toBeVisible();
  const innerFrame = () =>
    picked.evaluate((element) => getComputedStyle(element).boxShadow);
  const unfocused = await innerFrame();
  await picked.focus();
  await expect(picked).toBeFocused();
  expect(await innerFrame()).not.toBe(unfocused);
  await field(page).focus();

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(closedDayFront);
  await expect(panel(page)).toHaveCount(0);
  await expect(windowOf(page, closedDay)).toBeFocused();
  // The foot, which stays at the bottom edge, does not cover the window.
  const footTop = await page
    .getByRole('complementary', { name: 'Selected day' })
    .evaluate((element) => element.getBoundingClientRect().top);
  const windowBottom = await windowOf(page, closedDay).evaluate(
    (element) => element.getBoundingClientRect().bottom,
  );
  expect(windowBottom).toBeLessThanOrEqual(footTop);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(closedDayRoom);
});

test('a date is picked by its year, month and day, and a year or a month alone goes there too', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPicker(page);
  const choice = (name: string) =>
    panel(page).getByRole('button', { exact: true, name });
  await choice('2018').click();
  await expect(field(page)).toHaveValue('2018');
  await choice('2017').click();
  await choice('Aug').click();
  await expect(field(page)).toHaveValue('2017-08');
  await panel(page)
    .getByRole('link', { name: `Show ${journalDateLabel(scriptureDay)}` })
    .click();
  await expect(page).toHaveURL(scriptureDayFront);
  await expect(panel(page)).toHaveCount(0);
  await expect(windowOf(page, scriptureDay)).toBeFocused();

  await trigger(page).click();
  await page.keyboard.type('201709');
  await show(page).click();
  await expect(page).toHaveURL(septemberFront);
  await expect(
    page.getByRole('heading', { level: 1, name: 'September 2017' }),
  ).toBeVisible();

  await trigger(page).click();
  await page.keyboard.type('2017');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(wholeYear);
  await expect(
    page.getByRole('heading', { exact: true, level: 1, name: '2017' }),
  ).toBeVisible();
});

test('a day from before the journal opens and can be written', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPicker(page);
  await page.keyboard.type('19900504');
  await expect(field(page)).toHaveAccessibleDescription(
    'Friday, May 4, 1990 Before your journal starts',
  );
  // Its year joins the others, and its months can be picked.
  for (const name of ['1990', 'May']) {
    await expect(
      panel(page).getByRole('button', { exact: true, name }),
    ).toHaveAttribute('aria-pressed', 'true');
  }
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { level: 1, name: 'May 1990' }),
  ).toBeVisible();
  await expect(windowOf(page, '1990-05-04')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(olderRoom);
  await expect(page.getByRole('textbox').first()).toBeEditable();
});

test('a date that does not exist goes nowhere, and the picker closes on Escape, on a press beside it and when focus leaves it', async ({
  page,
}) => {
  await openPicker(page);
  await page.keyboard.type('20171131');
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(field(page)).toHaveAccessibleDescription(
    'November 2017 has only the days 01 to 30.',
  );
  await expect(show(page)).toBeDisabled();
  for (const colorScheme of colorSchemes) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await scan(page);
  }
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeVisible();
  await field(page).fill('0000-01-01');
  await expect(
    panel(page).getByText('Write the date like 2025-03-17.'),
  ).toBeVisible();
  // A pasted date replaces another whole, also with space around it.
  for (const pasted of [' 2017-08-19 ', '20170819', '2017/8/19']) {
    await field(page).fill('2017-09-20');
    await field(page).selectText();
    await page.keyboard.insertText(pasted);
    await expect(field(page)).toHaveValue('2017-08-19');
    await expect(show(page)).toBeEnabled();
  }
  // What was typed is taken back one character at a time.
  await field(page).fill('2017-08');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await expect(field(page)).toHaveValue('2017');

  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(trigger(page)).toBeFocused();
  await expect(page).toHaveURL(december);

  // It opens empty again, and its own button closes it.
  await trigger(page).click();
  await expect(field(page)).toHaveValue('');
  await trigger(page).click();
  await expect(panel(page)).toHaveCount(0);

  await trigger(page).click();
  await page.getByRole('heading', { level: 1 }).click();
  await expect(panel(page)).toHaveCount(0);

  await trigger(page).click();
  await panel(page)
    .getByRole('link', { name: 'Show Sunday, December 31, 2017' })
    .focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Whole year' })).toBeFocused();
  await expect(panel(page)).toHaveCount(0);
});

test('on a phone the picker fits the screen and leaves the keyboard away until the field is tapped', {
  tag: mobileDeviceTag,
}, async ({ page, isMobile }) => {
  await openPicker(page);
  // A touch screen's keyboard would cover the choices.
  await expect(isMobile ? panel(page) : field(page)).toBeFocused();
  expect(await scrollsSideways(page)).toBe(false);
  // Nor does a long text pasted by mistake widen the page.
  await field(page).fill('1'.repeat(80));
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true');
  expect(await scrollsSideways(page)).toBe(false);
  await field(page).fill('');
  await panel(page).getByRole('button', { name: 'Aug' }).click();
  await panel(page)
    .getByRole('link', { name: `Show ${journalDateLabel(closedDay)}` })
    .click();
  await expect(page).toHaveURL(closedDayFront);
  await expect(windowOf(page, closedDay)).toBeInViewport({ ratio: 1 });
});
