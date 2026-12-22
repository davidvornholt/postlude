/**
 * The calendar: a month's front of windows with its foot, the steps between
 * months, and the year's street of months. The journeys read August 2017,
 * which they seed, and today's month; none of them writes.
 */

import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import { journalDateLabel } from '../src/features/journal/day-label.ts';
import { parseJournalDate } from '../src/features/journal/journal-day.ts';
import { journalMonthLabel } from '../src/features/journal/journal-labels.ts';
import {
  closedDay,
  closedDaySnippet,
  markedDay,
  ratedOnlyDay,
  scriptureDay,
  seedYear2017,
} from './calendar-days.ts';
import { calendarLink, openDay } from './navigation-days.ts';
import { scrollsSideways, untilHydrated } from './navigation-frame.ts';
import { journalToday, scan } from './pages.ts';
import { signIn } from './sign-in.ts';

const colorSchemes = ['light', 'dark'] as const;
const markedFront = /\/calendar\?month=2017-08&day=2017-08-25$/u;
const august = /\/calendar\?month=2017-08$/u;
const augustAYearOn = /\/calendar\?month=2018-08$/u;
const september = /\/calendar\?month=2017-09$/u;
const streetFromAugust = /\/calendar\?month=2017-08&year=2017$/u;
const markedRoom = /\/day\/2017-08-25$/u;
const scriptureDayState = /, entry available, \d+ words, energy okay$/u;
const phoneWidth = 390;
const daysPerWeek = 7;
const phoneStreetRows = 3;

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await seedYear2017(page);
});

const foot = (page: playwright.Page) =>
  page.getByRole('complementary', { name: 'Selected day' });

const monthHeading = (page: playwright.Page, name: string) =>
  page.getByRole('heading', { level: 1, name });

const windowOf = (page: playwright.Page, date: string) =>
  page.getByRole('link', {
    name: new RegExp(`^${journalDateLabel(date)},`, 'u'),
  });

/** Opens a front once it acts, the steps having hydrated. */
const openFront = async (page: playwright.Page, path: string) => {
  await page.goto(path);
  await untilHydrated(page.getByRole('link', { name: 'Next month' }));
};

const stepNames = [
  'Previous year',
  'Previous month',
  'Next month',
  'Next year',
] as const;

const stepBoxes = (page: playwright.Page) =>
  Promise.all(
    stepNames.map((name) => page.getByRole('link', { name }).boundingBox()),
  );

test('a day’s month leads into the calendar, whose steps and history keep the month, the marked day and today', async ({
  page,
}) => {
  await openDay(page, markedDay);
  await calendarLink(page).click();
  await expect(page).toHaveURL(markedFront);
  await expect(monthHeading(page, 'August 2017')).toBeVisible();
  await expect(page.locator('main')).toBeFocused();
  await expect(
    foot(page).getByRole('heading', { name: journalDateLabel(markedDay) }),
  ).toBeVisible();
  for (const colorScheme of colorSchemes) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await scan(page);
  }

  // "August 2017" and "September 2017" are names of different widths, and
  // the steps keep their place, so the pointer stays on the next one.
  const steps = await stepBoxes(page);
  await page.getByRole('link', { name: 'Next month' }).click();
  await expect(page).toHaveURL(september);
  await expect(monthHeading(page, 'September 2017')).toBeVisible();
  expect(await stepBoxes(page)).toEqual(steps);

  // Back is a move only of the query here. Focus was lost before it, so it
  // lands on the page.
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.goBack();
  await expect(page).toHaveURL(markedFront);
  await expect(page.locator('main')).toBeFocused();
  await page.goForward();
  await expect(page).toHaveURL(september);

  const today = journalToday();
  const { year, month } = parseJournalDate(today);
  const todayFront = new RegExp(
    `/calendar\\?day=${today}&month=${today.slice(0, 7)}$|/calendar\\?month=${today.slice(0, 7)}&day=${today}$`,
    'u',
  );
  await page.getByRole('link', { name: 'Go to today' }).click();
  await expect(page).toHaveURL(todayFront);
  await expect(
    monthHeading(page, `${journalMonthLabel(month)} ${year}`),
  ).toBeVisible();
  await expect(windowOf(page, today)).toHaveAttribute('aria-current', 'date');
  const todayInFoot = foot(page).getByRole('heading', {
    name: journalDateLabel(today),
  });
  await expect(todayInFoot).toBeVisible();
  await scan(page);

  await page.goBack();
  await expect(page).toHaveURL(september);
  await expect(monthHeading(page, 'September 2017')).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(todayFront);
  await expect(todayInFoot).toBeVisible();
});

