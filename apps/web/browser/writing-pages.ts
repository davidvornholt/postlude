/**
 * What the writing journeys share: days of their own in 2019, the day page's
 * parts, and the saves they hold back or fail on the way to the server.
 */

import type * as playwright from '@playwright/test';
import { expect } from '@playwright/test';

import {
  type JournalDate,
  shiftJournalDate,
} from '../src/features/journal/journal-day.ts';

/**
 * Days for each journey's slot, so a journey's day is its own in every
 * project, repeat and retry: the writing journeys write only in 2019, and
 * fifteen slots of 24 days fill nearly all of it.
 */
const daysPerSlot = 24;

/**
 * The day this run of a journey writes to. A run with no day of its own fails
 * at once, because a day an earlier repeat wrote breaks the journey in ways
 * that look like a race in the app.
 */
export const writingDay = (
  testInfo: playwright.TestInfo,
  slot: number,
): JournalDate => {
  const phone = testInfo.project.name === 'mobile-chromium' ? 1 : 0;
  const run = (testInfo.repeatEachIndex * 2 + testInfo.retry) * 2 + phone;
  if (run >= daysPerSlot) {
    throw new Error(`Run ${run} has no day of its own in slot ${slot}.`);
  }
  return shiftJournalDate('2019-01-01', slot * daysPerSlot + run);
};

/** The day's text fields, by name. */
export const field = (
  page: playwright.Page,
  name: 'Passage or topic' | 'Morning scripture notes' | 'Evening journal',
): playwright.Locator => page.getByRole('textbox', { name, exact: true });

/** Opens a day and waits until its writing can be typed in. */
export const openDay = async (
  page: playwright.Page,
  date: JournalDate,
): Promise<void> => {
  await page.goto(`/day/${date}`);
  await expect(field(page, 'Evening journal')).toBeEditable();
};

/** Types into a field and leaves it, which saves at once. */
export const editAndLeave = async (
  page: playwright.Page,
  name: 'Passage or topic' | 'Morning scripture notes' | 'Evening journal',
  text: string,
): Promise<void> => {
  await field(page, name).focus();
  await page.keyboard.type(text);
  await page.keyboard.press('Tab');
};

export const connectionMessage =
  'This entry could not be saved. Your words are still here; check your connection.';
export const authenticationMessage =
  'Your sign-in ended before this entry could be saved. Your words are kept in this tab.';

/**
 * The save line once the server holds every word on the page. Its visible
 * "Autosave on" reads the same while a save is still on its way.
 */
export const allSaved = (page: playwright.Page): playwright.Locator =>
  page.locator('[data-save-status="saved"]');

/** The line under the writing that says how saving goes. */
export const saveLine = (page: playwright.Page): playwright.Locator =>
  page.locator('[data-save-status] [aria-live="polite"]');

export type SaveRoute = {
  /** How many saves have reached the route. */
  readonly count: () => number;
  /** What the next saves meet: the server, a lost connection, or a wait. */
  readonly next: (outcome: 'pass' | 'fail' | 'hold') => void;
  /** Lets every held save through to the server. */
  readonly release: () => Promise<void>;
};

/**
 * Stands between the page and the server for entry saves, told apart from
 * other server calls by the revision every save names. Every other request
 * goes through.
 */
export const routeSaves = async (
  page: playwright.Page,
  outcome: 'pass' | 'fail' | 'hold',
): Promise<SaveRoute> => {
  let current = outcome;
  let count = 0;
  const held: Array<playwright.Route> = [];
  await page.route('**/_serverFn/**', async (route) => {
    if (!route.request().postData()?.includes('baseRevision')) {
      await route.fallback();
      return;
    }
    count += 1;
    if (current === 'fail') {
      await route.abort('internetdisconnected');
    } else if (current === 'hold') {
      held.push(route);
    } else {
      await route.fallback();
    }
  });
  return {
    count: () => count,
    next: (next) => {
      current = next;
    },
    release: async () => {
      current = 'pass';
      await Promise.all(held.splice(0).map((route) => route.fallback()));
    },
  };
};

/** How much of an element shows through it and everything it stands in. */
export const opacityOf = (part: playwright.Locator): Promise<number> =>
  part.evaluate((element) => {
    let opacity = 1;
    for (
      let node: Element | null = element;
      node !== null;
      node = node.parentElement
    ) {
      opacity *= Number.parseFloat(getComputedStyle(node).opacity);
    }
    return opacity;
  });

/**
 * The server's answer to the next save whose request matches, for a journey
 * that reloads and so must know the save arrived: the save line reads the
 * same before a save and after it.
 */
export const savedWhen = (
  page: playwright.Page,
  matches: (body: string) => boolean,
): Promise<playwright.Response> =>
  page.waitForResponse((response) => {
    const body = response.request().postData() ?? '';
    return body.includes('baseRevision') && matches(body);
  });
