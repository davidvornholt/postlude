/**
 * The evening's calls land in the order they were made, even across leaving
 * the day and coming back, and a slow answer never overrides a later one.
 * The answers are held back with `page.route`, as only a slow network makes
 * them late.
 */

import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { JournalDate } from '../src/features/journal/journal-day.ts';
import {
  answeredCalls,
  choose,
  closeControl,
  closeDay,
  closedLine,
  eveningCallOf,
  headingOf,
  holdCalls,
  neighbourOf,
  notSetUp,
  openDay,
  pendingNote,
  rateDay,
  runDayOf,
  weekWindowOf,
} from './evening-days.ts';
import { signIn } from './sign-in.ts';

/** The calls from the first rating on, before which the page only read the day. */
const fromFirstRating = (calls: ReadonlyArray<string>) =>
  calls.slice(
    Math.max(
      calls.findIndex((call) => call.startsWith('rate:')),
      0,
    ),
  );

/**
 * Goes back to the day, which the router shows as it held it while it reads
 * the evening again in the background, and waits for that read to land. The
 * read waits for no call of the day, so on a slow machine it could otherwise
 * land between the calls the journey lets through next.
 */
const comeBack = async (
  page: playwright.Page,
  day: JournalDate,
  calls: ReadonlyArray<string>,
): Promise<void> => {
  const readsBefore = calls.filter((call) => call === 'read').length;
  await page.goBack();
  await expect(
    page.getByRole('heading', { level: 1, name: headingOf(day) }),
  ).toBeVisible();
  await expect
    .poll(() => calls.filter((call) => call === 'read').length)
    .toBe(readsBefore + 1);
};

test('a rating chosen after coming back to the day outlasts the ones before it', async ({
  page,
}, testInfo) => {
  const day = runDayOf('2020-05-04', testInfo);
  const calls = answeredCalls(page, day);
  await signIn(page);
  await openDay(page, day);
  const okay = await holdCalls(page, day, (call) => call === 'rate:okay');
  await choose(page, 'Energy', 'Okay');
  await choose(page, 'Energy', 'Fresh');
  await expect.poll(okay.held).toBe(1);

  await weekWindowOf(page, neighbourOf(day)).click();
  await expect(
    page.getByRole('heading', { level: 1, name: headingOf(neighbourOf(day)) }),
  ).toBeVisible();
  await comeBack(page, day, calls);
  await choose(page, 'Energy', 'Drained');
  await okay.releaseAll();

  // The page that came back reads the evening once the earlier choices have
  // landed, and its own choice follows them.
  await expect
    .poll(() => fromFirstRating(calls))
    .toEqual(['rate:okay', 'rate:fresh', 'read', 'rate:drained']);
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Drained' })).toBeChecked();
});

test('coming back to a day shows the calls that landed while it was read again', async ({
  page,
}, testInfo) => {
  const day = runDayOf('2020-05-25', testInfo);
  const calls = answeredCalls(page, day);
  await signIn(page);
  // With reduced motion the day closes at once, with no blind to wait for.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDay(page, day);
  const okay = await holdCalls(page, day, (call) => call === 'rate:okay');
  await choose(page, 'Energy', 'Okay');
  await choose(page, 'Energy', 'Fresh');
  await choose(page, 'Progress', 'Solid');
  await choose(page, 'Would you repeat this day?', 'Yes');
  await closeDay(page);
  await expect.poll(okay.held).toBe(1);

  // The day is read again while Okay is on its way, and the page that came
  // back reads it once more after Okay and every call behind it have landed.
  await weekWindowOf(page, neighbourOf(day)).click();
  await expect(
    page.getByRole('heading', { level: 1, name: headingOf(neighbourOf(day)) }),
  ).toBeVisible();
  await comeBack(page, day, calls);
  await okay.releaseAll();

  await expect(closedLine(page)).toBeVisible();
  await expect(
    page.getByRole('definition').filter({ hasText: 'Fresh' }),
  ).toBeVisible();
  await expect
    .poll(() => fromFirstRating(calls).slice(0, 6))
    .toEqual([
      'rate:okay',
      'rate:fresh',
      'rate:solid',
      'rate:yes',
      'close',
      'read',
    ]);
  // The note the close asked for is the returning page's to look at.
  await expect(notSetUp(page)).toBeVisible();
});

test('a late answer about an earlier note does not replace the one asked for since', async ({
  page,
}, testInfo) => {
  const day = runDayOf('2020-06-15', testInfo);
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDay(page, day);
  await rateDay(page);
  const reads = await holdCalls(page, day, (call) => call === 'read');
  await closeDay(page);
  await expect(pendingNote(page)).toBeVisible();

  // The page looks at the note once it is written, but the answer is slow,
  // and meanwhile the day is reopened and closed, which asks for a new note.
  await expect.poll(reads.held).toBe(1);
  await page.getByRole('button', { name: 'Reopen the day' }).click();
  await expect(closeControl(page)).toBeEnabled();
  await closeDay(page);
  await expect(closedLine(page)).toBeVisible();
  await expect.poll(reads.held).toBe(2);

  // The first look answers that the note failed, but it was about the note
  // asked for before, so the page keeps waiting on the new one.
  const lateAnswer = page.waitForEvent(
    'requestfinished',
    (request) => eveningCallOf(request, day) === 'read',
  );
  await reads.releaseNext();
  await lateAnswer;
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(resolve);
      }),
  );
  await expect(pendingNote(page)).toBeVisible();
  await expect(notSetUp(page)).toBeHidden();

  await reads.releaseAll();
  await expect(notSetUp(page)).toBeVisible();
});
