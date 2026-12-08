import { expect, test as it, test } from '@playwright/test';

import { scan } from './pages.ts';
import {
  crossSourceLink,
  crossSourceQuery,
  holdSearchCalls,
  latestListedLink,
  limitedWord,
  listedDays,
  longTokenLink,
  longTokenWord,
  openSearch,
  searchField,
  searchFor,
  seedSearchDays,
  unfoundQuery,
  unicodeLink,
  unicodeQuery,
  unlistedLink,
} from './search-journal.ts';
import { signIn } from './sign-in.ts';

const colorSchemes = ['light', 'dark'] as const;
const limitedAdvice = new RegExp(
  `The first ${listedDays} days are listed`,
  'u',
);
const overLimitLength = 201;

test.beforeEach(async ({ page }) => {
  await seedSearchDays(page);
});

for (const colorScheme of colorSchemes) {
  test(`a search from the empty form to a limited answer and one house's month in ${colorScheme} mode`, async ({
    page,
  }) => {
    await signIn(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openSearch(page);
    await expect(
      page.getByText('Every evening you have written is searchable'),
    ).toBeVisible();
    // At rest the street is a picture of the journal, and nothing on it acts.
    await expect(
      page.getByRole('button', { name: 'February 2014' }),
    ).toHaveCount(0);
    await scan(page);

    // The focused field's outline lines up with the button beside it, or
    // the button wraps below the outline.
    const field = searchField(page);
    await field.focus();
    const layout = await field.evaluate((element) => {
      if (!(element instanceof HTMLInputElement)) {
        throw new Error('The search field is not an input.');
      }
      const fieldStyles = getComputedStyle(element);
      const button = element.form?.querySelector('button');
      if (button === null || button === undefined) {
        throw new Error('The search action is missing.');
      }
      const outlineBottom =
        element.getBoundingClientRect().bottom +
        Number.parseFloat(fieldStyles.outlineWidth) +
        Number.parseFloat(fieldStyles.outlineOffset);
      const buttonBounds = button.getBoundingClientRect();
      return {
        buttonIsBelow: buttonBounds.top >= outlineBottom,
        edgeDifference: Math.abs(outlineBottom - buttonBounds.bottom),
      };
    });
    expect(layout.buttonIsBelow || layout.edgeDifference <= 1).toBe(true);

    await searchFor(page, unfoundQuery);
    await expect(
      page.getByText('No day holds all of those words'),
    ).toBeVisible();
    await expect(field).toBeFocused();
    expect(page.url()).not.toContain('quillwort');
    await scan(page);

    await searchFor(page, limitedWord);
    await expect(page.getByText(limitedAdvice)).toBeVisible();
    await expect(
      page.getByRole('link', { name: latestListedLink }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: unlistedLink })).toHaveCount(0);
    await scan(page);

    const house = page.getByRole('button', {
      name: 'February 2014, 1 day found',
    });
    await expect(house).toHaveAttribute('aria-pressed', 'false');
    await house.click();
    await expect(
      page.getByText(`${listedDays + 1} days found. 1 is in February 2014.`),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: unlistedLink })).toBeVisible();
    await expect(
      page.getByRole('link', { name: latestListedLink }),
    ).toHaveCount(0);
    await expect(house).toHaveAttribute('aria-pressed', 'true');
    await expect(house).toBeFocused();
    expect(page.url()).not.toContain(limitedWord);
    await scan(page);

    await page.getByRole('button', { name: 'List all days' }).click();
    await expect(page.getByText(limitedAdvice)).toBeVisible();
    await expect(
      page.getByRole('link', { name: latestListedLink }),
    ).toBeVisible();
  });

  test(`results reflow, explain every matched term and keep their original prose in ${colorScheme} mode`, async ({
    page,
  }) => {
    await signIn(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openSearch(page);

    const field = await searchFor(page, longTokenWord);
    await expect(page.getByRole('link', { name: longTokenLink })).toBeVisible();
    await expect(field).toHaveValue(longTokenWord);
    await expect(field).toBeFocused();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= globalThis.innerWidth,
      ),
    ).toBe(true);
    await scan(page);

    await searchFor(page, crossSourceQuery);
    const crossSource = page.getByRole('link', { name: crossSourceLink });
    await expect(crossSource.getByText('Evening')).toBeVisible();
    await expect(crossSource.getByText('Morning notes')).toBeVisible();
    await expect(crossSource.getByText('Passage reference')).toBeVisible();
    await expect(crossSource.locator('mark')).toHaveText([
      'Driftwood',
      'Kindness',
      'Sprüche',
    ]);
    await scan(page);

    await searchFor(page, unicodeQuery);
    const unicode = page.getByRole('link', { name: unicodeLink });
    await expect(unicode.locator('mark')).toHaveText(['İstanbul', 'τελικός']);
    await expect(unicode.getByText('Evening')).toBeVisible();
    await expect(unicode.getByText('Morning notes')).toBeVisible();
    await scan(page);
  });

  test(`a search that waits, fails, is tried again and outlives its sign-in stays clear in ${colorScheme} mode`, async ({
    page,
  }) => {
    const session = await signIn(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const { pageErrors } = await openSearch(page);
    const held = await holdSearchCalls(page, longTokenWord);
    const field = searchField(page);
    await field.fill(longTokenWord);
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page.getByText('Searching.')).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toBeVisible();
    await expect(field).toHaveAttribute('readonly', '');
    await expect(field).toBeFocused();
    await expect(
      page.getByText('Every evening you have written is searchable'),
    ).toHaveCount(0);
    await scan(page);

    // The held call fails the way an unavailable database answers.
    await expect.poll(() => held.length).toBe(1);
    await held[0]?.fulfill({ status: 500, body: 'private failure detail' });
    await expect(
      page.getByText('Search is unavailable right now'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(field).toHaveValue(longTokenWord);
    await expect(field).toBeFocused();
    await expect(page.getByText('private failure detail')).toHaveCount(0);
    expect(pageErrors()).toEqual([]);
    await scan(page);

    await page.unrouteAll();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('link', { name: longTokenLink })).toBeVisible();
    await expect(field).toHaveValue(longTokenWord);
    await expect(field).toBeFocused();
    expect(pageErrors()).toEqual([]);

    await session.end();
    await searchFor(page, crossSourceQuery);
    await expect(
      page.getByText('Your sign-in ended before the search finished'),
    ).toBeVisible();
    const signInAgain = page.getByRole('link', { name: 'Sign in again' });
    await expect(signInAgain).toHaveAttribute('href', '/login');
    await expect(signInAgain).toBeFocused();
    await expect(page.getByText('Not authorized.')).toHaveCount(0);
    expect(pageErrors()).toEqual([]);
    await scan(page);
  });

  test(`an overlong search keeps its field error accessible in ${colorScheme} mode`, async ({
    page,
  }) => {
    await signIn(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openSearch(page);
    const field = searchField(page);
    const overlong = 'x'.repeat(overLimitLength);
    // The field's maxlength stops typing at the limit, so the value is set the
    // way a paste or an autofill past it would.
    await field.evaluate((element, value) => {
      const input = element as HTMLInputElement;
      const setValue = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set;
      if (setValue === undefined) {
        throw new Error('The browser has no input value setter.');
      }
      setValue.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, overlong);
    await expect(field).toHaveValue(overlong);
    await expect(field).toHaveAttribute('maxlength', '200');
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Use 200 characters or fewer')).toBeVisible();
    await field.press('Enter');
    await expect(field).toBeFocused();
    await scan(page);
  });
}

test.describe('without JavaScript', () => {
  it.use({ javaScriptEnabled: false });

  it('the form posts its words, keeps them out of the address, and Chromium resubmits them on reload', async ({
    page,
  }) => {
    await signIn(page);
    const posts: Array<{ readonly method: string; readonly q: string | null }> =
      [];
    page.on('request', (request) => {
      if (request.isNavigationRequest() && request.url().endsWith('/search')) {
        posts.push({
          method: request.method(),
          q: new URLSearchParams(request.postData() ?? '').get('q'),
        });
      }
    });
    await page.goto('/search');
    posts.length = 0;
    const field = searchField(page);
    await field.fill(crossSourceQuery);
    await page.getByRole('button', { name: 'Search' }).click();

    await expect(page).toHaveURL('/search');
    await expect(
      page.getByRole('link', { name: crossSourceLink }),
    ).toBeVisible();
    await expect(field).toHaveValue(crossSourceQuery);
    await expect(
      page.getByRole('heading', { name: 'Search', exact: true }),
    ).toBeVisible();
    expect(posts).toEqual([{ method: 'POST', q: crossSourceQuery }]);

    await page.reload();
    await expect(
      page.getByRole('link', { name: crossSourceLink }),
    ).toBeVisible();
    expect(posts).toEqual([
      { method: 'POST', q: crossSourceQuery },
      { method: 'POST', q: crossSourceQuery },
    ]);
    await expect(page).toHaveURL('/search');
  });
});
