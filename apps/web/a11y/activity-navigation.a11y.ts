import { expect, test } from '@playwright/test';

import { mountInsightsNavigation } from './insights-navigation-test-support.ts';

const writingDayUrl = /\/$/u;
const thisWeekUrl = /\/insights\?range=week$/u;
const previousWeekUrl = /\/insights\?range=week&week=2026-08-17$/u;
const wednesday = /Wed 26/u;

const expectWritingDay = async (
  page: Parameters<typeof mountInsightsNavigation>[0],
): Promise<void> => {
  await expect(page).toHaveURL(writingDayUrl);
  await expect(
    page.getByRole('heading', { name: 'Wednesday, August 26, 2026' }),
  ).toBeVisible();
  await expect(page.locator('main')).toBeFocused();
};

/*
 * A day Insights draws is a way into that day: the windows of a week open
 * theirs, by pointer and from the keyboard.
 */
test('a day of the week in Insights opens with a pointer or the keyboard', async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: 390 });
  await mountInsightsNavigation(page);
  await page
    .getByRole('textbox', { name: 'Evening journal' })
    .fill('Open this day from Insights.');
  await page.getByRole('link', { name: 'Insights' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Insights: 2026' }),
  ).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Insights range' })
    .getByRole('link', { exact: true, name: 'Week' })
    .click();
  await expect(page).toHaveURL(thisWeekUrl);

  const days = page.getByRole('region', { name: 'Day by day' });
  // Monday to Wednesday have begun; the rest of the week is still to come.
  await expect(days.getByRole('link')).toHaveCount(3);
  const targetSizes = await days.getByRole('link').evaluateAll((elements) =>
    elements.map((element) => {
      const { height, width } = element.getBoundingClientRect();
      return { height, width };
    }),
  );
  expect(
    targetSizes.every(({ height, width }) => height >= 24 && width >= 24),
  ).toBe(true);

  const todayLink = days.getByRole('link', { name: wednesday });
  await todayLink.click();
  await expectWritingDay(page);

  await page.goBack();
  await expect(page).toHaveURL(thisWeekUrl);
  await todayLink.focus();
  await page.keyboard.press('Enter');
  await expectWritingDay(page);
});

/*
 * Changing the range is a change of the numbers, not of the page: the reader
 * stays on the control they used, and the controls stay where they were.
 */
test('switching and stepping the range keeps the reader on the control', async ({
  page,
}) => {
  await page.setViewportSize({ height: 640, width: 390 });
  await mountInsightsNavigation(page);
  await page
    .getByRole('textbox', { name: 'Evening journal' })
    .fill('Keep Insights in place.');
  await page.getByRole('link', { name: 'Insights' }).click();
  const ranges = page.getByRole('navigation', { name: 'Insights range' });
  await expect(ranges).toBeVisible();
  const rangesBefore = await ranges.boundingBox();

  const week = ranges.getByRole('link', { exact: true, name: 'Week' });
  await week.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(thisWeekUrl);
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Insights: August 24 – 30, 2026',
    }),
  ).toBeVisible();
  await expect(week).toHaveAttribute('aria-current', 'page');
  await expect(week).toBeFocused();
  expect(await ranges.boundingBox()).toEqual(rangesBefore);

  const previous = page.getByRole('link', { name: 'Previous week' });
  const previousBefore = await previous.boundingBox();
  await previous.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(previousWeekUrl);
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Insights: August 17 – 23, 2026',
    }),
  ).toBeVisible();
  await expect(previous).toBeFocused();
  expect(await previous.boundingBox()).toEqual(previousBefore);
});
