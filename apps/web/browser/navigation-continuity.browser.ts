/**
 * A day turns into another without the app around it being rebuilt, and
 * focus and the scroll place land where a reader expects them: on what was
 * pressed, on the page after a move the page made itself, and at the place
 * a page was left at on the way back. These journeys only read.
 */

import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { JournalDate } from '../src/features/journal/journal-day.ts';
import { shiftJournalDate } from '../src/features/journal/journal-day.ts';
import {
  headingOf,
  labelOf,
  openDay,
  pathOf,
  weekBack,
  weekNavigation,
} from './navigation-days.ts';
import { journalToday, scan } from './pages.ts';
import { signIn } from './sign-in.ts';

const daysPerWeek = 7;

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

const appShell = (page: playwright.Page) => page.locator('main');

/** Marks the app's landmark, which a rebuilt app would drop. */
const markAppShell = (page: playwright.Page): Promise<void> =>
  appShell(page).evaluate((element) =>
    element.setAttribute('data-app-shell', 'same'),
  );

const addressOf = (path: string) =>
  new RegExp(`${path.replaceAll('/', '\\/')}$`, 'u');

/** The open day's address, title and heading, where focus is, and the same app. */
const expectDay = async (
  page: playwright.Page,
  date: JournalDate,
  focused = page.locator('main'),
): Promise<void> => {
  await expect(page).toHaveURL(addressOf(pathOf(date)));
  // Today's page is titled by the word rather than the date.
  await expect(page).toHaveTitle(
    date === journalToday()
      ? 'Today · Postlude'
      : `${headingOf(date)} · Postlude`,
  );
  await expect(
    page.getByRole('heading', { level: 1, name: headingOf(date) }),
  ).toBeVisible();
  await expect(focused).toBeFocused();
  await expect(appShell(page)).toHaveAttribute('data-app-shell', 'same');
};

const expectMainInViewport = async (page: playwright.Page): Promise<void> => {
  const bounds = await appShell(page).evaluate((element) => {
    const { bottom, top } = element.getBoundingClientRect();
    return { bottom, top, viewportHeight: window.innerHeight };
  });
  expect(bounds.bottom).toBeGreaterThan(0);
  expect(bounds.top).toBeLessThan(bounds.viewportHeight);
};

/** A link of the week above the day: a day's window, or a step of a week. */
const weekLink = (page: playwright.Page, name: string | RegExp) =>
  weekNavigation(page).getByRole('link', { name });

const windowOf = (page: playwright.Page, date: JournalDate) =>
  weekLink(page, new RegExp(`^${labelOf(date)}\\b`, 'u'));

const follow = async (page: playwright.Page, link: playwright.Locator) => {
  await link.focus();
  await page.keyboard.press('Enter');
};

const scrollY = (page: playwright.Page) => page.evaluate(() => window.scrollY);

/**
 * Scrolls the window to a place and waits for the scroll to reach the page as
 * an event, as a reader's scroll has long before they move on: the router
 * keeps a page's place only once it has seen it scrolled.
 */
const scrollWindowTo = (page: playwright.Page, top: number): Promise<void> =>
  page.evaluate(
    (place) =>
      new Promise<void>((resolve) => {
        document.addEventListener('scroll', () => resolve(), { once: true });
        window.scrollTo({ behavior: 'auto', left: 0, top: place });
      }),
    top,
  );

test('the week’s windows, its steps and Back and Forward keep the app and put focus on what was pressed or on the page', async ({
  page,
}) => {
  // Last week, from its Tuesday: the steps walk back two weeks and forward to
  // the week after today's.
  const { monday, tuesday } = weekBack(1);
  await openDay(page, tuesday);
  await expect(appShell(page)).not.toBeFocused();
  await markAppShell(page);

  // A day's window leads to its room, and is then the open day's window.
  await follow(page, windowOf(page, monday));
  await expectDay(page, monday, windowOf(page, monday));
  await expect(windowOf(page, monday)).toHaveAttribute('aria-current', 'page');
  await expect(weekNavigation(page).locator('[aria-current]')).toHaveCount(1);
  await scan(page);

  // Back and Forward were not made by the window that still has focus.
  await page.goBack();
  await expectDay(page, tuesday);
  await page.goForward();
  await expectDay(page, monday);

  // A step lands on the same weekday a week away, and focus is back on the
  // step once the new day is in place, so each further week is one press.
  const stepBack = weekLink(page, 'Previous week');
  const stepAhead = weekLink(page, 'Next week');
  await follow(page, stepBack);
  await expectDay(page, shiftJournalDate(monday, -daysPerWeek), stepBack);
  await page.keyboard.press('Enter');
  await expectDay(page, shiftJournalDate(monday, -2 * daysPerWeek), stepBack);
  await follow(page, stepAhead);
  await expectDay(page, shiftJournalDate(monday, -daysPerWeek), stepAhead);
  await page.keyboard.press('Enter');
  await expectDay(page, monday, stepAhead);

  // The steps go on through today's week into the weeks ahead, and back.
  const thisMonday = shiftJournalDate(monday, daysPerWeek);
  await page.keyboard.press('Enter');
  await expectDay(page, thisMonday, stepAhead);
  await page.keyboard.press('Enter');
  await expectDay(page, shiftJournalDate(thisMonday, daysPerWeek), stepAhead);
  await follow(page, stepBack);
  await expectDay(page, thisMonday, stepBack);
  // Today keeps its plain address.
  const today = journalToday();
  if (today !== thisMonday) {
    await follow(page, windowOf(page, today));
    await expectDay(page, today, windowOf(page, today));
  }
  await scan(page);
});

test('a step from far down a day opens the next at its top, and Back returns to the place it was left at', async ({
  page,
}) => {
  const { monday, tuesday } = weekBack(5);
  const sunday = shiftJournalDate(monday, -1);
  await openDay(page, tuesday);
  await markAppShell(page);
  // A day as long as a full evening's.
  await appShell(page).evaluate((element) => {
    (element as HTMLElement).style.minHeight = '240vh';
  });
  await page.evaluate(() =>
    window.scrollTo({
      behavior: 'auto',
      left: 0,
      top: document.documentElement.scrollHeight,
    }),
  );
  expect(await scrollY(page)).toBeGreaterThan(0);

  // The week is at the top of the day, and the arrow keys step a day from
  // anywhere on it.
  await page.keyboard.press('ArrowLeft');
  await expectDay(page, monday);
  expect(await scrollY(page)).toBe(0);
  await expectMainInViewport(page);
  await page.goBack();
  await expectDay(page, tuesday);
  await expectMainInViewport(page);
  await page.goForward();
  await expectDay(page, monday);
  await expectMainInViewport(page);

  // From a place where the landmark's top is out of sight, Back keeps the
  // place all the same: the reader left from it.
  const left = 400;
  await scrollWindowTo(page, left);
  expect(await scrollY(page)).toBe(left);
  await page.keyboard.press('ArrowLeft');
  await expectDay(page, sunday);
  expect(await scrollY(page)).toBe(0);
  await page.goBack();
  await expectDay(page, monday);
  // The router puts the place back once the day has rendered.
  await expect.poll(() => scrollY(page)).toBe(left);
  await expectMainInViewport(page);
});
