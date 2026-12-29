/**
 * What the evening journeys share: the days they own, the way they rate and
 * close a day, and a log of the evening calls the page makes.
 *
 * The evening journeys own days in 2020. A journey that only reads keeps to
 * the day it seeds. One that rates, closes or writes changes its day for good,
 * so each run of it, its retry, and its run on the phone takes a day of its
 * own from a block of 16 that starts at the journey's base day.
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

/** How many days a journey that writes may take, one per run. */
export const runDays = 16;

/**
 * The day this run of a journey writes to: its base day, moved on by the
 * repeat, the retry and the device it runs on.
 */
export const runDayOf = (
  base: JournalDate,
  testInfo: playwright.TestInfo,
): JournalDate => {
  const phone = testInfo.project.name.startsWith('mobile') ? 1 : 0;
  const run = (testInfo.repeatEachIndex * 2 + testInfo.retry) * 2 + phone;
  if (run >= runDays) {
    throw new Error(`Run ${run} has no day of its own after ${base}.`);
  }
  return shiftJournalDate(base, run);
};

/** A day's page: today's is the root, and no evening journey writes it. */
export const dayPath = (date: JournalDate): string => `/day/${date}`;

/** The page's heading for a day, such as "Tuesday, August 25, 2020". */
export const headingOf = (date: JournalDate): string => journalDateLabel(date);

const weekName = /^Week \d+$/u;

/** A window of the week above the open day, which links to its day. */
export const weekWindowOf = (
  page: playwright.Page,
  date: JournalDate,
): playwright.Locator => {
  const { day } = parseJournalDate(date);
  const weekday = headingOf(date).slice(0, 3);
  return page
    .getByRole('navigation', { name: weekName })
    .getByRole('link', { name: new RegExp(`^${weekday} ${day}\\b`, 'u') });
};

/** Opens a day and waits for its heading. */
export const openDay = async (
  page: playwright.Page,
  date: JournalDate,
): Promise<void> => {
  // Wait for the read that closes the gap between SSR and LISTEN.
  const subscribed = page.waitForEvent(
    'requestfinished',
    (request) => eveningCallOf(request, date) === 'read',
  );
  await page.goto(dayPath(date));
  await subscribed;
  await expect(
    page.getByRole('heading', { level: 1, name: headingOf(date) }),
  ).toBeVisible();
};

/** Picks an answer in one of the evening's rating rows. */
export const choose = (
  page: playwright.Page,
  group: string,
  choice: string,
): Promise<void> =>
  page
    .getByRole('group', { name: group })
    .locator('label', { hasText: choice })
    .click();

/** Answers all three ratings. */
export const rateDay = async (page: playwright.Page): Promise<void> => {
  await choose(page, 'Energy', 'Okay');
  await choose(page, 'Progress', 'Solid');
  await choose(page, 'Would you repeat this day?', 'Yes');
};

export const closeControl = (page: playwright.Page): playwright.Locator =>
  page.getByRole('button', { name: 'Close the day' });

/**
 * Closes the day from the keyboard. A pointer has to hold the control, which
 * `evening-close-hold.browser.ts` covers; Enter closes without holding, and at
 * once when motion is reduced.
 */
export const closeDay = async (page: playwright.Page): Promise<void> => {
  const close = closeControl(page);
  await expect(close).toBeEnabled();
  await close.focus();
  await page.keyboard.press('Enter');
};

export const closedLine = (page: playwright.Page): playwright.Locator =>
  page.getByText('This day is closed.');

/** Whichever text the day gets: a journey's run can fall on a Sunday. */
export const pendingNote = (page: playwright.Page): playwright.Locator =>
  page.getByText('An agent is writing');

/** What the page says where no note generator is set up, as in this suite. */
export const notSetUp = (page: playwright.Page): playwright.Locator =>
  page.getByText('No agent is set up to write about your days yet.');

const eveningFunctions = 'src/features/journal/services/evening-fns.ts';

/** Where the app's build serves a server function, by the name it has in its file. */
const serverFunctionPath = async (
  file: string,
  name: string,
): Promise<string> => {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${file}--${name}_createServerFn_handler`),
  );
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return `/_serverFn/${hex}`;
};

export const eveningPaths = {
  read: await serverFunctionPath(eveningFunctions, 'readEveningFn'),
  rate: await serverFunctionPath(eveningFunctions, 'saveDayRatingFn'),
  close: await serverFunctionPath(eveningFunctions, 'closeDayFn'),
  reopen: await serverFunctionPath(eveningFunctions, 'reopenDayFn'),
  regenerate: await serverFunctionPath(
    eveningFunctions,
    'regenerateAgentNoteFn',
  ),
} as const;

export type EveningCall = keyof typeof eveningPaths;

/** Matches the requests for one evening call, for `page.route`. */
export const eveningCallUrl = (call: EveningCall): RegExp =>
  new RegExp(`${eveningPaths[call]}(?:\\?|$)`, 'u');

const ratingValue =
  /"(?<value>drained|okay|fresh|little|solid|a_lot|yes|partly|no)"/u;

/**
 * An evening call about a day, as `read`, `close` or `rate:okay`, or nothing
 * for any other request.
 */
export const eveningCallOf = (
  request: playwright.Request,
  date: JournalDate,
): string | undefined => {
  const url = new URL(request.url());
  const sent = request.postData() ?? decodeURIComponent(url.search);
  const call = (Object.keys(eveningPaths) as ReadonlyArray<EveningCall>).find(
    (name) => eveningPaths[name] === url.pathname,
  );
  if (call === undefined || !sent.includes(date)) {
    return;
  }
  return call === 'rate'
    ? `rate:${ratingValue.exec(sent)?.groups?.value ?? 'unknown'}`
    : call;
};

/**
 * The evening calls about a day that have been answered, in the order their
 * answers came, the log of a journey that checks what landed when.
 */
export const answeredCalls = (
  page: playwright.Page,
  date: JournalDate,
): ReadonlyArray<string> => {
  const calls: Array<string> = [];
  page.on('requestfinished', (request) => {
    const call = eveningCallOf(request, date);
    if (call !== undefined) {
      calls.push(call);
    }
  });
  return calls;
};

/**
 * Holds back the requests of an evening call about a day until released, and
 * lets every other request through. Once all are released, none is held.
 */
export const holdCalls = async (
  page: playwright.Page,
  date: JournalDate,
  matches: (call: string) => boolean,
): Promise<{
  readonly held: () => number;
  readonly releaseNext: () => Promise<void>;
  readonly releaseAll: () => Promise<void>;
}> => {
  const waiting: Array<playwright.Route> = [];
  let count = 0;
  let holding = true;
  await page.route('**/_serverFn/**', async (route) => {
    const call = eveningCallOf(route.request(), date);
    if (holding && call !== undefined && matches(call)) {
      count += 1;
      waiting.push(route);
      return;
    }
    await route.fallback();
  });
  return {
    held: () => count,
    releaseNext: async () => {
      await waiting.shift()?.continue();
    },
    releaseAll: async () => {
      holding = false;
      await Promise.all(waiting.splice(0).map((route) => route.continue()));
    },
  };
};

/** Another day of the same week, which a journey may visit but not write. */
export const neighbourOf = (date: JournalDate): JournalDate => {
  const monday = 1;
  return shiftJournalDate(date, journalDateWeekday(date) === monday ? 1 : -1);
};
