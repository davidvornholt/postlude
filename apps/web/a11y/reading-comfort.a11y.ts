import { mobileDeviceTag } from '@davidvornholt/a11y-testing/playwright-config';
import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import { mountDayPage, scan } from './day-page-test-support.ts';
import {
  insightsFixtureConfigs,
  mountInsightsPage,
  scanInsights,
} from './insights-page-test-support.ts';
import {
  expectContainedGeometry,
  expectPageFrameGeometry,
  expectReadingMeasureGeometry,
  expectViewportBandGeometry,
} from './reading-comfort-test-support.ts';
import { mountSearchPage, scanSearch } from './search-page-test-support.ts';

const colorSchemes = ['light', 'dark'] as const;
/** The widest a line of writing gets on a day: its row's content column. */
const writingColumnRem = 40;
// The note under what stands out, or the line that stands there when nothing does.
const standoutsNote = /A pattern here is not a cause|Nothing lies far enough/u;

const expectKeyboardFocus = async (
  page: playwright.Page,
  control: playwright.Locator,
) => {
  await control.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(control).toBeFocused();
  const focus = await control.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      style: style.outlineStyle,
      width: Number.parseFloat(style.outlineWidth),
    };
  });
  expect(focus.style).not.toBe('none');
  expect(focus.width).toBeGreaterThanOrEqual(2);
};

for (const colorScheme of colorSchemes) {
  test(`the day’s frame, room and writing column preserve reading comfort in ${colorScheme} mode`, {
    tag: mobileDeviceTag,
  }, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await mountDayPage(page, ['stored']);

    // The week stands on the wall, in the page's frame.
    const week = page.getByRole('navigation', { name: 'Week 35' });
    await expectPageFrameGeometry(week.locator('..'));
    // Under it the room runs from edge to edge, on a ground of its own.
    const room = page.locator('[data-day-room]');
    await expectViewportBandGeometry(room);
    const grounds = await room.evaluate((element) => ({
      room: getComputedStyle(element).backgroundColor,
      wall: getComputedStyle(document.body).backgroundColor,
    }));
    expect(grounds.room).not.toBe(grounds.wall);

    // The rows stand in the frame too, and the writing keeps to a column a
    // line reads well in, inside the screen.
    const date = page.getByRole('heading', { level: 1 });
    await expectPageFrameGeometry(date.locator('xpath=ancestor::header/div'));
    const evening = page.getByRole('textbox', { name: 'Evening journal' });
    await expectContainedGeometry(evening, room);
    const columnRem = await evening.evaluate(
      (element) =>
        element.getBoundingClientRect().width /
        Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
    );
    expect(columnRem).toBeGreaterThan(0);
    expect(columnRem).toBeLessThanOrEqual(writingColumnRem);
    await expectKeyboardFocus(
      page,
      page.getByRole('link', { name: 'August in the calendar' }),
    );
    await scan(page);
  });

  test(`Insights keeps the shared frame and reading measure in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await mountInsightsPage(page, insightsFixtureConfigs.year);
    const ranges = page.getByRole('navigation', { name: 'Insights range' });
    await expect(ranges).toBeVisible();
    // The switcher sits in a column of the header's grid, inside the frame.
    await expectPageFrameGeometry(ranges.locator('xpath=../../..'));
    await expectReadingMeasureGeometry(page, page.getByText(standoutsNote));
    await expectKeyboardFocus(
      page,
      page.getByRole('link', { name: 'Previous year' }),
    );
    await scanInsights(page);
  });

  test(`search keeps the shared frame and reading measure in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await mountSearchPage(page, 'populated');
    const heading = page.getByRole('heading', { name: 'Search' });
    const searchbox = page.getByRole('searchbox', { name: 'Words to find' });
    const form = searchbox.locator('xpath=ancestor::form');
    await expect(heading).toBeVisible();
    await expectPageFrameGeometry(heading.locator('..'));
    await expectReadingMeasureGeometry(
      page,
      page.getByText('Every evening you have written is searchable'),
    );
    await expectReadingMeasureGeometry(page, form);
    await expectContainedGeometry(searchbox, form);
    await expectKeyboardFocus(page, searchbox);
    await scanSearch(page);
  });
}
