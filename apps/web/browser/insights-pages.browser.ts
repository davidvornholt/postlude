import { mobileDeviceTag } from '@davidvornholt/browser-testing/playwright-config';
import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  journalDateWeekday,
  parseJournalDate,
} from '../src/features/journal/journal-day.ts';
import {
  emptyYear,
  insightsYear,
  openEveryQuestion,
  openInsights,
  question,
  seedInsightsYear,
  sidewaysOverflow,
  sizesOf,
  smallestTarget,
} from './insights-journal.ts';
import { journalToday, scan } from './pages.ts';
import { signIn } from './sign-in.ts';

const colorSchemes = ['light', 'dark'] as const;
const yearAddress = `/insights?year=${insightsYear}`;
const monthAddress = `/insights?range=month&month=${insightsYear}-12`;
const weekAddress = `/insights?range=week&week=${insightsYear}-12-19`;
const yearDay = new RegExp(`^/day/${insightsYear}-\\d{2}-\\d{2}$`, 'u');
const yearLead = new RegExp(
  `^In ${insightsYear} you wrote on \\d+ of 366 days`,
  'u',
);
const someName = /\S/u;
const closeTimes = /^Close times between /u;
const previousStep = /^Previous /u;
const nextStep = /^Next /u;
const daysPerWeek = 7;

const dayLinks = (page: playwright.Page): playwright.Locator =>
  page.getByRole('region', { name: 'Day by day' }).getByRole('link');

const dayWindows = (page: playwright.Page): playwright.Locator =>
  page.getByRole('region', { name: 'Day by day' }).getByRole('listitem');

const hrefOf = (link: playwright.Locator): Promise<string> =>
  link.evaluate(
    (element) => new URL((element as HTMLAnchorElement).href).pathname,
  );

test.beforeAll(async ({ browser }) => {
  await seedInsightsYear(browser);
});

for (const colorScheme of colorSchemes) {
  test(`a year from its questions closed to every one open in ${colorScheme} mode`, async ({
    page,
  }) => {
    await signIn(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openInsights(page, yearAddress);
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: `Insights: ${insightsYear}`,
      }),
    ).toBeVisible();
    await expect(page.getByText(yearLead)).toBeVisible();
    await expect(
      page
        .getByRole('region', { name: 'What stands out' })
        .locator('> ul > li')
        .first(),
    ).toBeVisible();
    await scan(page);

    // A question opens in place and closes again from the keyboard.
    const night = question(page, 'When does the light go out?');
    await expect(night.button).toHaveAttribute('aria-expanded', 'false');
    await expect(night.panel).toHaveCount(0);
    await night.button.focus();
    await page.keyboard.press('Enter');
    await expect(night.button).toHaveAttribute('aria-expanded', 'true');
    await expect(
      night.panel.getByRole('heading', { name: 'The night' }),
    ).toBeVisible();
    // The night is a picture, and says in words what it shows.
    await expect(night.panel.getByRole('img')).toHaveAccessibleName(closeTimes);
    await expect(night.button).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(night.button).toHaveAttribute('aria-expanded', 'false');
    await expect(night.panel).toHaveCount(0);

    await openEveryQuestion(page);
    // A day a finding names is a link to that day.
    const runs = question(page, 'How long were the runs and the gaps?');
    const named = runs.panel.getByRole('link');
    await expect(named.first()).toHaveAccessibleName(someName);
    expect(await hrefOf(named.first())).toMatch(yearDay);
    await scan(page);
  });

  test(`a month and a week of the year with every question open in ${colorScheme} mode`, async ({
    page,
  }) => {
    await signIn(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openInsights(page, monthAddress);
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: `Insights: December ${insightsYear}`,
      }),
    ).toBeVisible();
    // A window a day, each named by its date and opening it.
    await expect(dayWindows(page)).toHaveCount(31);
    await expect(dayLinks(page)).toHaveCount(31);
    const december1 = page
      .getByRole('region', { name: 'Day by day' })
      .getByRole('link', { name: `Thursday, December 1, ${insightsYear}` });
    expect(await hrefOf(december1)).toBe(`/day/${insightsYear}-12-01`);
    await openEveryQuestion(page);
    await scan(page);

    await openInsights(page, weekAddress);
    // A week past shows its seven days, all of them begun.
    await expect(dayWindows(page)).toHaveCount(daysPerWeek);
    await expect(dayLinks(page)).toHaveCount(daysPerWeek);
    await openEveryQuestion(page);
    await scan(page);
  });

  test(`all time with every question open, and a year with nothing written, in ${colorScheme} mode`, async ({
    page,
  }) => {
    await signIn(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openInsights(page, '/insights?range=all');
    await openEveryQuestion(page);
    await scan(page);

    await openInsights(page, `/insights?year=${emptyYear}`);
    await expect(
      page.getByText('Nothing was written that year.'),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'What stands out' }),
    ).toHaveCount(0);
    await expect(page.locator('button[aria-expanded]')).toHaveCount(0);
    await scan(page);
  });
}

