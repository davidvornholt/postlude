import { expect, test } from '@playwright/test';

import {
  daysBetweenJournalDates,
  shiftJournalDate,
} from '../src/features/journal/journal-day.ts';
import { daysPerWeek } from '../src/features/journal/week.ts';
import { controlOrigin } from './addresses.ts';
import {
  closeDay,
  eveningCallUrl,
  holdCalls,
  notSetUp,
  openDay,
  pendingNote,
  rateDay,
  runDayOf,
} from './evening-days.ts';
import { scan } from './pages.ts';
import { reportDay } from './report-drawing.ts';
import { seedDays, signIn } from './sign-in.ts';

test('a report and a brief arrive during writing and update the open calendar', async ({
  page,
}, testInfo) => {
  const date = runDayOf('2020-11-02', testInfo);
  const day = reportDay(date, false);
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
        brief,
      },
    },
  });
  expect(response.ok()).toBe(true);
  await expect(
    page.getByRole('button', { name: 'Show the report' }),
  ).toBeEnabled();
  await expect(page.getByText(brief)).toBeVisible();
  await expect(editor).toBeFocused();
  await page.keyboard.type(' until noon.');
  await expect(editor).toHaveText(`${original} Read until noon.`);
  await expect(preview).toContainText(brief);
  await scan(page);
  await scan(calendar);
});

test('an open Sunday says when another day of its week is closed after its note', async ({
  page,
}, testInfo) => {
  const base = '2019-06-02';
  const run = daysBetweenJournalDates(base, runDayOf(base, testInfo));
  const sunday = shiftJournalDate(base, run * daysPerWeek);
  const generatedAt = `${sunday}T21:00:00Z`;
  await signIn(page);
  await seedDays(page, [
    {
      date: sunday,
      rating: {
        energy: 'okay',
        progress: 'solid',
        repeatDay: 'yes',
        closedAt: generatedAt,
      },
      note: {
        status: 'ready',
        weekNote: 'A made-up note about a made-up week.',
        brief: 'A made-up Sunday.',
        model: 'Browser journeys model',
        basedOnRevision: 0,
        generatedAt,
      },
    },
  ]);
  await openDay(page, sunday);
  const newNote = page.getByRole('button', { name: 'Ask for a new note' });
  await expect(
    page.getByText('A made-up note about a made-up week.'),
  ).toBeVisible();
  await expect(newNote).toBeHidden();

  // Its brief can't be written here, but its writing and ratings still count.
  const friday = await page.context().newPage();
  await friday.emulateMedia({ reducedMotion: 'reduce' });
  await openDay(friday, shiftJournalDate(sunday, -2));
  await rateDay(friday);
  await closeDay(friday);
  await expect(notSetUp(friday)).toBeVisible();

  await expect(
    page.getByText('Another day of this week changed after this note'),
  ).toBeVisible();
  await expect(newNote).toBeVisible();
  await scan(page);
});

test('a failed deadline check retries when the completion read never returns', async ({
  page,
}, testInfo) => {
  const date = runDayOf('2020-10-12', testInfo);
  await signIn(page);
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDay(page, date);
  await rateDay(page);
  const completion = await holdCalls(page, date, (call) => call === 'read');
  await closeDay(page);
  await expect(pendingNote(page)).toBeVisible();
  await expect.poll(completion.held).toBe(1);

  let checks = 0;
  await page.route(eveningCallUrl('read'), (route) => {
    checks += 1;
    return checks === 1 ? route.abort() : route.continue();
  });
  // Run through rather than jumped over, which would be a sleep.
  await page.clock.runFor('26:00');
  await expect(notSetUp(page)).toBeVisible();
  expect(checks).toBe(2);
  await completion.releaseAll();
  await scan(page);
});
