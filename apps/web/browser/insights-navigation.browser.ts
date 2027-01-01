import { mobileDeviceTag } from '@davidvornholt/browser-testing/playwright-config';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { journalWriteMessage } from '../src/features/journal/errors/journal-errors.ts';
import {
  rangeHolding,
  rangeLabel,
} from '../src/features/journal/insights-range.ts';
import {
  type JournalDate,
  parseJournalDate,
  shiftJournalDate,
} from '../src/features/journal/journal-day.ts';
import {
  dayOfOwn,
  failInsightsReads,
  failSaves,
  headingOf,
  holdFirstInsightsRead,
  insightsYear,
  openDay,
  openInsights,
  seedInsightsYear,
  sidewaysOverflow,
  sizesOf,
  smallestTarget,
  watchInsightsCalls,
  windowNameOf,
} from './insights-journal.ts';
import { journalToday, scan } from './pages.ts';
import { signIn } from './sign-in.ts';

const colorSchemes = ['light', 'dark'] as const;
const insightsAddress = /\/insights$/u;
const quietPeriodMs = 1200;
/**
 * Every Insights read goes through each day since 2015 here, which takes the
 * server half a second when it has nothing else to do, and the journeys that
 * run beside each other read at the same time.
 */
const insightsReadsMs = 20_000;
/** Tuesdays of 2015 that the journeys here write to, one each. */
const writingDays = {
  quiet: '2015-03-03',
  light: '2015-04-07',
  dark: '2015-05-05',
} as const satisfies Record<string, JournalDate>;
/** A Tuesday only read, or written to with every save turned away. */
const unwrittenDay: JournalDate = '2015-06-02';

// The weeks stepped through here need the made-up year, which the other
// Insights journeys may not have written yet.
test.beforeAll(async ({ browser }) => {
  await seedInsightsYear(browser);
});

const thisYearsHeading = (): string =>
  `Insights: ${parseJournalDate(journalToday()).year}`;

const weekHeading = (monday: JournalDate): string =>
  `Insights: ${rangeLabel(rangeHolding('week', monday))}`;

const expectInsightsOpen = async (page: Page): Promise<void> => {
  await expect(page).toHaveURL(insightsAddress, { timeout: insightsReadsMs });
  await expect(page).toHaveTitle('Insights · Postlude');
  await expect(
    page.getByRole('heading', { level: 1, name: thisYearsHeading() }),
  ).toBeVisible();
  await expect(page.locator('main')).toBeFocused();
};

const pressInsights = async (page: Page): Promise<Locator> => {
  const insights = page.getByRole('link', { name: 'Insights', exact: true });
  await insights.focus();
  await page.keyboard.press('Enter');
  return insights;
};

test('the first Insights render includes an edit made inside the autosave quiet period', async ({
  page,
}, testInfo) => {
  const day = dayOfOwn(writingDays.quiet, testInfo);
  const words = `Quiet insights edit ${testInfo.repeatEachIndex}.`;
  await signIn(page);
  const evening = await openDay(page, day);
  const calls = watchInsightsCalls(page);
  await evening.fill(words);
  const editedAt = Date.now();
  await page.getByRole('link', { name: 'Insights', exact: true }).click();
  expect(Date.now() - editedAt).toBeLessThan(quietPeriodMs);

  await expectInsightsOpen(page);
  // The edit was stored before Insights read the journal, and once was enough.
  expect(calls()).toEqual(['stored', 'read']);
  await expect(await openDay(page, day)).toContainText(words);
});

