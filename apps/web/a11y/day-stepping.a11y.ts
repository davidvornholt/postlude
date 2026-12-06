import { expect, test } from '@playwright/test';

import { mountDayNavigation } from './day-navigation-test-support.ts';
import { mountDayPage, scan } from './day-page-test-support.ts';

const dayBefore = /\/day\/2026-08-24$/u;
const startingDay = /\/day\/2026-08-25$/u;
const todayWindow = /^Wed 26 · Today/u;
const writingPrompt =
  'Why you did what you did, what you thought and felt, and what happened away from the screen.';

test('the arrow keys step a day only where they mean nothing else', async ({
  page,
}) => {
  await mountDayNavigation(page);
  // The windows either side of the open day say which keys lead to them.
  await expect(
    page.getByRole('link', { name: 'Mon 24, August 2026' }),
  ).toHaveAttribute('aria-keyshortcuts', 'ArrowLeft');
  await expect(page.getByRole('link', { name: todayWindow })).toHaveAttribute(
    'aria-keyshortcuts',
    'ArrowRight',
  );

  await page.keyboard.press('ArrowLeft');
  await expect(page).toHaveURL(dayBefore);
  await expect(page.locator('main')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(startingDay);
  // The address changes as the day starts to turn, and the new day's page is
  // in place a moment later.
  await expect(
    page.getByRole('heading', { level: 1, name: 'Tuesday, August 25, 2026' }),
  ).toBeVisible();

  // With a modifier the key belongs to the browser or the system.
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Control+ArrowLeft');

  // In the writing, the keys move the caret.
  const evening = page.getByRole('textbox', { name: 'Evening journal' });
  await evening.focus();
  await page.keyboard.type('Ein Tag');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  const reference = page.getByRole('textbox', { name: 'Passage or topic' });
  await reference.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page).toHaveURL(startingDay);
  await expect(reference).toBeFocused();
  await expect(evening).toHaveText('Ein Tag');
});

test('an empty day opens with the evening’s first step above the fold', async ({
  page,
}) => {
  await page.setViewportSize({ height: 800, width: 1280 });
  await mountDayNavigation(page);
  // The evening starts by rating the day while /wrap works, so where that
  // begins is on screen before anything is scrolled.
  await expect(
    page.getByRole('heading', { level: 2, name: 'Rate the day' }),
  ).toBeInViewport({ ratio: 1 });
});

test('the writing prompt is English beside the German writing', async ({
  page,
}) => {
  await mountDayPage(page, ['stored']);
  const evening = page.getByRole('textbox', { name: 'Evening journal' });
  await expect(evening).toHaveAttribute('lang', 'de');
  await expect(evening).toHaveAccessibleDescription(writingPrompt);
  const prompt = page.getByText(writingPrompt, { exact: true });
  await expect(prompt).toBeVisible();
  const promptLanguage = await prompt.evaluate((element) =>
    element.closest('[lang]')?.getAttribute('lang'),
  );
  expect(promptLanguage).toBe('en');
  await scan(page);

  await evening.focus();
  await page.keyboard.type('Heute');
  await expect(prompt).toHaveCount(0);
  await expect(evening).not.toHaveAttribute('aria-describedby');
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await expect(prompt).toBeVisible();
  await expect(evening).toHaveAccessibleDescription(writingPrompt);
});
