import { expect, test } from '@playwright/test';

import { scan } from './pages.ts';
import { signIn } from './sign-in.ts';

/**
 * The theme ships a full `prefers-color-scheme: dark` palette, and Playwright
 * would otherwise only ever render the light one, leaving half the tokens
 * unscanned.
 */
const colorSchemes = ['light', 'dark'] as const;
const insightsPath = /\/insights$/u;
const loginPath = /\/login$/u;

/**
 * The signed-out surface. Every route carries the status, the landing path,
 * and the heading that identify it, because a scan of the wrong page still
 * passes: "/" must prove the redirect to /login ran, and the not-found path
 * that it reached the themed page with an HTTP 404.
 */
const signedOutRoutes = [
  {
    name: 'Sign in',
    path: '/login',
    landsOn: '/login',
    status: 200,
    heading: 'Postlude',
  },
  {
    name: 'Home (redirects to /login)',
    path: '/',
    landsOn: '/login',
    status: 200,
    heading: 'Postlude',
  },
  {
    name: 'Not found',
    path: '/this-page-does-not-exist',
    landsOn: '/this-page-does-not-exist',
    status: 404,
    heading: 'Page not found',
  },
] as const;

for (const colorScheme of colorSchemes) {
  test(`the signed-out pages answer with their status and pass WCAG 2.2 AA in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const route of signedOutRoutes) {
      const response = await page.goto(route.path);
      expect(response?.status(), route.name).toBe(route.status);
      expect(new URL(page.url()).pathname, route.name).toBe(route.landsOn);
      await expect(
        page.getByRole('heading', { level: 1, name: route.heading }),
      ).toBeVisible();
      // Duplicate landmarks are axe best practice rather than WCAG, so the
      // scan can't see a second main.
      await expect(page.locator('main')).toHaveCount(1);
      await scan(page);
    }
  });

  test(`signing in, moving between places and signing out keep focus and pass WCAG 2.2 AA in ${colorScheme} mode`, async ({
    page,
  }) => {
    await signIn(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(
      page.getByRole('button', { name: 'Sign out', exact: true }),
    ).toBeVisible();
    await scan(page);
    // The root sets the icons' size and stroke, and they stay decorative.
    const icon = page
      .getByRole('link', { name: 'Previous week', exact: true })
      .locator('svg');
    await expect(icon).toHaveAttribute('aria-hidden', 'true');
    await expect(icon).toHaveAttribute('stroke-width', '1.7');
    expect(await icon.boundingBox()).toMatchObject({ height: 20, width: 20 });
    await page.getByRole('link', { name: 'Insights', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(insightsPath);
    await expect(page.getByRole('main')).toBeFocused();
    await expect(
      page.getByRole('navigation', { name: 'Insights range' }),
    ).toBeVisible();
    await scan(page);
    await page.getByRole('link', { name: 'Today', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
    await page.getByRole('button', { name: 'Sign out', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(loginPath);
    await expect(page.getByRole('main')).toBeFocused();
    await expect(
      page.getByRole('button', { name: 'Sign in with GitHub', exact: true }),
    ).toBeVisible();
    await scan(page);
  });
}

test('a session that ends while a page is open offers to sign in again', async ({
  page,
}) => {
  const session = await signIn(page);
  await page.goto('/search');
  await expect(
    page.getByRole('heading', { name: 'Search', exact: true }),
  ).toBeVisible();
  const field = page.getByRole('searchbox', { name: 'Words to find' });
  await field.fill('quiet');
  await session.end();
  const expired = page.waitForResponse(
    (candidate) => candidate.status() === 401,
  );
  await field.press('Enter');
  const response = await expired;
  expect(response.headers()['cache-control']).toBe(
    'private, no-store, max-age=0',
  );
  expect(response.headers().pragma).toBe('no-cache');
  expect(response.headers()['x-content-type-options']).toBe('nosniff');
  await expect(
    page.getByText('Your sign-in ended before the search finished'),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Sign in again' }),
  ).toHaveAttribute('href', '/login');
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
});

// src/start.ts declares the CSRF check that TanStack applies implicitly only
// when an app has no start instance; this guards that declaration end to end.
// The check runs before the function lookup, so an unknown id still gets its
// 403.
test('server functions refuse requests that are not same-origin', async ({
  request,
}) => {
  const untrusted: ReadonlyArray<Record<string, string>> = [
    { 'sec-fetch-site': 'cross-site' },
    { 'sec-fetch-site': 'same-site' },
    { origin: 'https://attacker.invalid' },
    {},
  ];
  for (const headers of untrusted) {
    const response = await request.post('/_serverFn/csrf-probe', {
      headers: { 'x-tsr-serverFn': 'true', ...headers },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(403);
    expect(await response.text()).toBe('Forbidden');
  }
});
