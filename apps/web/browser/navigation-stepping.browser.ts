/**
 * The keys that move between days and back to the month, and what an empty
 * day offers first. The arrow keys step a day and Escape leads back to the
 * month, each only where the key means nothing else.
 */

import { expect, test } from '@playwright/test';

import { shiftJournalDate } from '../src/features/journal/journal-day.ts';
import {
  headingOf,
  monthLinkOf,
  monthOf,
  openDay,
  pathOf,
  weekBack,
  weekNavigation,
  windowNameOf,
} from './navigation-days.ts';
import { scan } from './pages.ts';
import { signIn } from './sign-in.ts';

const writingPrompt =
  'Why you did what you did, what you thought and felt, and what happened away from the screen.';

const addressOf = (path: string) =>
  new RegExp(`${path.replaceAll('/', '\\/').replaceAll('?', '\\?')}$`, 'u');

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test('the arrow keys step a day only where they mean nothing else, and the writing is German under an English prompt', async ({
  page,
}) => {
  // This journey writes on the Tuesday nine weeks back, and only there.
  const { monday, tuesday } = weekBack(9);
  const wednesday = shiftJournalDate(tuesday, 1);
  await openDay(page, tuesday);
  const week = weekNavigation(page);
  const evening = page.getByRole('textbox', { name: 'Evening journal' });

  // The prompt over an empty evening is English, and the evening German.
  await expect(evening).toHaveAttribute('lang', 'de');
  await expect(evening).toHaveAccessibleDescription(writingPrompt);
  const prompt = page.getByText(writingPrompt, { exact: true });
  await expect(prompt).toBeVisible();
  expect(
    await prompt.evaluate((element) =>
      element.closest('[lang]')?.getAttribute('lang'),
    ),
  ).toBe('en');
  await scan(page);

  // The windows either side of the open day say which keys lead to them.
  await expect(
    week.getByRole('link', { name: windowNameOf(monday, 'nothing written') }),
  ).toHaveAttribute('aria-keyshortcuts', 'ArrowLeft');
  await expect(
    week.getByRole('link', {
      name: windowNameOf(wednesday, 'nothing written'),
    }),
  ).toHaveAttribute('aria-keyshortcuts', 'ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(page).toHaveURL(addressOf(pathOf(monday)));
  await expect(page.locator('main')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(addressOf(pathOf(tuesday)));
  // The address changes as the day starts to turn, and the new day's page is
  // in place a moment later.
  await expect(
    page.getByRole('heading', { level: 1, name: headingOf(tuesday) }),
  ).toBeVisible();
  await expect(evening).toHaveAttribute('contenteditable', 'true');

  // With a modifier the key belongs to the browser or the system.
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Control+ArrowLeft');

  // In the writing the keys move the caret, and the open day's window counts
  // the words as they are written. The prompt makes way for them.
  await evening.focus();
  await page.keyboard.type('Ein Tag');
  await expect(
    week.getByRole('link', { name: windowNameOf(tuesday, '2 words') }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(prompt).toHaveCount(0);
  await expect(evening).not.toHaveAttribute('aria-describedby');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  const reference = page.getByRole('textbox', { name: 'Passage or topic' });
  await reference.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page).toHaveURL(addressOf(pathOf(tuesday)));
  await expect(reference).toBeFocused();
  await expect(evening).toHaveText('Ein Tag');

  // An evening emptied again shows the prompt again.
  await evening.focus();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Backspace');
  await expect(prompt).toBeVisible();
  await expect(evening).toHaveAccessibleDescription(writingPrompt);
  // The day is left empty, as a repeat of this journey finds it.
  await expect(
    page.locator('[data-save-status]:not([data-save-status="saved"])'),
  ).toHaveCount(0);
});

test('an empty day opens on rating it, and Escape leads back to its month except in the writing', async ({
  page,
}) => {
  await page.setViewportSize({ height: 800, width: 1280 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { tuesday } = weekBack(3);
  await openDay(page, tuesday);
  // The evening starts by rating the day while /wrap works, so where that
  // begins is on screen before anything is scrolled.
  await expect(
    page.getByRole('heading', { level: 2, name: 'Rate the day' }),
  ).toBeInViewport({ ratio: 1 });

  const back = page.getByRole('link', { name: monthLinkOf(tuesday) });
  await expect(back).toHaveAttribute('aria-keyshortcuts', 'Escape');
  // In the writing, Escape is the editor's.
  const evening = page.getByRole('textbox', { name: 'Evening journal' });
  await evening.focus();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(addressOf(pathOf(tuesday)));
  await back.focus();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(
    addressOf(`/calendar?month=${monthOf(tuesday)}&day=${tuesday}`),
  );
});
