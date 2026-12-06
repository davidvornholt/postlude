/**
 * The ways from a day to other days: the week above it, whose windows lead to
 * its days and whose ends step a week, and the month's name under the date,
 * which leads back to the calendar.
 */

import { expect, test } from '@playwright/test';

import { buildDayPageFixture } from './day-page-fixture-build.ts';
import { fixtureConfig, mountFixture } from './day-page-mount.ts';
import {
  mountDatedDayPage,
  mountDayPage,
  mountUnhydratedDayPage,
  scan,
} from './day-page-test-support.ts';

const colorSchemes = ['light', 'dark'] as const;

type Page = Parameters<typeof scan>[0];

const week = (page: Page) => page.getByRole('navigation', { name: 'Week 35' });

for (const colorScheme of colorSchemes) {
  test(`the week above today names its days and marks the open one in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await mountDayPage(page, ['stored']);
    const floor = week(page);

    // A window's name starts with the label under it and goes on with what
    // its light shows.
    await expect(
      floor.getByRole('link', { name: 'Mon 24, August 2026, nothing written' }),
    ).toHaveAttribute('href', '/day/2026-08-24');
    await expect(
      floor.getByRole('link', { name: 'Tue 25, August 2026, nothing written' }),
    ).toHaveAttribute('href', '/day/2026-08-25');
    const todayWindow = floor.getByRole('link', {
      name: 'Wed 26 · Today, August 2026, nothing written',
    });
    await expect(todayWindow).toHaveAttribute('href', '/');
    await expect(todayWindow).toHaveAttribute('aria-current', 'page');
    await expect(floor.locator('[aria-current]')).toHaveCount(1);
    // The days ahead are shown and lead nowhere.
    await expect(floor.getByText('Thu 27')).toBeVisible();
    await expect(floor.getByRole('link')).toHaveCount(5);
    // A week back is one press; today's week has none ahead of it.
    await expect(
      floor.getByRole('link', { name: 'Previous week' }),
    ).toHaveAttribute('href', '/day/2026-08-19');
    const ahead = floor.getByRole('link', { name: 'Next week' });
    await expect(ahead).toHaveAttribute('aria-disabled', 'true');
    await expect(ahead).not.toHaveAttribute('href');
    await scan(page);
  });

  test(`a day before today keeps the exact destinations around it in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await mountDatedDayPage(page);
    const floor = week(page);

    await expect(
      floor.getByRole('link', { name: 'Mon 24, August 2026, nothing written' }),
    ).toHaveAttribute('href', '/day/2026-08-24');
    await expect(
      floor.getByRole('link', { name: 'Tue 25, August 2026, nothing written' }),
    ).toHaveAttribute('href', '/day/2026-08-25');
    // Today keeps its plain address.
    await expect(
      floor.getByRole('link', { name: 'Wed 26 · Today, August 2026' }),
    ).toHaveAttribute('href', '/');
    await expect(
      floor.getByRole('link', { name: 'Previous week' }),
    ).toHaveAttribute('href', '/day/2026-08-18');
    await expect(
      floor.getByRole('link', { name: 'Next week' }),
    ).toHaveAttribute('aria-disabled', 'true');
    // The month's name leads back to the month, with this day marked in it.
    await expect(
      page.getByRole('link', { name: 'August in the calendar' }),
    ).toHaveAttribute('href', '/calendar?month=2026-08&day=2026-08-25');
    await scan(page);
  });
}

test('on a phone the week keeps to the screen and still names today', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await mountDayPage(page, ['stored']);
  const floor = week(page);

  // The label has no room to show "Today" here, and the name still says it.
  const todayWindow = floor.getByRole('link', {
    name: 'Wed 26 · Today, August 2026, nothing written',
  });
  await expect(todayWindow).toHaveAttribute('aria-current', 'page');
  await expect(todayWindow.getByText('· Today')).toHaveCSS('font-size', '0px');
  // Seven days and two steps share the width, and no day's place runs into
  // the next one. How wide the words under a window are depends on the face,
  // which the fixtures do not carry, so the places are measured here.
  const places = await floor.getByRole('listitem').evaluateAll((items) =>
    items.map((item) => {
      const { left, right } = item.getBoundingClientRect();
      return { left, right };
    }),
  );
  expect(places).toHaveLength(7);
  const gaps = places
    .slice(1)
    .map((place, index) => place.left - (places[index]?.right ?? 0));
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(0);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await scan(page);
});

