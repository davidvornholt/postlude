import { expect, test } from '@playwright/test';

import { mountDayNavigation } from './day-navigation-test-support.ts';
import { scan } from './day-page-test-support.ts';

const appShell = (page: Parameters<typeof mountDayNavigation>[0]) =>
  page.locator('main');

const markAppShell = async (
  page: Parameters<typeof mountDayNavigation>[0],
): Promise<void> => {
  await appShell(page).evaluate((element) =>
    element.setAttribute('data-app-shell', 'same'),
  );
};

const expectMainFocusInViewport = async (
  page: Parameters<typeof mountDayNavigation>[0],
): Promise<void> => {
  const bounds = await page.locator('main').evaluate((element) => {
    const { bottom, top } = element.getBoundingClientRect();
    return { bottom, top, viewportHeight: window.innerHeight };
  });
  expect(bounds.bottom).toBeGreaterThan(0);
  expect(bounds.top).toBeLessThan(bounds.viewportHeight);
};

// Today's page is titled by the word rather than the date.
const expectDay = async (
  page: Parameters<typeof mountDayNavigation>[0],
  path: string,
  heading: string,
  focused = page.locator('main'),
): Promise<void> => {
  const title = path === '/' ? 'Today · Postlude' : `${heading} · Postlude`;
  await expect(page).toHaveURL(
    new RegExp(`${path.replaceAll('/', '\\/')}$`, 'u'),
  );
  await expect(page).toHaveTitle(title);
  await expect(
    page.getByRole('heading', { level: 1, name: heading }),
  ).toBeVisible();
  await expect(focused).toBeFocused();
  await expect(appShell(page)).toHaveAttribute('data-app-shell', 'same');
};

/** Today's window in the week above the room. */
const todayWindow = /^Wed 26 · Today/u;
const weekName = /^Week \d+$/u;

/** A link of the week above the room: a day's window, or a step of a week. */
const weekLink = (
  page: Parameters<typeof mountDayNavigation>[0],
  name: string | RegExp,
) =>
  page.getByRole('navigation', { name: weekName }).getByRole('link', { name });

const follow = async (
  page: Parameters<typeof mountDayNavigation>[0],
  name: string | RegExp,
): Promise<void> => {
  await weekLink(page, name).focus();
  await page.keyboard.press('Enter');
};

test('the week’s windows and steps preserve the app shell and keep focus on what was pressed', async ({
  page,
}) => {
  await mountDayNavigation(page);
  await expect(page.locator('main')).not.toBeFocused();
  await markAppShell(page);
  const monday = weekLink(page, 'Mon 24');
  const stepBack = weekLink(page, 'Previous week');
  const stepAhead = weekLink(page, 'Next week');

  // A day's window leads to its room, and is then the open day's window.
  await follow(page, 'Mon 24');
  await expectDay(page, '/day/2026-08-24', 'Monday, August 24, 2026', monday);
  await expect(monday).toHaveAttribute('aria-current', 'page');
  await expect(
    page.getByRole('navigation', { name: weekName }).locator('[aria-current]'),
  ).toHaveCount(1);

  // A step lands on the same weekday a week away. A day turns with a short
  // fade, and focus is back on the step once the new day is in place, so each
  // further week is one more press.
  await follow(page, 'Previous week');
  await expectDay(page, '/day/2026-08-17', 'Monday, August 17, 2026', stepBack);
  await page.keyboard.press('Enter');
  await expectDay(page, '/day/2026-08-10', 'Monday, August 10, 2026', stepBack);
  await follow(page, 'Next week');
  await expectDay(
    page,
    '/day/2026-08-17',
    'Monday, August 17, 2026',
    stepAhead,
  );
  // The week that holds today has none after it. The step that was pressed is
  // gone with that, so focus goes to the page.
  await page.keyboard.press('Enter');
  await expectDay(page, '/day/2026-08-24', 'Monday, August 24, 2026');
  await expect(stepAhead).toHaveAttribute('aria-disabled', 'true');
  // Today keeps its plain address.
  await follow(page, todayWindow);
  await expectDay(
    page,
    '/',
    'Wednesday, August 26, 2026',
    weekLink(page, todayWindow),
  );
  await scan(page);
});

