/**
 * The journal's places: the main navigation that leads between them, and the
 * frame and reading measure every one of them keeps. These journeys only read.
 */

import { mobileDeviceTag } from '@davidvornholt/browser-testing/playwright-config';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { journalDateLabel } from '../src/features/journal/day-label.ts';
import { parseJournalDate } from '../src/features/journal/journal-day.ts';
import { journalMonthLabel } from '../src/features/journal/journal-labels.ts';
import { seedYear2017, uniqueWord, unratedDay } from './calendar-days.ts';
import {
  headingOf,
  openDay,
  weekBack,
  weekNavigation,
} from './navigation-days.ts';
import {
  expectContainedGeometry,
  expectKeyboardFocus,
  expectPageFrameGeometry,
  expectReadingMeasureGeometry,
  expectViewportBandGeometry,
  untilHydrated,
} from './navigation-frame.ts';
import { journalToday, scan } from './pages.ts';
import { signIn } from './sign-in.ts';

const colorSchemes = ['light', 'dark'] as const;
const alignmentTolerance = 1;
const placeCount = 4;
const phoneWidth = 390;
const tidiedSearch = /\/search$/u;
/** The widest a line of writing gets on a day: its row's content column. */
const writingColumnRem = 40;
// The note under what stands out, or the line that stands there when nothing does.
const standoutsNote = /A pattern here is not a cause|Nothing lies far enough/u;

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

const mainNavigation = (page: Page) =>
  page.getByRole('navigation', { name: 'Main' });

/** Watches the page's content for a frame in which it fades out. */
const sampleContentOpacity = (page: Page): Promise<void> =>
  page.locator('main').evaluate((main) => {
    main.dataset.minimumContentOpacity = '1';
    main.dataset.sampleContentOpacity = 'true';
    const sample = () => {
      const content = main.firstElementChild;
      if (content instanceof HTMLElement) {
        const opacity = Number.parseFloat(getComputedStyle(content).opacity);
        const minimum = Number.parseFloat(
          main.dataset.minimumContentOpacity ?? '1',
        );
        main.dataset.minimumContentOpacity = String(Math.min(minimum, opacity));
      }
      if (main.dataset.sampleContentOpacity === 'true') {
        requestAnimationFrame(sample);
      }
    };
    requestAnimationFrame(sample);
  });

const lowestContentOpacity = (page: Page): Promise<number> =>
  page.locator('main').evaluate(
    (main) =>
      new Promise<number>((resolve) => {
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            main.dataset.sampleContentOpacity = 'false';
            resolve(
              Number.parseFloat(main.dataset.minimumContentOpacity ?? '1'),
            );
          }),
        );
      }),
  );

/** Follows a place in the main navigation, and the page never blanks. */
const goWithoutBlanking = async (
  page: Page,
  place: string,
  heading: string,
): Promise<void> => {
  await sampleContentOpacity(page);
  await mainNavigation(page)
    .getByRole('link', { name: place, exact: true })
    .click();
  await expect(
    page.getByRole('heading', { level: 1, name: heading }),
  ).toBeVisible();
  expect(await lowestContentOpacity(page)).toBe(1);
};

