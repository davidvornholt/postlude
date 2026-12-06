import { scanWcag22AaViolations } from '@davidvornholt/a11y-testing/axe';
import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import { mountInsightsNavigation } from './insights-navigation-test-support.ts';

// The fixture opens on a day's room, and the Calendar link of a room leads to
// that day's month with the day marked.
const calendarUrl = /\/calendar\?month=2026-08&day=2026-08-25$/u;
const todayInAddress = /day=2026-08-26/u;
const currentCalendarMonth = /month=2026-08/u;
const nextCalendarMonth = /\/calendar\?month=2026-09$/u;
const streetFromAugust = /\/calendar\?month=2026-08&year=2026$/u;
const roomOfTheFixtureDay = /\/day\/2026-08-25$/u;
const writtenDay = /Wednesday, August 19, 2026, entry available/u;
const todayWindow = /Wednesday, August 26, 2026, today/u;
const fixtureDayWindow = /Tuesday, August 25, 2026, no entry/u;
const phoneWidth = 390;
const daysPerWeek = 7;
const phoneStreetRows = 3;

const openCalendar = async (page: playwright.Page): Promise<void> => {
  await mountInsightsNavigation(page);
  await page.getByRole('link', { name: 'Calendar', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'August 2026' }),
  ).toBeVisible();
};

const foot = (page: playwright.Page) =>
  page.getByRole('complementary', { name: 'Selected day' });

test('Calendar keeps the marked day and the months in browser history', async ({
  page,
}) => {
  await openCalendar(page);
  await expect(page).toHaveURL(calendarUrl);
  await expect(page.locator('main')).toBeFocused();

  await page.getByRole('link', { name: 'Next month' }).click();
  await expect(page).toHaveURL(nextCalendarMonth);
  await expect(
    page.getByRole('heading', { name: 'September 2026' }),
  ).toBeVisible();

  await page.getByRole('link', { name: 'Go to today' }).click();
  await expect(page).toHaveURL(todayInAddress);
  await expect(page).toHaveURL(currentCalendarMonth);
  await expect(page.getByRole('link', { name: todayWindow })).toHaveAttribute(
    'aria-current',
    'date',
  );
  await expect(
    foot(page).getByRole('heading', { name: 'Wednesday, August 26, 2026' }),
  ).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(nextCalendarMonth);
  await expect(
    page.getByRole('heading', { name: 'September 2026' }),
  ).toBeVisible();

  await page.goForward();
  await expect(page).toHaveURL(todayInAddress);
  await expect(
    foot(page).getByRole('heading', { name: 'Wednesday, August 26, 2026' }),
  ).toBeVisible();
});

test('A window shows its day at the foot under the pointer and under keyboard focus', async ({
  page,
}) => {
  // Without the zoom out of the room, whose picture takes the pointer while
  // it runs.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openCalendar(page);
  const marked = foot(page).getByRole('heading', {
    name: 'Tuesday, August 25, 2026',
  });
  const pointed = foot(page).getByRole('heading', {
    name: 'Wednesday, August 19, 2026',
  });
  const window = page.getByRole('link', { name: writtenDay });

  // With nothing pointed at, the foot rests on the marked day, which is the
  // one the reader came from.
  await expect(marked).toBeVisible();
  // On a screen this short the foot stays at the bottom edge and covers the
  // lower windows. The page is read from its end, where every window is clear
  // of the foot, so reaching the window scrolls nothing between the two
  // measurements.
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
    foot(page).getByText('Closed 22:10 · 42 words · Fresh'),
  ).toBeVisible();
  await expect(
    foot(page).getByText('A selected calendar memory.'),
  ).toBeVisible();
  // The foot keeps its place and its height, so no window moves under the pointer.
  expect(await foot(page).boundingBox()).toEqual(resting);

  await page.mouse.move(0, 0);
  await expect(marked).toBeVisible();

  await window.focus();
  await expect(pointed).toBeVisible();
  await page.getByRole('link', { name: 'Next month' }).focus();
  await expect(marked).toBeVisible();
});

test('A window leads into its day’s room', async ({ page }) => {
  await openCalendar(page);

  await page.getByRole('link', { name: fixtureDayWindow }).click();
  await expect(page).toHaveURL(roomOfTheFixtureDay);
});

test('The year’s street leads out of a month and back into one', async ({
  page,
}) => {
  await openCalendar(page);

  await page.getByRole('link', { name: 'The year' }).click();
  await expect(page).toHaveURL(streetFromAugust);
  await expect(
    page.getByRole('heading', { exact: true, level: 1, name: '2026' }),
  ).toBeVisible();
  await expect(page.getByText('1 of 238 days written so far')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'August 2026, 1 of 31 days written' }),
  ).toHaveAttribute('aria-current', 'date');

  await page
    .getByRole('link', { name: 'September 2026, 0 of 30 days written' })
    .click();
  await expect(page).toHaveURL(nextCalendarMonth);
  await expect(
    page.getByRole('heading', { name: 'September 2026' }),
  ).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(streetFromAugust);
  await expect(
    page.getByRole('heading', { exact: true, level: 1, name: '2026' }),
  ).toBeVisible();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`The year’s street passes WCAG 2.2 AA in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openCalendar(page);
    await page.getByRole('link', { name: 'The year' }).click();
    await expect(
      page.getByRole('heading', { exact: true, level: 1, name: '2026' }),
    ).toBeVisible();

    expect(await scanWcag22AaViolations(page)).toEqual([]);
  });
}

test('On a phone the front keeps seven windows a row and the street wraps', async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: phoneWidth });
  await openCalendar(page);
  const pageWidth = () =>
    page.evaluate(() => document.documentElement.scrollWidth);

  const firstWeek = await Promise.all(
    Array.from({ length: daysPerWeek }, (_unused, index) =>
      page
        .locator('tbody tr')
        .first()
        .getByRole('link')
        .nth(index)
        .boundingBox(),
    ),
  );
  expect(new Set(firstWeek.map((box) => box?.y)).size).toBe(1);
  expect(await pageWidth()).toBeLessThanOrEqual(phoneWidth);
  // The week numbers give their column to the windows.
  await expect(page.getByRole('rowheader')).toHaveCount(0);

  await page.getByRole('link', { name: 'The year' }).click();
  await expect(
    page.getByRole('heading', { exact: true, level: 1, name: '2026' }),
  ).toBeVisible();
  const months = await page
    .getByRole('list', { name: 'Months of 2026' })
    .getByRole('link')
    .evaluateAll((links) =>
      links.map((link) => Math.round(link.getBoundingClientRect().bottom)),
    );
  expect(new Set(months).size).toBe(phoneStreetRows);
  expect(await pageWidth()).toBeLessThanOrEqual(phoneWidth);
});

/*
 * "August 2026" and "September 2026" are names of different widths, and the
 * steps must not move with them: a reader stepping through the months keeps
 * the pointer where it is. Both widths are checked, because the heading wraps
 * differently on a phone.
 */
for (const width of [1280, phoneWidth]) {
  test(`Calendar month steps stay put across month names at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ height: 800, width });
    await openCalendar(page);

    const previous = page.getByRole('link', { name: 'Previous month' });
    const next = page.getByRole('link', { name: 'Next month' });
    const before = [await previous.boundingBox(), await next.boundingBox()];
    await next.click();
    await expect(page).toHaveURL(nextCalendarMonth);
    await expect(
      page.getByRole('heading', { name: 'September 2026' }),
    ).toBeVisible();

    expect([await previous.boundingBox(), await next.boundingBox()]).toEqual(
      before,
    );
  });
}