test('browser Back and Forward preserve the app shell and focus the page', async ({
  page,
}) => {
  await mountDayNavigation(page);
  await markAppShell(page);
  await follow(page, 'Mon 24');
  await expectDay(
    page,
    '/day/2026-08-24',
    'Monday, August 24, 2026',
    weekLink(page, 'Mon 24'),
  );

  // Focus is still on the window, but the window did not make these moves.

  await page.goBack();
  await expectDay(page, '/day/2026-08-25', 'Tuesday, August 25, 2026');

  await page.goForward();
  await expectDay(page, '/day/2026-08-24', 'Monday, August 24, 2026');
  await expect(appShell(page)).toHaveAttribute('data-app-shell', 'same');
});

test('a step taken far down a day opens the next one at its top', async ({
  page,
}) => {
  await mountDayNavigation(page);
  await markAppShell(page);
  await page.evaluate(() => {
    document.body.style.minHeight = '240vh';
    window.scrollTo({
      behavior: 'auto',
      left: 0,
      top: document.body.scrollHeight,
    });
  });
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

  // The week is at the top of the day, and the arrow keys step a day from
  // anywhere on it.
  await page.keyboard.press('ArrowLeft');
  await expectDay(page, '/day/2026-08-24', 'Monday, August 24, 2026');
  await expectMainFocusInViewport(page);

  await page.goBack();
  await expectDay(page, '/day/2026-08-25', 'Tuesday, August 25, 2026');
  await expectMainFocusInViewport(page);

  await page.goForward();
  await expectDay(page, '/day/2026-08-24', 'Monday, August 24, 2026');
  await expectMainFocusInViewport(page);
});

test('Back returns to the place a page was left at', async ({ page }) => {
  const left = 400;
  await mountDayNavigation(page);
  await markAppShell(page);
  await page.evaluate((top) => {
    const main = document.querySelector('main');
    if (main !== null) {
      main.style.minHeight = '240vh';
    }
    window.scrollTo({ behavior: 'auto', left: 0, top });
  }, left);
  expect(await page.evaluate(() => window.scrollY)).toBe(left);

  await page.keyboard.press('ArrowLeft');
  await expectDay(page, '/day/2026-08-24', 'Monday, August 24, 2026');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  // The landmark's top is out of sight here, and the place is kept all the
  // same: the reader left from it.
  await page.goBack();
  await expectDay(page, '/day/2026-08-25', 'Tuesday, August 25, 2026');
  expect(await page.evaluate(() => window.scrollY)).toBe(left);
  await expectMainFocusInViewport(page);
});

const tidiedAddress = /\?from=address$/u;

type FixtureRouter = {
  readonly navigate: (options: {
    readonly params: { readonly date: string };
    readonly replace: boolean;
    readonly search: Record<string, string>;
    readonly to: string;
  }) => Promise<void>;
};

/** A navigation the page makes on its own, with no control behind it. */
const tidyQuery = async (
  page: Parameters<typeof mountDayNavigation>[0],
): Promise<void> => {
  await page.evaluate(async () => {
    const { dayNavigationRouter } = globalThis as unknown as {
      readonly dayNavigationRouter: FixtureRouter;
    };
    await dayNavigationRouter.navigate({
      params: { date: '2026-08-25' },
      replace: true,
      search: { from: 'address' },
      to: '/day/$date',
    });
  });
  await expect(page).toHaveURL(tidiedAddress);
};

test('a query a page tidies as it opens leaves focus where the load left it', async ({
  page,
}) => {
  await mountDayNavigation(page);
  await tidyQuery(page);
  await expect(page.locator('main')).not.toBeFocused();
  expect(
    await page.evaluate(() => document.activeElement === document.body),
  ).toBe(true);
});

test('a query change after focus was lost brings focus to the page', async ({
  page,
}) => {
  await mountDayNavigation(page);
  const copy = page.getByRole('button', { name: 'Copy day as Markdown' });
  await copy.focus();
  await copy.evaluate((element) => (element as HTMLElement).blur());
  await tidyQuery(page);
  await expect(page.locator('main')).toBeFocused();
});
