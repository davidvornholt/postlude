import { mobileDeviceTag } from '@davidvornholt/a11y-testing/playwright-config';
import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  insightsFixtureConfigs,
  mountInsightsPage,
  openEveryQuestion,
  scanInsights,
} from './insights-page-test-support.ts';

// Each fixture bundles the page's dependency graph on a cold worker.
const fixtureBuildTimeout = 60_000;
test.setTimeout(fixtureBuildTimeout);

const colorSchemes = ['light', 'dark'] as const;
const phone = { width: 390, height: 844 } as const;
const dayAddress = /\/day\/\d{4}-\d{2}-\d{2}$/u;
const someName = /\S/u;
const mondayOfTheWeek = /Mon 26/u;
const mondaysWords = /730 words/u;
const closeTimes = /^Close times between /u;
const previousStep = /^Previous /u;
const nextStep = /^Next /u;
const smallestTarget = 24;

const question = (page: playwright.Page, name: string) => ({
  button: page.getByRole('button', { name }),
  panel: page.getByRole('region', { name }),
});

for (const colorScheme of colorSchemes) {
  test(`an empty journal says so and passes WCAG 2.2 AA in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await mountInsightsPage(page, insightsFixtureConfigs.empty);
    await expect(
      page.getByText('Nothing written yet. Insights fill in as the days do.'),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'What stands out' }),
    ).toHaveCount(0);
    await expect(page.locator('button[aria-expanded]')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Download the journal' }),
    ).toHaveCount(0);
    await scanInsights(page);
  });

  test(`a year passes WCAG 2.2 AA with every question open in ${colorScheme} mode`, {
    tag: mobileDeviceTag,
  }, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await mountInsightsPage(page, insightsFixtureConfigs.year);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Insights: 2026' }),
    ).toBeVisible();
    await expect(
      page
        .getByRole('region', { name: 'What stands out' })
        .locator('> ul > li'),
    ).toHaveCount(3);
    await scanInsights(page);
    await openEveryQuestion(page);
    await scanInsights(page);
  });

  for (const name of ['allTime', 'month', 'week'] as const) {
    test(`${name} passes WCAG 2.2 AA with every question open in ${colorScheme} mode`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await mountInsightsPage(page, insightsFixtureConfigs[name]);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await openEveryQuestion(page);
      await scanInsights(page);
    });
  }
}

test('a question opens in place and closes again from the keyboard', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountInsightsPage(page, insightsFixtureConfigs.year);
  const { button, panel } = question(page, 'When does the light go out?');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).toHaveCount(0);

  await button.focus();
  await page.keyboard.press('Enter');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(panel.getByRole('heading', { name: 'The night' })).toBeVisible();
  // The night is a picture, and says in words what it shows.
  await expect(panel.getByRole('img')).toHaveAccessibleName(closeTimes);
  await expect(button).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).toHaveCount(0);
});

test('a day a finding names is a link to that day, large enough to press', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountInsightsPage(page, insightsFixtureConfigs.year);
  const { button, panel } = question(
    page,
    'How long were the runs and the gaps?',
  );
  await button.click();
  const days = panel.getByRole('link');
  await expect(days.first()).toHaveAttribute('href', dayAddress);
  await expect(days.first()).toHaveAccessibleName(someName);
  const sizes = await days.evaluateAll((links) =>
    links.map((link) => {
      const { height, width } = link.getBoundingClientRect();
      return { height, width };
    }),
  );
  expect(sizes.length).toBeGreaterThan(1);
  expect(
    sizes.every(
      ({ height, width }) =>
        height >= smallestTarget && width >= smallestTarget,
    ),
  ).toBe(true);
});

test('a week shows its seven days, and the ones that have begun open', async ({
  page,
}) => {
  await mountInsightsPage(page, insightsFixtureConfigs.week);
  const days = page.getByRole('region', { name: 'Day by day' });
  await expect(days.getByRole('listitem')).toHaveCount(7);
  await expect(days.getByRole('link')).toHaveCount(5);
  const monday = days.getByRole('link', { name: mondayOfTheWeek });
  await expect(monday).toHaveAccessibleName(mondaysWords);
  await expect(monday).toHaveAttribute('href', dayAddress);
});

test('a month shows a window a day, each begun day named by its date', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await mountInsightsPage(page, insightsFixtureConfigs.month);
  const days = page.getByRole('region', { name: 'Day by day' });
  await expect(days.getByRole('listitem')).toHaveCount(31);
  await expect(days.getByRole('link')).toHaveCount(30);
  await expect(
    days.getByRole('link', { name: 'Thursday, October 1, 2026' }),
  ).toHaveAttribute('href', dayAddress);
  // On a phone the windows stand in three lines, so that from one to the
  // next is a finger's width.
  const lefts = await days
    .getByRole('link')
    .evaluateAll((links) =>
      links.map((link) => link.getBoundingClientRect().left),
    );
  const [first, second] = lefts;
  expect((second ?? 0) - (first ?? 0)).toBeGreaterThanOrEqual(smallestTarget);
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
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await mountInsightsPage(page, insightsFixtureConfigs.year);
  const moving = await animations();
  expect(moving.length).toBeGreaterThan(0);
  expect(moving.every((name) => name !== 'none')).toBe(true);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountInsightsPage(page, insightsFixtureConfigs.year);
  const still = await animations();
  expect(still.length).toBeGreaterThan(0);
  expect(still.every((name) => name === 'none')).toBe(true);
});

/*
 * A step past today keeps its place beside the one that can be taken, dimmed
 * and marked unavailable, and the keyboard passes over it.
 */
test('a step that cannot be taken stays in place, dimmed and out of the tab order', async ({
  page,
}) => {
  await mountInsightsPage(page, insightsFixtureConfigs.year);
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

const sidewaysOverflow = (page: playwright.Page): Promise<number> =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

for (const name of ['year', 'allTime', 'month', 'week'] as const) {
  test(`${name} fits a phone with every question open`, async ({ page }) => {
    await page.setViewportSize(phone);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mountInsightsPage(page, insightsFixtureConfigs[name]);
    await openEveryQuestion(page);
    expect(await sidewaysOverflow(page)).toBe(0);
  });
}

const controlPositions = async (page: playwright.Page) => {
  const box = async (locator: playwright.Locator) => {
    const bounds = await locator.boundingBox();
    if (bounds === null) {
      throw new Error('A range control is not on the page.');
    }
    return bounds;
  };
  const switcher = await box(
    page.getByRole('navigation', { name: 'Insights range' }),
  );
  const title = await box(page.getByRole('heading', { level: 1 }));
  return {
    switcher: { x: switcher.x, y: switcher.y, width: switcher.width },
    // The arrow that steps back, and the one that steps on or its empty place.
    previous: await box(page.getByRole('link', { name: previousStep })),
    next: await box(page.getByRole('link', { name: nextStep })),
    title: { x: title.x, y: title.y },
  };
};

/*
 * The controls stay where the hand left them: changing the range must not
 * move the switcher or the step arrows, whatever the length of the range's
 * name. The shifting buttons were what made the old Review tab tiring.
 */
test('the switcher and the step arrows hold their place from one range to another', async ({
  page,
}) => {
  await mountInsightsPage(page, insightsFixtureConfigs.week);
  const week = await controlPositions(page);
  for (const name of ['month', 'year', 'pastYear'] as const) {
    await mountInsightsPage(page, insightsFixtureConfigs[name]);
    expect(await controlPositions(page)).toEqual(week);
  }
});
