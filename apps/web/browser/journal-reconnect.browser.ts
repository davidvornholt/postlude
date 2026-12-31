import { expect, test } from '@playwright/test';

import { controlOrigin } from './addresses.ts';
import { dayPath, runDayOf } from './evening-days.ts';
import { scan } from './pages.ts';
import { reportDay } from './report-drawing.ts';
import { seedDays, signIn } from './sign-in.ts';

test('a visible day catches up after two gateway errors without regaining focus', async ({
  page,
}, testInfo) => {
  const date = runDayOf('2020-12-16', testInfo);
  const day = reportDay(date, false);
  await signIn(page);
  await seedDays(page, [{ date, rating: day.rating }]);
  await page.clock.install();
  let attempts = 0;
  await page.route('**/api/journal-events', (route) => {
    attempts += 1;
    return attempts <= 2 ? route.fulfill({ status: 502 }) : route.continue();
  });
  await page.goto(dayPath(date));
  await expect(
    page.getByText('There is no report for this day.'),
  ).toBeVisible();
  await expect.poll(() => attempts).toBe(1);

  const response = await page.request.post(`${controlOrigin}/agent-area`, {
    data: { date, report: day.report },
  });
  expect(response.ok()).toBe(true);
  await expect
    .poll(async () => {
      await page.clock.fastForward('00:10');
      return attempts;
    })
    .toBe(3);
  await expect(
    page.getByRole('button', { name: 'Show the report' }),
  ).toBeEnabled();
  await scan(page);
});

test('a visible day stops retrying when the session has ended', async ({
  page,
}) => {
  const session = await signIn(page);
  await page.clock.install();
  let attempts = 0;
  let checks = 0;
  page.on('requestfinished', (request) => {
    if (new URL(request.url()).pathname === '/api/auth/get-session') {
      checks += 1;
    }
  });
  await page.route('**/api/journal-events', async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await session.end();
    }
    await route.continue();
  });
  await page.goto(dayPath('2020-12-15'));
  await expect
    .poll(async () => {
      await page.clock.fastForward('00:10');
      return checks;
    })
    .toBe(1);
  // Two minutes awake: a jump in time would be a sleep, which reconnects.
  await page.clock.runFor('02:00');
  await scan(page);
  expect(attempts).toBe(1);
  expect(checks).toBe(1);
});