test('the open day’s window says what is on the page as it is written', async ({
  page,
}) => {
  await mountDayPage(page, ['stored']);
  const evening = page.getByRole('textbox', { name: 'Evening journal' });
  await evening.focus();
  await page.keyboard.type('Three short words');

  await expect(
    week(page).getByRole('link', {
      name: 'Wed 26 · Today, August 2026, 3 words',
    }),
  ).toHaveAttribute('aria-current', 'page');
});

test('Escape leads back to the month, except where it already means something', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountDayPage(page, ['stored']);
  const back = page.getByRole('link', { name: 'August in the calendar' });
  await expect(back).toHaveAttribute('aria-keyshortcuts', 'Escape');

  // In the writing, Escape is the editor's.
  const evening = page.getByRole('textbox', { name: 'Evening journal' });
  await evening.focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-route', '/');

  await back.focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-route', '/calendar');
});

test('before the page hydrates the week and the month are plain links', async ({
  page,
}) => {
  await mountUnhydratedDayPage(page);

  await expect(
    page.getByRole('link', { name: 'August in the calendar' }),
  ).toHaveAttribute('href', '/calendar?month=2026-08&day=2026-08-26');
  await expect(
    week(page).getByRole('link', {
      name: 'Tue 25, August 2026, nothing written',
    }),
  ).toHaveAttribute('href', '/day/2026-08-25');
  await scan(page);
});

/*
 * The title is the weekday, a break, and the day. A day of this year keeps the
 * full size on every screen. A day of another year adds the year to its line,
 * and the type then gives way to the column so that the longest such line
 * still fits it: the size is at most the column's width over 8.6, a little
 * more than "September 30, 2025" measures in ems in the title's face. The
 * fixtures carry no web fonts, so the rule is checked here and not the width
 * of the words.
 */
const titleLayout = (page: Page) =>
  page.evaluate(() => {
    const title = document.querySelector('h1');
    const [weekday, calendarDate] = title?.children ?? [];
    if (
      title === null ||
      title === undefined ||
      weekday === undefined ||
      calendarDate === undefined
    ) {
      return;
    }
    const style = getComputedStyle(title);
    const box = title.getBoundingClientRect();
    return {
      column: box.width,
      lines: Math.round(box.height / Number.parseFloat(style.lineHeight)),
      size: Number.parseFloat(style.fontSize),
      weekdayAlone:
        weekday.getBoundingClientRect().bottom <=
        calendarDate.getBoundingClientRect().top + 1,
    };
  });

const widths = [2000, 1280, 1024, 768, 767, 430, 390, 375, 320];
const fullSize = 64;
const phoneSize = 44;
const phoneEnd = 768;
const longestLineEms = 8.6;

test('the date breaks after the weekday and nowhere else, at full size on every screen', async ({
  page,
}) => {
  await mountDayPage(page, ['stored']);
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    expect(await titleLayout(page), `at ${width}px`).toMatchObject({
      lines: 2,
      size: width < phoneEnd ? phoneSize : fullSize,
      weekdayAlone: true,
    });
  }
});

const otherYearConfig = fixtureConfig(['stored'], '', '2025-09-30');
const otherYearAssets = await buildDayPageFixture(otherYearConfig);

test('a day of another year keeps its year on the date’s line, in type that gives way to the column', async ({
  page,
}) => {
  await mountFixture(page, otherYearConfig, otherYearAssets);
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Tuesday, September 30, 2025',
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'September 2025 in the calendar' }),
  ).toHaveAttribute('href', '/calendar?month=2025-09&day=2025-09-30');
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    const layout = await titleLayout(page);
    expect(layout, `at ${width}px`).toMatchObject({
      lines: 2,
      weekdayAlone: true,
    });
    expect(layout?.size, `at ${width}px`).toBeCloseTo(
      Math.min(
        width < phoneEnd ? phoneSize : fullSize,
        (layout?.column ?? 0) / longestLineEms,
      ),
      1,
    );
  }
  await scan(page);
});