test('a window names its day, shows it at the foot under the pointer and under focus, and leads into its room', async ({
  page,
}) => {
  // Without the zoom out of the room, whose picture takes the pointer while
  // it runs.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openFront(page, `/calendar?month=2017-08&day=${markedDay}`);
  await expect(windowOf(page, scriptureDay)).toHaveAccessibleName(
    scriptureDayState,
  );
  await expect(windowOf(page, ratedOnlyDay)).toHaveAccessibleName(
    `${journalDateLabel(ratedOnlyDay)}, no entry, energy drained`,
  );
  const marked = foot(page).getByRole('heading', {
    name: journalDateLabel(markedDay),
  });
  const pointed = foot(page).getByRole('heading', {
    name: journalDateLabel(closedDay),
  });
  const window = windowOf(page, closedDay);
  await expect(window).toHaveAccessibleName(
    `${journalDateLabel(closedDay)}, entry available, 4 words, energy fresh`,
  );

  // With nothing pointed at, the foot rests on the marked day, the one the
  // reader came from.
  await expect(marked).toBeVisible();
  // On a short screen the foot stays at the bottom edge over the lower
  // windows. From the page's end every window is clear of it, so reaching
  // the window scrolls nothing between the two measures.
  await page.evaluate(() =>
    globalThis.scrollTo({
      behavior: 'auto',
      left: 0,
      top: document.documentElement.scrollHeight,
    }),
  );
  const resting = await foot(page).boundingBox();
  await window.hover();
  await expect(pointed).toBeVisible();
  await expect(
    foot(page).getByText('Closed 22:10 · 4 words · Fresh'),
  ).toBeVisible();
  await expect(foot(page).getByText(closedDaySnippet)).toBeVisible();
  // The foot keeps its place and its height, so no window moves under the
  // pointer.
  expect(await foot(page).boundingBox()).toEqual(resting);
  await page.mouse.move(0, 0);
  await expect(marked).toBeVisible();

  await window.focus();
  await expect(pointed).toBeVisible();
  await page.getByRole('link', { name: 'Next month' }).focus();
  await expect(marked).toBeVisible();

  await windowOf(page, markedDay).click();
  await expect(page).toHaveURL(markedRoom);
});

test('a month steps a whole year, and the year’s street leads out of it and back into one, in light and dark mode', async ({
  page,
}) => {
  await openFront(page, '/calendar?month=2017-08');
  // The same month a year on and back is one press each way, and the steps
  // stay under the pointer.
  const steps = await stepBoxes(page);
  await page.getByRole('link', { name: 'Next year' }).click();
  await expect(page).toHaveURL(augustAYearOn);
  await expect(monthHeading(page, 'August 2018')).toBeVisible();
  expect(await stepBoxes(page)).toEqual(steps);
  await page.getByRole('link', { name: 'Previous year' }).click();
  await expect(page).toHaveURL(august);
  await expect(monthHeading(page, 'August 2017')).toBeVisible();

  await page.getByRole('link', { name: 'Whole year' }).click();
  await expect(page).toHaveURL(streetFromAugust);
  await expect(
    page.getByRole('heading', { exact: true, level: 1, name: '2017' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'August 2017, 3 of 31 days written' }),
  ).toBeVisible();
  for (const colorScheme of colorSchemes) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await scan(page);
  }

  await page
    .getByRole('link', { name: 'September 2017, 0 of 30 days written' })
    .click();
  await expect(page).toHaveURL(september);
  await expect(monthHeading(page, 'September 2017')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(streetFromAugust);
  await expect(
    page.getByRole('heading', { exact: true, level: 1, name: '2017' }),
  ).toBeVisible();
});

test('on a phone the front keeps seven windows a row, its steps stay put, and the street wraps', async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: phoneWidth });
  await openFront(page, '/calendar?month=2017-08');
  const firstWeek = await page
    .locator('tbody tr')
    .first()
    .getByRole('link')
    .evaluateAll((links) =>
      links.map((link) => Math.round(link.getBoundingClientRect().top)),
    );
  expect(firstWeek).toHaveLength(daysPerWeek);
  expect(new Set(firstWeek).size).toBe(1);
  expect(await scrollsSideways(page)).toBe(false);
  // The week numbers give their column to the windows.
  await expect(page.getByRole('rowheader')).toHaveCount(0);

  // The heading wraps differently here, and the steps still keep their place.
  const steps = await stepBoxes(page);
  await page.getByRole('link', { name: 'Next month' }).click();
  await expect(page).toHaveURL(september);
  await expect(monthHeading(page, 'September 2017')).toBeVisible();
  expect(await stepBoxes(page)).toEqual(steps);
  await page.getByRole('link', { name: 'Previous month' }).click();
  await expect(page).toHaveURL(august);
  await expect(monthHeading(page, 'August 2017')).toBeVisible();

  await page.getByRole('link', { name: 'Whole year' }).click();
  await expect(
    page.getByRole('heading', { exact: true, level: 1, name: '2017' }),
  ).toBeVisible();
  const months = await page
    .getByRole('list', { name: 'Months of 2017' })
    .getByRole('link')
    .evaluateAll((links) =>
      links.map((link) => Math.round(link.getBoundingClientRect().bottom)),
    );
  expect(new Set(months).size).toBe(phoneStreetRows);
  expect(await scrollsSideways(page)).toBe(false);
});