/** Every place is on screen, and Insights stands on its neighbours' line. */
const expectPlacesInLine = async (page: Page): Promise<void> => {
  const navigation = mainNavigation(page);
  const links = await navigation.getByRole('link').all();
  expect(links).toHaveLength(placeCount);
  for (const link of links) {
    // Clipping by a scrolling ancestor counts against the ratio, so a place
    // scrolled out of a sideways strip is not in view.
    await expect(link).toBeInViewport({ ratio: 1 });
  }
  expect(
    await navigation.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  const insights = await navigation
    .getByRole('link', { name: 'Insights' })
    .boundingBox();
  const others = await navigation
    .getByRole('link')
    .filter({ hasNotText: 'Insights' })
    .all();
  const boxes = await Promise.all(others.map((link) => link.boundingBox()));
  const top = insights?.y ?? 0;
  const bottom = top + (insights?.height ?? 0);
  // The places wrap onto a second line on a phone, so Insights is held to
  // the places beside it, whichever line that is.
  const neighbours = boxes.filter(
    (box) => box !== null && box.y < bottom && top < box.y + box.height,
  );
  expect(neighbours.length).toBeGreaterThan(0);
  for (const box of neighbours) {
    expect(Math.abs((box?.y ?? 0) - top)).toBeLessThanOrEqual(
      alignmentTolerance,
    );
  }
};

test('the main navigation keeps every place in line and on screen, and moves between them without blanking the page', async ({
  page,
}) => {
  const { tuesday } = weekBack(12);
  const { year, month } = parseJournalDate(tuesday);
  await openDay(page, tuesday);
  await expectPlacesInLine(page);
  await page.setViewportSize({ height: 844, width: phoneWidth });
  await expectPlacesInLine(page);
  await page.setViewportSize({ height: 720, width: 1280 });

  await goWithoutBlanking(
    page,
    'Calendar',
    `${journalMonthLabel(month)} ${year}`,
  );
  await goWithoutBlanking(page, 'Today', headingOf(journalToday()));
  await expect(
    mainNavigation(page).getByRole('link', { name: 'Today', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
});

for (const colorScheme of colorSchemes) {
  test(
    `the day’s frame, room and writing column keep reading comfortable in ${colorScheme} mode`,
    {
      tag: mobileDeviceTag,
    },
    async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      const today = journalToday();
      await openDay(page, today);

      // The week stands on the wall, in the page's frame.
      const week = weekNavigation(page);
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
          Number.parseFloat(
            getComputedStyle(document.documentElement).fontSize,
          ),
      );
      expect(columnRem).toBeGreaterThan(0);
      expect(columnRem).toBeLessThanOrEqual(writingColumnRem);
      await expectKeyboardFocus(
        page,
        page.getByRole('button', { name: 'Copy day as Markdown' }),
      );
      await scan(page);
    },
  );
}

test('Insights and search keep the shared frame and the reading measure, in light and dark mode', async ({
  page,
}) => {
  await seedYear2017(page);
  await page.goto('/insights?year=2017');
  const ranges = page.getByRole('navigation', { name: 'Insights range' });
  await expect(ranges).toBeVisible();
  const nextYear = page.getByRole('link', { name: 'Next year' });
  await untilHydrated(nextYear);
  for (const colorScheme of colorSchemes) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    // The switcher sits in a column of the header's grid, inside the frame.
    await expectPageFrameGeometry(ranges.locator('xpath=../../..'));
    await expectReadingMeasureGeometry(page, page.getByText(standoutsNote));
    await expectKeyboardFocus(page, nextYear);
    await scan(page);
  }

  // The empty form says what can be found, in a line of reading measure.
  await page.goto('/search');
  const intro = page.getByText('Every evening you have written is searchable');
  await expect(intro).toBeVisible();
  await expectReadingMeasureGeometry(page, intro);

  // A search in the address opens on its answer, and the page then tidies
  // the address. That is no move of the reader's, so focus stays where the
  // load left it.
  await page.goto(`/search?q=${uniqueWord}`);
  await expect(page).toHaveURL(tidiedSearch);
  const answer = page.getByRole('link', { name: journalDateLabel(unratedDay) });
  await expect(answer).toBeVisible();
  expect(
    await page.evaluate(() => document.activeElement === document.body),
  ).toBe(true);
  const heading = page.getByRole('heading', { name: 'Search', exact: true });
  const searchbox = page.getByRole('searchbox', { name: 'Words to find' });
  const form = searchbox.locator('xpath=ancestor::form');
  for (const colorScheme of colorSchemes) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await expectPageFrameGeometry(heading.locator('..'));
    await expectReadingMeasureGeometry(page, form);
    await expectContainedGeometry(searchbox, form);
    await expectKeyboardFocus(page, searchbox);
    await scan(page);
  }
});
