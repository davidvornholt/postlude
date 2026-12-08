import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { JournalDate } from '../src/features/journal/journal-day.ts';
import { signIn } from './sign-in.ts';
import {
  connectionMessage,
  editAndLeave,
  field,
  openDay,
  saveLine,
  writingDay,
} from './writing-pages.ts';

const storedText = 'Stored evening text.';
const recoveredText = 'Stored evening text. Words the server never confirmed.';
const addedText = ' Written after the reload.';
const refusedWords = 'Words the server never receives.';

/** What the server holds for the day's evening, read in a browser of its own. */
const storedEvening = async (
  browser: playwright.Browser,
  date: JournalDate,
): Promise<string> => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page);
  await openDay(page, date);
  const text = await field(page, 'Evening journal').textContent();
  await context.close();
  return (text ?? '').trim();
};

// The real app rather than a fixture, because the path this checks is the one
// hydration takes when the tab holds a draft the server never confirmed.
test('a draft kept in the tab opens in the editor and the next edit keeps it', async ({
  page,
  browser,
}, testInfo) => {
  const date = writingDay(testInfo, 3);
  await signIn(page);
  await openDay(page, date);
  await editAndLeave(page, 'Evening journal', storedText);
  await expect(page.getByText('Autosave on', { exact: true })).toBeVisible();
  await expect.poll(() => storedEvening(browser, date)).toBe(storedText);

  // A failed save leaves this copy in the tab. It is written as the next
  // document starts, because leaving a saved page clears the tab's copy.
  await page.addInitScript(
    ({ key, draft }) => {
      if (globalThis.sessionStorage.getItem('draft-recovery-seeded')) {
        return;
      }
      globalThis.sessionStorage.setItem('draft-recovery-seeded', 'true');
      globalThis.sessionStorage.setItem(key, JSON.stringify(draft));
    },
    {
      key: `postlude:journal-draft:v1:${date}`,
      draft: {
        date,
        journalMarkdown: recoveredText,
        scriptureMarkdown: '',
        scriptureReference: '',
        baseRevision: 1,
      },
    },
  );
  await page.reload();
  const evening = field(page, 'Evening journal');
  await expect(evening).toHaveText(recoveredText);
  await expect.poll(() => storedEvening(browser, date)).toBe(recoveredText);

  await evening.focus();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(addedText);
  await page.keyboard.press('Tab');
  await expect(evening).toHaveText(`${recoveredText}${addedText}`);
  await expect
    .poll(() => storedEvening(browser, date))
    .toBe(`${recoveredText}${addedText}`);
});

test('closing the tab still asks first after leaving a day whose writing was not saved', async ({
  page,
}, testInfo) => {
  await signIn(page);
  const closingIsQuestioned = () =>
    page.evaluate(() => {
      const closing = new Event('beforeunload', { cancelable: true });
      globalThis.window.dispatchEvent(closing);
      return closing.defaultPrevented;
    });
  await openDay(page, writingDay(testInfo, 4));
  // The save carrying these words is dropped on its way, as a lost connection
  // would drop it, while every other request goes through.
  await page.route('**/_serverFn/**', (route) =>
    route.request().postData()?.includes(refusedWords)
      ? route.abort('internetdisconnected')
      : route.fallback(),
  );
  await editAndLeave(page, 'Evening journal', refusedWords);
  await expect(saveLine(page)).toHaveText(connectionMessage);
  expect(await closingIsQuestioned()).toBe(true);

  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'Search', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Search', exact: true }),
  ).toBeVisible();
  expect(await closingIsQuestioned()).toBe(true);
});