test('every range fits a phone with every question open, its days a finger apart', {
  tag: mobileDeviceTag,
}, async ({ page }) => {
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openInsights(page, yearAddress);
  await openEveryQuestion(page);
  expect(await sidewaysOverflow(page)).toBe(0);
  // Every day a finding names is large enough to press.
  const named = question(
    page,
    'How long were the runs and the gaps?',
  ).panel.getByRole('link');
  const sizes = await sizesOf(named);
  expect(sizes.length).toBeGreaterThan(1);
  expect(
    sizes.every(
      ({ height, width }) =>
        height >= smallestTarget && width >= smallestTarget,
    ),
  ).toBe(true);

  await openInsights(page, '/insights?range=all');
  await openEveryQuestion(page);
  expect(await sidewaysOverflow(page)).toBe(0);

  await openInsights(page, monthAddress);
  await openEveryQuestion(page);
  expect(await sidewaysOverflow(page)).toBe(0);
  // The windows stand in lines, so that from one to the next is a finger's
  // width.
  const lefts = await dayLinks(page).evaluateAll((links) =>
    links.map((link) => link.getBoundingClientRect().left),
  );
  const [firstLeft = 0, secondLeft = 0] = lefts;
  expect(secondLeft - firstLeft).toBeGreaterThanOrEqual(smallestTarget);

  await openInsights(page, weekAddress);
  await openEveryQuestion(page);
  expect(await sidewaysOverflow(page)).toBe(0);
});

/*
 * The windows light up when the page opens. Nothing moves for a reader who
 * asked for less motion: the pictures are simply there.
 */
test('the windows light up on arrival, and stand still under reduced motion', async ({
  page,
}) => {
  const animations = () =>
    page
      .locator('[data-finding-light]')
      .evaluateAll((windows) =>
        windows
          .slice(0, 40)
          .map((element) => getComputedStyle(element).animationName),
      );
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openInsights(page, yearAddress);
  const moving = await animations();
  expect(moving.length).toBeGreaterThan(0);
  expect(moving.every((name) => name !== 'none')).toBe(true);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openInsights(page, yearAddress);
  const still = await animations();
  expect(still.length).toBeGreaterThan(0);
  expect(still.every((name) => name === 'none')).toBe(true);
});

const boxOf = async (locator: playwright.Locator) => {
  const bounds = await locator.boundingBox();
  if (bounds === null) {
    throw new Error('A range control is not on the page.');
  }
  return bounds;
};

const controlPositions = async (page: playwright.Page) => {
  const switcher = await boxOf(
    page.getByRole('navigation', { name: 'Insights range' }),
  );
  const title = await boxOf(page.getByRole('heading', { level: 1 }));
  return {
    switcher: { x: switcher.x, y: switcher.y, width: switcher.width },
    // The arrow that steps back, and the one that steps on or its empty place.
    previous: await boxOf(page.getByRole('link', { name: previousStep })),
    next: await boxOf(page.getByRole('link', { name: nextStep })),
    title: { x: title.x, y: title.y },
  };
};

/*
 * Only the ranges that hold today are read here, and only for their shape,
 * since what is written in them belongs to the other journeys.
 */
test('the ranges that hold today: begun days open, a step past today dimmed, and the controls in place', async ({
  page,
}) => {
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openInsights(page, '/insights?range=week');
  // The days of this week up to today have begun and open; the rest wait.
  const begun =
    ((journalDateWeekday(journalToday()) + daysPerWeek - 1) % daysPerWeek) + 1;
  await expect(dayWindows(page)).toHaveCount(daysPerWeek);
  await expect(dayLinks(page)).toHaveCount(begun);
  const week = await controlPositions(page);

  // The controls stay where the hand left them, whatever the range's name.
  for (const address of ['/insights?range=month', '/insights', yearAddress]) {
    await openInsights(page, address);
    expect(await controlPositions(page), address).toEqual(week);
  }

  // A step past today keeps its place beside the one that can be taken,
  // dimmed and marked unavailable, and the keyboard passes over it.
  await openInsights(page, '/insights');
  const { year } = parseJournalDate(journalToday());
  await expect(
    page.getByRole('heading', { level: 1, name: `Insights: ${year}` }),
  ).toBeVisible();
  const previous = page.getByRole('link', { name: 'Previous year' });
  const next = page.getByRole('link', { name: 'Next year' });
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await expect(next).not.toHaveAttribute('href');
  await expect(previous).not.toHaveAttribute('aria-disabled');
  const colour = (link: playwright.Locator) =>
    link.evaluate((element) => getComputedStyle(element).color);
  expect(await colour(next)).not.toBe(await colour(previous));
  await previous.focus();
  await page.keyboard.press('Tab');
  await expect(next).not.toBeFocused();
});
