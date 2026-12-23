/**
 * The ways from a day to other days: the week above it, whose windows lead to
 * its days and whose ends step a week, and "Calendar" in the bar, which leads
 * back to the day's month. Nothing here writes, so the windows of
 * today's week and of the week it reads say "nothing written".
 */

import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import { shiftJournalDate } from '../src/features/journal/journal-day.ts';
import {
  calendarLink,
  headingOf,
  mondayOf as mondayFirst,
  monthOf,
  openDay,
  pathOf,
  weekBack,
  weekNavigation,
  windowNameOf,
} from './navigation-days.ts';
import { scrollsSideways } from './navigation-frame.ts';
import { journalToday, scan } from './pages.ts';
import { signIn } from './sign-in.ts';

const colorSchemes = ['light', 'dark'] as const;
const daysPerWeek = 7;
const nothingWritten = 'nothing written';
/** A read-only day of the week two weeks back. */
const { tuesday: pastDay } = weekBack(2);

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test('the week above today names its days, marks today and steps a week either way, in light and dark mode', async ({
  page,
}) => {
  const today = journalToday();
  const monday = mondayFirst(today);
  const daysSoFar = Array.from(
    { length: daysOfWeekSoFar(today, monday) },
    (_, index) => shiftJournalDate(monday, index),
  );
  const daysAhead = Array.from(
    { length: daysPerWeek - daysSoFar.length },
    (_, index) => shiftJournalDate(today, index + 1),
  );
  await openDay(page, today);
  const week = weekNavigation(page);
  for (const colorScheme of colorSchemes) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    // A window's name starts with the label under it and goes on with what
    // its light shows.
    for (const date of daysSoFar.slice(0, -1)) {
      await expect(
        week.getByRole('link', { name: windowNameOf(date, nothingWritten) }),
      ).toHaveAttribute('href', pathOf(date));
    }
    const todayWindow = week.getByRole('link', {
      name: new RegExp(`^${windowNameOf(today)}`, 'u'),
    });
    await expect(todayWindow).toHaveAttribute('href', '/');
    await expect(todayWindow).toHaveAttribute('aria-current', 'page');
    await expect(week.locator('[aria-current]')).toHaveCount(1);
    // The days ahead can be written too, so their windows lead there. The
    // other two links are the steps.
    for (const date of daysAhead) {
      await expect(
        week.getByRole('link', { name: windowNameOf(date, 'not begun yet') }),
      ).toHaveAttribute('href', pathOf(date));
    }
    await expect(week.getByRole('link')).toHaveCount(daysPerWeek + 2);
    // A week back is one press, and so is a week on.
    await expect(
      week.getByRole('link', { name: 'Previous week' }),
    ).toHaveAttribute('href', pathOf(shiftJournalDate(today, -daysPerWeek)));
    await expect(week.getByRole('link', { name: 'Next week' })).toHaveAttribute(
      'href',
      pathOf(shiftJournalDate(today, daysPerWeek)),
    );
    await scan(page);
  }
});

test('a day before today keeps the exact destinations around it, in light and dark mode', async ({
  page,
}) => {
  await openDay(page, pastDay);
  const week = weekNavigation(page);
  for (const colorScheme of colorSchemes) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const offset of [-1, 0, 1]) {
      const date = shiftJournalDate(pastDay, offset);
      await expect(
        week.getByRole('link', { name: windowNameOf(date, nothingWritten) }),
      ).toHaveAttribute('href', pathOf(date));
    }
    await expect(
      week.getByRole('link', { name: 'Previous week' }),
    ).toHaveAttribute('href', pathOf(shiftJournalDate(pastDay, -daysPerWeek)));
    await expect(week.getByRole('link', { name: 'Next week' })).toHaveAttribute(
      'href',
      pathOf(shiftJournalDate(pastDay, daysPerWeek)),
    );
    // The calendar opens on the day's month, with this day marked in it.
    await expect(calendarLink(page)).toHaveAttribute(
      'href',
      `/calendar?month=${monthOf(pastDay)}&day=${pastDay}`,
    );
    await scan(page);
  }
});

