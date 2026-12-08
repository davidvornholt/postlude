/**
 * The days the navigation journeys walk and the names the page gives them.
 * The journeys run on the real clock, so every day is counted from today, and
 * each journey keeps to a week of its own: `weekBack(n)` is the week `n`
 * weeks before today's, which no other journey writes to.
 */

import type * as playwright from '@playwright/test';
import { expect } from '@playwright/test';

import { journalDateLabel } from '../src/features/journal/day-label.ts';
import {
  type JournalDate,
  journalDateWeekday,
  parseJournalDate,
  shiftJournalDate,
} from '../src/features/journal/journal-day.ts';
import {
  journalMonthLabel,
  journalWeekdayLabel,
} from '../src/features/journal/journal-labels.ts';
import { journalToday } from './pages.ts';

const daysPerWeek = 7;
const shortWeekday = 3;
const weekName = /^Week \d+$/u;

/** The Monday of the week a day is in. */
export const mondayOf = (date: JournalDate): JournalDate =>
  shiftJournalDate(
    date,
    -((journalDateWeekday(date) + daysPerWeek - 1) % daysPerWeek),
  );

/** The Monday and the Tuesday of the week `weeks` weeks before today's. */
export const weekBack = (
  weeks: number,
): { readonly monday: JournalDate; readonly tuesday: JournalDate } => {
  const monday = shiftJournalDate(
    mondayOf(journalToday()),
    -daysPerWeek * weeks,
  );
  return { monday, tuesday: shiftJournalDate(monday, 1) };
};

/** "Tuesday, August 25, 2026", the heading of a day's page. */
export const headingOf = (date: JournalDate): string => journalDateLabel(date);

/** "Mon 24", the label under a day's window in the week. */
export const labelOf = (date: JournalDate): string => {
  const { day } = parseJournalDate(date);
  return `${journalWeekdayLabel(journalDateWeekday(date)).slice(0, shortWeekday)} ${day}`;
};

/**
 * A window's name in the week above a day: its label, "· Today" for today,
 * the month and year, and what its light shows, such as "nothing written".
 */
export const windowNameOf = (date: JournalDate, shows?: string): string => {
  const { year, month } = parseJournalDate(date);
  const today = date === journalToday() ? ' · Today' : '';
  const rest = shows === undefined ? '' : `, ${shows}`;
  return `${labelOf(date)}${today}, ${journalMonthLabel(month)} ${year}${rest}`;
};

/** The name of the link under a day's date back to its month in the calendar. */
export const monthLinkOf = (date: JournalDate): string => {
  const { year, month } = parseJournalDate(date);
  const sameYear = parseJournalDate(journalToday()).year === year;
  return `${journalMonthLabel(month)}${sameYear ? '' : ` ${year}`} in the calendar`;
};

/** A day's address: today's is the plain root. */
export const pathOf = (date: JournalDate): string =>
  date === journalToday() ? '/' : `/day/${date}`;

/** "2026-08", the month a day is in. */
export const monthOf = (date: JournalDate): string => date.slice(0, 7);

/** The week above the open day. */
export const weekNavigation = (page: playwright.Page): playwright.Locator =>
  page.getByRole('navigation', { name: weekName });

/**
 * Opens a day and waits for the page to hydrate, which the writing shows: the
 * editor exists only in the browser.
 */
export const openDay = async (
  page: playwright.Page,
  date: JournalDate,
): Promise<void> => {
  await page.goto(pathOf(date));
  await expect(
    page.getByRole('heading', { level: 1, name: headingOf(date) }),
  ).toBeVisible();
  await expect(
    page.getByRole('textbox', { name: 'Evening journal' }),
  ).toHaveAttribute('contenteditable', 'true');
};
