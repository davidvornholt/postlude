/**
 * A day that was changed on another device: the open page shows the newer
 * text when the writer comes back, and a page that was written on in the
 * meantime offers both versions and goes on from what is kept. These journeys
 * write in 2018.
 */

import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import { journalWriteConflictMessage } from '../src/features/journal/errors/journal-errors.ts';
import type { JournalDate } from '../src/features/journal/journal-day.ts';
import { runDayOf } from './evening-days.ts';
import { scan } from './pages.ts';
import { signIn } from './sign-in.ts';
import {
  allSaved,
  editAndLeave,
  field,
  openDay,
  saveLine,
} from './writing-pages.ts';

const start = 'Walked to the library.';
const fromPhone = 'Written on the phone.';
const fromDesk = 'Written at the desk.';

/** Writes at the end of the evening, as a new paragraph. */
const addParagraph = async (
  page: playwright.Page,
  text: string,
): Promise<void> => {
  await field(page, 'Evening journal').locator('p').last().click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type(text);
  await page.keyboard.press('Tab');
};

const onAnotherDevice = async (
  browser: playwright.Browser,
  date: JournalDate,
  write: (page: playwright.Page) => Promise<void>,
): Promise<void> => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page);
  await openDay(page, date);
  await write(page);
  await expect(allSaved(page)).toBeVisible();
  await context.close();
};

const paragraphs = (page: playwright.Page) =>
  field(page, 'Evening journal').locator('p');

const newerVersion = (page: playwright.Page) =>
  page.getByRole('region', { name: 'Newer version', exact: true });

const keep = (page: playwright.Page) =>
  page.getByRole('button', { name: 'Save and go on writing' });

test('a refused save offers both versions, also after a reload, and writing goes on from what is kept', async ({
  page,
  browser,
}, testInfo) => {
  const date = runDayOf('2018-01-01', testInfo);
  await signIn(page);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await openDay(page, date);
  await editAndLeave(page, 'Evening journal', start);
  await expect(allSaved(page)).toBeVisible();
  await onAnotherDevice(browser, date, async (phone) => {
    await editAndLeave(phone, 'Morning scripture notes', 'Notes on the phone.');
    await field(phone, 'Evening journal').locator('p').last().click();
    await phone.keyboard.press('End');
    await phone.keyboard.type(` ${fromPhone}`);
    await phone.keyboard.press('Tab');
  });

  await addParagraph(page, fromDesk);
  await expect(saveLine(page)).toHaveText(journalWriteConflictMessage);
  await expect(newerVersion(page)).toContainText(fromPhone);
  await expect(newerVersion(page)).toContainText('Notes on the phone.');
  await expect(paragraphs(page)).toHaveText([start, fromDesk]);
  await scan(page);

  // Reloading leads back to the same choice, with nothing lost.
  page.on('dialog', (dialog) => dialog.accept());
  await page.reload();
  await expect(newerVersion(page)).toContainText(fromPhone);
  await expect(paragraphs(page)).toHaveText([start, fromDesk]);
  await page.emulateMedia({ colorScheme: 'dark' });
  await scan(page);

  await keep(page).click();
  await expect(newerVersion(page)).toHaveCount(0);
  await expect(allSaved(page)).toBeVisible();
  const written = `${start} ${fromPhone}`;
  await expect(paragraphs(page)).toHaveText([written, fromDesk]);
  await expect(field(page, 'Morning scripture notes')).toHaveText(
    'Notes on the phone.',
  );
  await expect(field(page, 'Evening journal')).toBeFocused();
  await page.keyboard.type(' And on.');
  await page.keyboard.press('Tab');
  await expect(allSaved(page)).toBeVisible();
  await page.reload();
  await expect(paragraphs(page)).toHaveText([written, `${fromDesk} And on.`]);
  await expect(newerVersion(page)).toHaveCount(0);
});

test('a newer text that could not be read is asked for again, and can replace the page’s', async ({
  page,
  browser,
}, testInfo) => {
  const date = runDayOf('2018-02-01', testInfo);
  await signIn(page);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await openDay(page, date);
  await onAnotherDevice(browser, date, (phone) =>
    editAndLeave(phone, 'Evening journal', fromPhone),
  );
  // Reads fail while saves still reach the server.
  let failing = true;
  await page.route('**/_serverFn/**', (route) =>
    failing && route.request().method() === 'GET'
      ? route.abort('internetdisconnected')
      : route.fallback(),
  );
  await editAndLeave(page, 'Evening journal', fromDesk);
  const load = page.getByRole('button', { name: 'Load the newer version' });
  await expect(load).toBeVisible();
  await expect(newerVersion(page)).toHaveCount(0);
  await scan(page);
  failing = false;
  await load.click();

  await newerVersion(page).getByText('Newer', { exact: true }).click();
  await keep(page).click();
  await expect(paragraphs(page)).toHaveText([fromPhone]);
  await expect(allSaved(page)).toBeVisible();
  await page.reload();
  await expect(paragraphs(page)).toHaveText([fromPhone]);
});

test('a page that slept shows the newer text before it can be written on', async ({
  page,
  browser,
}, testInfo) => {
  const date = runDayOf('2018-03-01', testInfo);
  await signIn(page);
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDay(page, date);
  await onAnotherDevice(browser, date, (phone) =>
    editAndLeave(phone, 'Evening journal', fromPhone),
  );

  const evening = field(page, 'Evening journal');
  await evening.focus();
  // The page's reads wait, so that the time before the answer can be seen.
  const held: Array<playwright.Route> = [];
  let holding = true;
  await page.route('**/_serverFn/**', (route) => {
    if (holding && route.request().method() === 'GET') {
      held.push(route);
      return;
    }
    return route.fallback();
  });
  // The computer sleeps: no event, only a gap in the page's time.
  await page.clock.pauseAt(new Date(Date.now() + 8 * 60 * 60 * 1000));
  await expect.poll(() => held.length).toBeGreaterThan(0);
  await expect(evening).not.toBeEditable();
  await page.keyboard.type('Too early.');
  await expect(evening).toHaveText('');
  await expect(evening).toBeFocused();

  holding = false;
  await Promise.all(held.map((route) => route.fallback()));
  await expect(evening).toHaveText(fromPhone);
  await expect(evening).toBeEditable();
  await page.clock.resume();
  await expect(newerVersion(page)).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(' And on.');
  await page.keyboard.press('Tab');
  await expect(allSaved(page)).toBeVisible();
  await expect(evening).toHaveText(`${fromPhone} And on.`);
  await scan(page);
});
