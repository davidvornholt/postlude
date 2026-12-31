import { expect, test } from '@playwright/test';

import { journalWriteConflictMessage } from '../src/features/journal/errors/journal-errors.ts';
import { scan } from './pages.ts';
import { signIn } from './sign-in.ts';
import {
  allSaved,
  authenticationMessage,
  connectionMessage,
  editAndLeave,
  field,
  openDay,
  routeSaves,
  savedWhen,
  saveLine,
  writingDay,
} from './writing-pages.ts';

// The evening as the retry left it, with nothing typed after it.
const storedRetry = /Retry these words\.["\\]/u;

/** Long enough for the save line's few seconds of patience, and some slack. */
const slowSaveWait = 10_000;

test('a failed save keeps the words, says so, and stores them on a retry or the next edit', async ({
  page,
}, testInfo) => {
  const date = writingDay(testInfo, 0);
  await signIn(page);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await openDay(page, date);
  const saves = await routeSaves(page, 'fail');
  await editAndLeave(page, 'Evening journal', 'Retry these words.');
  await expect(saveLine(page)).toHaveText(connectionMessage);
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  await scan(page);

  // A retry by keyboard reaches the server and settles the line.
  saves.next('pass');
  await retry.focus();
  await page.keyboard.press('Enter');
  // The retry has to settle before the next edit, or that edit rides on its
  // answer and the saves after it are counted differently.
  await expect(allSaved(page)).toBeVisible();
  await expect(retry).toHaveCount(0);
  expect(saves.count()).toBe(2);

  // The failed save may have been committed, so taking the words back out
  // after another failure is saved as well, and only its answer settles the
  // page.
  saves.next('fail');
  await editAndLeave(page, 'Evening journal', ' And these.');
  await expect(retry).toBeVisible();
  saves.next('pass');
  const undone = savedWhen(page, (body) => storedRetry.test(body));
  const evening = field(page, 'Evening journal');
  await evening.focus();
  await page.keyboard.press('ControlOrMeta+End');
  for (const _ of ' And these.') {
    await page.keyboard.press('Backspace');
  }
  await expect(allSaved(page)).toBeVisible();
  await expect(retry).toHaveCount(0);
  expect(saves.count()).toBe(4);
  expect((await undone).ok()).toBe(true);
  await page.emulateMedia({ colorScheme: 'dark' });
  await scan(page);

  await page.reload();
  await expect(field(page, 'Evening journal')).toHaveText('Retry these words.');
});

test('a save that takes long says it is still saving', async ({
  page,
}, testInfo) => {
  const date = writingDay(testInfo, 1);
  await signIn(page);
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await openDay(page, date);
  const saves = await routeSaves(page, 'hold');
  await editAndLeave(page, 'Evening journal', 'Still being saved.');
  await expect(page.getByText('Autosave on', { exact: true })).toBeVisible();
  await scan(page);
  // A save still on its way after a few seconds says so, in full ink.
  await expect(page.getByText('Still saving …', { exact: true })).toBeVisible({
    timeout: slowSaveWait,
  });
  await expect(page.getByText('Autosave on', { exact: true })).toHaveCount(0);
  await page.emulateMedia({ colorScheme: 'light' });
  await scan(page);
  await saves.release();
  await expect(page.getByText('Autosave on', { exact: true })).toBeVisible();
});

test('a write from another tab and an ended sign-in each keep the words and say what to do', async ({
  page,
  context,
}, testInfo) => {
  const date = writingDay(testInfo, 2);
  const session = await signIn(page);
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await openDay(page, date);

  // Another tab writes the day first, so this tab's save is out of date.
  const other = await context.newPage();
  await openDay(other, date);
  await editAndLeave(other, 'Morning scripture notes', 'Written elsewhere.');
  // Closing the tab while its save is on its way could cancel the save.
  await expect(allSaved(other)).toBeVisible();
  await other.close();

  const stale = 'Keep this version from the stale tab.';
  await editAndLeave(page, 'Evening journal', stale);
  await expect(saveLine(page)).toHaveText(journalWriteConflictMessage);
  await expect(field(page, 'Evening journal')).toContainText(stale);
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Sign in again' })).toHaveCount(
    0,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await scan(page);

  // The session ends while the day is open, so the next save is refused. A
  // new tab keeps clear of the draft the stale one holds.
  await page.close();
  const fresh = await context.newPage();
  await fresh.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await openDay(fresh, date);
  await session.end();
  await editAndLeave(fresh, 'Evening journal', 'Keep this after sign-in.');
  await expect(saveLine(fresh)).toHaveText(authenticationMessage);
  await expect(
    fresh.getByRole('link', { name: 'Sign in again' }),
  ).toHaveAttribute('href', `/login?date=${date}`);
  await expect(fresh.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  await scan(fresh);
});