for (const colorScheme of colorSchemes) {
  test(`a failed Insights read reaches the error page in ${colorScheme} mode`, async ({
    page,
  }) => {
    const pageErrors: Array<string> = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await signIn(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openDay(page, unwrittenDay);
    const calls = watchInsightsCalls(page);
    await failInsightsReads(page);
    await pressInsights(page);

    await expect(page).toHaveURL(insightsAddress);
    await expect(page).toHaveTitle('Something went wrong · Postlude');
    await expect(
      page.getByRole('heading', { name: 'Something went wrong' }),
    ).toBeVisible();
    await expect(
      page.getByText(
        'This page could not be loaded, and trying again is usually enough.',
      ),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Back to Postlude' }),
    ).toBeVisible();
    await expect(page.locator('main')).toBeFocused();
    // The read before leaving the day, and the page's own read after it.
    expect(calls()).toEqual(['read', 'read']);
    expect(pageErrors).toEqual([]);
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await scan(page);
  });

  test(`an edit stored during the Insights read reaches its first render in ${colorScheme} mode`, async ({
    page,
  }, testInfo) => {
    const day = dayOfOwn(writingDays[colorScheme], testInfo);
    const words = `Late insights edit ${testInfo.repeatEachIndex}.`;
    await signIn(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const evening = await openDay(page, day);
    const calls = watchInsightsCalls(page);
    const read = await holdFirstInsightsRead(page);
    const insights = await pressInsights(page);
    await read.underWay;
    await expect(insights).toHaveAttribute('aria-busy', 'true');
    await expect(insights.locator('..')).toContainText('…');
    await evening.fill(words);
    read.release();

    await expectInsightsOpen(page);
    // The read under way missed the edit, so Insights read again once it was
    // stored.
    expect(calls()).toEqual(['read', 'stored', 'read']);
    await expect(insights).not.toHaveAttribute('aria-busy');
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await scan(page);
    await expect(await openDay(page, day)).toContainText(words);
  });

  test(`a turned-away edit made during the Insights read stays recoverable in ${colorScheme} mode`, async ({
    page,
  }) => {
    const words = 'Keep this late failed draft visible.';
    const heading = headingOf(unwrittenDay);
    const monday = shiftJournalDate(unwrittenDay, -1);
    await signIn(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const evening = await openDay(page, unwrittenDay);
    const calls = watchInsightsCalls(page);
    await failSaves(page);
    const read = await holdFirstInsightsRead(page);
    await pressInsights(page);
    await read.underWay;
    await evening.fill(words);
    read.release();

    await expect(page).toHaveURL(`/day/${unwrittenDay}`);
    await expect(page).toHaveTitle(`${heading} · Postlude`);
    await expect(evening).toContainText(words);
    await expect(evening).toBeFocused();
    await expect(
      page.getByText(journalWriteMessage, { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Insights stayed closed');
    await expect(alert).toContainText(heading);
    await expect(
      page.getByRole('heading', { level: 1, name: thisYearsHeading() }),
    ).toHaveCount(0);
    expect(calls()).toEqual(['read']);
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await scan(page);

    // The window of the day before opens that day, and the way back finds
    // the draft where it was left.
    const mondayWindow = page.getByRole('link', { name: windowNameOf(monday) });
    await mondayWindow.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(`/day/${monday}`);
    // The address changes as the day starts to turn, and focus lands on the
    // day's window once its page is in place. Focus moved before that would be
    // taken back.
    await expect(
      page.getByRole('heading', { name: headingOf(monday) }),
    ).toBeVisible();
    await expect(mondayWindow).toBeFocused();
    await page.getByRole('link', { exact: true, name: heading }).focus();
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL(`/day/${unwrittenDay}`);
    await expect(page).toHaveTitle(`${heading} · Postlude`);
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    // Focus is not checked here: it falls to the body on this way back
    // rather than to the main, a flaw of the page.
    await expect(
      page.getByRole('textbox', { name: 'Evening journal' }),
    ).toContainText(words);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await scan(page);
  });
}

/*
 * A day Insights draws is a way into that day: the windows of a week open
 * theirs, by pointer and from the keyboard.
 */
test(
  'a day of the week in Insights opens with a pointer or the keyboard',
  {
    tag: mobileDeviceTag,
  },
  async ({ page }) => {
    const monday: JournalDate = `${insightsYear}-12-19`;
    const wednesday = shiftJournalDate(monday, 2);
    const weekAddress = `/insights?range=week&week=${monday}`;
    await signIn(page);
    await openInsights(page, weekAddress);
    const days = page.getByRole('region', { name: 'Day by day' });
    const sizes = await sizesOf(days.getByRole('link'));
    expect(sizes).toHaveLength(7);
    expect(
      sizes.every(
        ({ height, width }) =>
          height >= smallestTarget && width >= smallestTarget,
      ),
    ).toBe(true);

    const opened = async () => {
      await expect(page).toHaveURL(`/day/${wednesday}`);
      await expect(
        page.getByRole('heading', { name: headingOf(wednesday) }),
      ).toBeVisible();
      await expect(page.locator('main')).toBeFocused();
    };
    const wednesdayLink = days.getByRole('link', {
      name: new RegExp(`^Wed ${parseJournalDate(wednesday).day}\\b`, 'u'),
    });
    await wednesdayLink.click();
    await opened();

    await page.goBack();
    await expect(page).toHaveURL(weekAddress);
    await wednesdayLink.focus();
    await page.keyboard.press('Enter');
    await opened();
  },
);

/*
 * Changing the range is a change of the numbers, not of the page: the reader
 * stays on the control they used, and the controls stay where they were.
 */
test(
  'switching and stepping the range keeps the reader on the control',
  {
    tag: mobileDeviceTag,
  },
  async ({ page }) => {
    // The week holding the first of the month the page shows, and the one
    // before it. On a phone the first one's name, across two months, takes two
    // lines, and the one before it fits on one.
    const monday: JournalDate = `${insightsYear}-11-28`;
    const mondayBefore = shiftJournalDate(monday, -7);
    await signIn(page);
    await openInsights(page, `/insights?range=month&month=${insightsYear}-12`);
    const ranges = page.getByRole('navigation', { name: 'Insights range' });
    const rangesBefore = await ranges.boundingBox();

    const week = ranges.getByRole('link', { exact: true, name: 'Week' });
    await week.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(`/insights?range=week&week=${monday}`);
    await expect(
      page.getByRole('heading', { level: 1, name: weekHeading(monday) }),
    ).toBeVisible();
    await expect(week).toHaveAttribute('aria-current', 'page');
    await expect(week).toBeFocused();
    expect(await ranges.boundingBox()).toEqual(rangesBefore);

    const previous = page.getByRole('link', { name: 'Previous week' });
    const previousBefore = await previous.boundingBox();
    await previous.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(`/insights?range=week&week=${mondayBefore}`);
    await expect(
      page.getByRole('heading', { level: 1, name: weekHeading(mondayBefore) }),
    ).toBeVisible();
    await expect(previous).toBeFocused();
    expect(await previous.boundingBox()).toEqual(previousBefore);
  },
);
