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
  opacityOf,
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
  const session = await signIn(page);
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
  await expect(keep(page)).toHaveCount(0);
  await scan(page);
  failing = false;
  await session.end();
  await load.click();
  const signInAgain = newerVersion(page).getByRole('link', {
    name: 'Sign in again',
  });
  page.on('dialog', (dialog) => dialog.accept());
  await signInAgain.click();
  await expect(page).toHaveURL(`/login?date=${date}`);
  // GitHub stands outside the suite, so what it would do is done here: the
  // session begins, and the way back is the one the page asked for.
  const asked = page.waitForRequest('**/api/auth/sign-in/social');
  await page.route('**/api/auth/sign-in/social', (route) =>
    route.fulfill({ json: { redirect: false } }),
  );
  await page.getByRole('button', { name: 'Sign in with GitHub' }).click();
  const { callbackURL } = (await asked).postDataJSON() as {
    readonly callbackURL: string;
  };
  await signIn(page);
  await page.goto(callbackURL);
  await expect(paragraphs(page)).toHaveText([fromDesk]);

  const newer = newerVersion(page).getByText('Newer', { exact: true });
  const checked = (name: string) =>
    newerVersion(page).getByRole('radio', { name, exact: true, checked: true });
  await newer.click();
  await expect(checked('Newer')).toHaveCount(1);
  // Words written after the choice were never given up.
  await addParagraph(page, 'One more thing.');
  await expect(checked('Keep both')).toHaveCount(1);
  await newer.click();
  await keep(page).click();
  await expect(paragraphs(page)).toHaveText([fromPhone]);
  await expect(allSaved(page)).toBeVisible();
  await page.reload();
  await expect(paragraphs(page)).toHaveText([fromPhone]);
});

/** Holds back the page's reads until they are released. */
const holdReads = async (page: playwright.Page) => {
  const held: Array<playwright.Route> = [];
  let holding = true;
  await page.route('**/_serverFn/**', (route) => {
    if (holding && route.request().method() === 'GET') {
      held.push(route);
      return;
    }
    return route.fallback();
  });
  return {
    count: () => held.length,
    release: async () => {
      holding = false;
      await Promise.all(held.map((route) => route.fallback()));
    },
  };
};

/** The computer sleeps: no event, only a gap in the page's time. */
const sleep = (page: playwright.Page) =>
  page.clock.pauseAt(new Date(Date.now() + 8 * 60 * 60 * 1000));

const longWaitMs = 5000;

const writeAnyway = (page: playwright.Page) =>
  page.getByRole('button', { name: 'Write without waiting' });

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
  // Written and taken back, so the page has receded and nothing is unsaved.
  await page.keyboard.type('a');
  await page.keyboard.press('Backspace');
  const reads = await holdReads(page);
  await sleep(page);
  await expect.poll(reads.count).toBeGreaterThan(0);
  await expect(evening).not.toBeEditable();
  await page.keyboard.type('Too early.');
  await expect(evening).toHaveText('');
  await expect(evening).toBeFocused();
  // A slow answer still comes before the writing.
  await page.clock.runFor(longWaitMs);
  await expect(writeAnyway(page)).toBeVisible();
  await expect.poll(() => opacityOf(writeAnyway(page))).toBe(1);
  await expect(evening).not.toBeEditable();

  await reads.release();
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

test('a writer who does not wait for the newer text keeps their words beside it', async ({
  page,
  browser,
}, testInfo) => {
  const date = runDayOf('2018-04-01', testInfo);
  await signIn(page);
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDay(page, date);
  await onAnotherDevice(browser, date, (phone) =>
    editAndLeave(phone, 'Evening journal', fromPhone),
  );
  const reads = await holdReads(page);
  await sleep(page);
  await expect.poll(reads.count).toBeGreaterThan(0);
  await page.clock.runFor(longWaitMs);
  await writeAnyway(page).click();
  await page.clock.resume();

  const evening = field(page, 'Evening journal');
  await expect(evening).toBeFocused();
  await expect(evening).toBeEditable();
  await page.keyboard.type(fromDesk);
  await reads.release();
  await expect(newerVersion(page)).toContainText(fromPhone);
  await expect(evening).toHaveText(fromDesk);
  await keep(page).click();
  await expect(paragraphs(page)).toHaveText([fromPhone, fromDesk]);
  await expect(allSaved(page)).toBeVisible();
});

test('an image that uploads while newer text arrives still gets in', async ({
  page,
  browser,
}, testInfo) => {
  const date = runDayOf('2018-05-01', testInfo);
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDay(page, date);
  await editAndLeave(page, 'Evening journal', start);
  await expect(allSaved(page)).toBeVisible();
  // The suite has no image store, so the upload waits for the test's answer.
  const uploads: Array<playwright.Route> = [];
  await page.route('**/api/journal-images/', (route) => {
    uploads.push(route);
  });
  await field(page, 'Evening journal').click();
  await page
    .getByRole('toolbar', { name: 'Formatting Evening journal' })
    .getByRole('button', { name: 'Add image', exact: true })
    .click();
  const form = page.getByRole('form', { name: 'Add image to Evening journal' });
  await form.getByLabel('Image file').setInputFiles({
    name: 'lake.png',
    mimeType: 'image/png',
    buffer: Buffer.from('made up'),
  });
  await form.getByRole('button', { name: 'Insert image' }).click();
  await expect.poll(() => uploads.length).toBe(1);

  await onAnotherDevice(browser, date, (phone) =>
    editAndLeave(phone, 'Evening journal', fromPhone),
  );
  await page.evaluate(() => globalThis.dispatchEvent(new Event('focus')));
  await expect(paragraphs(page).first()).toContainText(fromPhone);
  await uploads[0]?.fulfill({
    json: {
      src: '/api/journal-images/12345678-1234-4234-8234-123456789abc.png',
    },
  });
  await expect(form).toHaveCount(0);
  await expect(
    field(page, 'Evening journal').getByRole('button', {
      name: 'Enlarge image',
    }),
  ).toHaveCount(1);
  await expect(paragraphs(page).first()).toContainText(fromPhone);
  await expect(allSaved(page)).toBeVisible();
});
