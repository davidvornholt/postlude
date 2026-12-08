/**
 * The days the search journeys find, all in 2014, which no other journey
 * writes, and each found by words no other journey's days hold. Searching
 * prefix-matches, so every word here is one no other day begins a word with.
 */

import type * as playwright from '@playwright/test';
import { expect } from '@playwright/test';

import { shiftJournalDate } from '../src/features/journal/journal-day.ts';
import type { SeedDay } from './seed.ts';
import { seedDays } from './sign-in.ts';

/** Found in more days than the list shows, so the answer is limited. */
export const limitedWord = 'lanternlight';
/** The list's length, from `searchLimit` in search-fns.ts. */
export const listedDays = 50;
/** The days the limited word is in: the 50 most recent, which are listed, and one in February that isn't. */
const listedDates = Array.from({ length: listedDays }, (_, index) =>
  shiftJournalDate('2014-12-20', -index),
);
export const unlistedDate = '2014-02-10';
export const latestListedLink = /Saturday, December 20, 2014/u;
export const unlistedLink = /Monday, February 10, 2014/u;

/** A word that begins a token too long for a phone's width, which the result must wrap. */
export const longTokenWord = 'hailstone';
const longToken = `${longTokenWord}${'water'.repeat(45)}`;
export const longTokenLink = /Saturday, March 1, 2014/u;

/** Words found in the evening, the morning's notes and the passage. */
export const crossSourceQuery = 'driftwood kindness sprüche';
export const crossSourceLink = /Sunday, March 2, 2014/u;

/** Words written with letters whose case or final form folds. */
export const unicodeQuery = 'istanbul τελικόσ';
export const unicodeLink = /Monday, March 3, 2014/u;

/** Words no day holds together. */
export const unfoundQuery = 'quillwort marshmallowroot';

const searchDays: ReadonlyArray<SeedDay> = [
  ...[...listedDates, unlistedDate].map((date) => ({
    date,
    entry: { journalMarkdown: `Walked home by ${limitedWord} again.` },
  })),
  {
    date: '2014-03-01',
    entry: { journalMarkdown: `The quiet ${longToken} returned after dusk.` },
  },
  {
    date: '2014-03-02',
    entry: {
      journalMarkdown: 'Driftwood returned after dusk.',
      scriptureMarkdown: 'Kindness met the morning.',
      scriptureReference: 'Sprüche 12:5',
    },
  },
  {
    date: '2014-03-03',
    entry: {
      journalMarkdown: 'İstanbul after dusk.',
      scriptureMarkdown: 'Μια σκέψη τελικός.',
    },
  },
];

/** Seeds the search journeys' days, which every one of them only reads. */
export const seedSearchDays = (page: playwright.Page): Promise<void> =>
  seedDays(page, searchDays);

export const searchField = (page: playwright.Page): playwright.Locator =>
  page.getByRole('searchbox', { name: 'Words to find' });

/** Types the words into the field and sends them with Enter. */
export const searchFor = async (
  page: playwright.Page,
  query: string,
): Promise<playwright.Locator> => {
  const field = searchField(page);
  await field.fill(query);
  await field.press('Enter');
  return field;
};

/** Opens the search page, hydrated, and collects the errors it throws from then on. */
export const openSearch = async (
  page: playwright.Page,
): Promise<{ readonly pageErrors: () => ReadonlyArray<string> }> => {
  const errors: Array<string> = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/search');
  await expect(
    page.getByRole('heading', { name: 'Search', exact: true }),
  ).toBeVisible();
  // React marks the elements it has hydrated; until then Enter would post
  // the form the way it does without JavaScript.
  await searchField(page).evaluate(
    (field) =>
      new Promise<void>((resolve) => {
        const hydrated = () =>
          Object.keys(field).some((key) => key.startsWith('__reactFiber'));
        const check = () =>
          hydrated() ? resolve() : requestAnimationFrame(check);
        check();
      }),
  );
  return { pageErrors: () => [...errors] };
};

/**
 * Holds the search's own server call for the words, so the page stays in its
 * pending state, and hands back the held requests to answer later.
 */
export const holdSearchCalls = async (
  page: playwright.Page,
  query: string,
): Promise<ReadonlyArray<playwright.Route>> => {
  const held: Array<playwright.Route> = [];
  await page.route('**/_serverFn/**', async (route) => {
    if (route.request().postData()?.includes(query) === true) {
      held.push(route);
      return;
    }
    await route.fallback();
  });
  return held;
};
