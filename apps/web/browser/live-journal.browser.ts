import { expect, test } from '@playwright/test';

import { controlOrigin } from './addresses.ts';
import { openDay, runDayOf } from './evening-days.ts';
import { scan } from './pages.ts';
import { reportDay } from './report-drawing.ts';
import { seedDays, signIn } from './sign-in.ts';

test('a report, note and brief arrive during writing and update the open calendar', async ({
  page,
}, testInfo) => {
  const date = runDayOf('2020-11-02', testInfo);
  const day = reportDay(date, false);
  const note = 'The afternoon was quieter.';
  const brief = 'A day spent reading.';
  const original = 'Started at the library.';
  await signIn(page);
  await seedDays(page, [
    { date, rating: day.rating, entry: { journalMarkdown: original } },
  ]);
  const calendar = await page.context().newPage();
  const calendarRead = calendar.waitForEvent(
    'requestfinished',
    (request) =>
      request.url().includes('/_serverFn/') &&
      decodeURIComponent(request.url()).includes('2020-11'),
  );
  await calendar.goto(`/calendar?month=2020-11&day=${date}`);
  const preview = calendar.getByRole('complementary', { name: 'Selected day' });
  await expect(preview).toContainText(original);
  await calendarRead;

  await openDay(page, date);
  await expect(
    page.getByText('There is no report for this day.', { exact: false }),
  ).toBeVisible();
  const editor = page.getByRole('textbox', { name: 'Evening journal' });
  await editor.focus();
  await page.keyboard.press('End');
  await page.keyboard.type(' Read');
  const response = await page.request.post(`${controlOrigin}/agent-area`, {
    data: {
      date,
      report: day.report,
      note: {
        status: 'ready',
        model: 'Browser journeys model',
        basedOnRevision: 1,
        generatedAt: `${date}T22:00:00Z`,
        note,
        brief,
      },
    },
  });
  expect(response.ok()).toBe(true);
  await expect(
    page.getByRole('button', { name: 'Show the report' }),
  ).toBeEnabled();
  await expect(page.getByText(note)).toBeVisible();
  await expect(page.getByText(brief)).toBeVisible();
  await expect(editor).toBeFocused();
  await page.keyboard.type(' until noon.');
  await expect(editor).toHaveText(`${original} Read until noon.`);
  await expect(preview).toContainText(brief);
  await scan(page);
  await scan(calendar);
});