test('on a phone the week keeps to the screen, still names today and opens a day that has not begun', async ({
  page,
}) => {
  const today = journalToday();
  await page.setViewportSize({ width: 320, height: 720 });
  await openDay(page, today);
  const week = weekNavigation(page);

  // The label has no room to show "Today" here, and the name still says it.
  const todayWindow = week.getByRole('link', {
    name: new RegExp(`^${windowNameOf(today)}`, 'u'),
  });
  await expect(todayWindow).toHaveAttribute('aria-current', 'page');
  await expect(todayWindow.getByText('· Today')).toHaveCSS('font-size', '0px');
  // Seven days and two steps share the width, and no day's place runs into
  // the next one.
  const places = await week.getByRole('listitem').evaluateAll((items) =>
    items.map((item) => {
      const { left, right } = item.getBoundingClientRect();
      return { left, right };
    }),
  );
  expect(places).toHaveLength(daysPerWeek);
  const gaps = places
    .slice(1)
    .map((place, index) => place.left - (places[index]?.right ?? 0));
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(0);
  expect(await scrollsSideways(page)).toBe(false);
  await scan(page);

  // The way to tomorrow on a Sunday: a week on, then a day of that week.
  const weekOn = shiftJournalDate(today, daysPerWeek);
  const nextMonday = mondayFirst(weekOn);
  const dayAhead =
    weekOn === nextMonday ? shiftJournalDate(nextMonday, 1) : nextMonday;
  await week.getByRole('link', { name: 'Next week' }).click();
  await expect(page).toHaveURL(pathOf(weekOn));
  await week
    .getByRole('link', { name: windowNameOf(dayAhead, 'not begun yet') })
    .click();
  await expect(page).toHaveURL(pathOf(dayAhead));
  await expect(
    page.getByRole('heading', { level: 1, name: headingOf(dayAhead) }),
  ).toBeVisible();
  await scan(page);
});

test('before the page hydrates the week and the calendar are plain links', async ({
  page,
}) => {
  // The server's page alone, as a browser that ran no script would have it.
  await page.route(scriptRequest, (route) => route.abort());
  await page.goto(pathOf(pastDay));
  await expect(
    page.getByRole('heading', { level: 1, name: headingOf(pastDay) }),
  ).toBeVisible();
  await expect(calendarLink(page)).toHaveAttribute(
    'href',
    `/calendar?month=${monthOf(pastDay)}&day=${pastDay}`,
  );
  const dayBefore = shiftJournalDate(pastDay, -1);
  await expect(
    weekNavigation(page).getByRole('link', {
      name: windowNameOf(dayBefore, nothingWritten),
    }),
  ).toHaveAttribute('href', pathOf(dayBefore));
  await scan(page);
});

/*
 * The title is the weekday, a break, and the day. A day of this year keeps the
 * full size on every screen. A day of another year adds the year to its line,
 * and the type then gives way to the column so that the longest such line
 * still fits it: the size is at most the column's width over 8.6, a little
 * more than "September 30, 2025" measures in ems in the title's face.
 */
const titleLayout = (page: playwright.Page) =>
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
const fullSize = 56;
const phoneSize = 44;
const phoneEnd = 768;
const longestLineEms = 8.6;
/** A day of another year, whose date is among the longest. */
const otherYearDay = '2017-09-30';

test('the date breaks after the weekday and nowhere else, at full size this year and giving way to the column in another', async ({
  page,
}) => {
  await openDay(page, journalToday());
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    expect(await titleLayout(page), `today at ${width}px`).toMatchObject({
      lines: 2,
      size: width < phoneEnd ? phoneSize : fullSize,
      weekdayAlone: true,
    });
  }

  await openDay(page, otherYearDay);
  await expect(calendarLink(page)).toHaveAttribute(
    'href',
    `/calendar?month=2017-09&day=${otherYearDay}`,
  );
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    const layout = await titleLayout(page);
    expect(layout, `another year at ${width}px`).toMatchObject({
      lines: 2,
      weekdayAlone: true,
    });
    expect(layout?.size, `another year at ${width}px`).toBeCloseTo(
      Math.min(
        width < phoneEnd ? phoneSize : fullSize,
        (layout?.column ?? 0) / longestLineEms,
      ),
      1,
    );
  }
  await scan(page);
});

const scriptRequest = /\.m?js(?:\?.*)?$/u;

/** How many days of today's week have begun, today among them. */
const daysOfWeekSoFar = (today: string, monday: string): number => {
  let count = 1;
  while (shiftJournalDate(monday, count - 1) !== today) {
    count += 1;
  }
  return count;
};
