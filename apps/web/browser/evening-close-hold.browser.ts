/**
 * Closing the day by holding its control: the blind that comes down with the
 * hold, what letting go early and Escape do, and the ways that need no
 * holding, from the keyboard and with reduced motion.
 */

import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  answeredCalls,
  closeControl,
  closedLine,
  dayPath,
  openDay,
  runDayOf,
} from './evening-days.ts';
import { seedDays, signIn } from './sign-in.ts';

/** Far enough into a hold for the blind to be on its way down. */
const wellBegun = 0.25;
/** A hold, the beat the blind stays down, and its rise, with room to spare. */
const closingWait = 8000;

const pressOn = async (
  page: playwright.Page,
  close: playwright.Locator,
): Promise<void> => {
  await close.scrollIntoViewIfNeeded();
  const box = await close.boundingBox();
  await page.mouse.move(
    (box?.x ?? 0) + (box?.width ?? 0) / 2,
    (box?.y ?? 0) + (box?.height ?? 0) / 2,
  );
  await page.mouse.down();
};

/** How much of the hold is done, from 0 to 1, as the control's bar shows it. */
const holdOf = (close: playwright.Locator): Promise<number> =>
  close.evaluate((button) =>
    Number(getComputedStyle(button).getPropertyValue('--hold')),
  );

const blind = (page: playwright.Page) => page.locator('[data-close-blind]');

const reopen = async (page: playwright.Page): Promise<void> => {
  await page.getByRole('button', { name: 'Reopen the day' }).click();
  await expect(closeControl(page)).toBeEnabled();
};

test('a held press brings the blind down and closes the day, a short one or Escape leaves it open, and Enter or reduced motion need no blind', async ({
  page,
}, testInfo) => {
  const day = runDayOf('2020-07-06', testInfo);
  const calls = answeredCalls(page, day);
  const closes = () => calls.filter((call) => call === 'close').length;
  await signIn(page);
  await seedDays(page, [
    {
      date: day,
      rating: { energy: 'okay', progress: 'solid', repeatDay: 'yes' },
    },
  ]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openDay(page, day);
  const close = closeControl(page);
  await expect(close).toBeEnabled();
  // A finger that rests on the control must not select, scroll or zoom.
  await expect(close).toHaveCSS('touch-action', 'none');
  await expect(close).toHaveCSS('user-select', 'none');

  // A click is a press let go at once.
  const early = page.getByText('You let go early, so the day is still open.');
  await close.click();
  await expect(early).toBeVisible();
  await pressOn(page, close);
  await expect.poll(() => holdOf(close)).toBeGreaterThan(wellBegun);
  await page.mouse.up();
  await expect(early).toBeVisible();
  // The blind runs back up.
  await expect(blind(page)).toBeHidden({ timeout: closingWait });
  await expect(close).toBeEnabled();
  await expect(closedLine(page)).toHaveCount(0);

  // Enter closes without holding, and Escape stops it on the way, without
  // also leaving the day for its month.
  await close.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Closing. Press Escape to stop.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Stopped. The day is still open.')).toBeVisible();
  await expect(page).toHaveURL(dayPath(day));
  await expect(blind(page)).toBeHidden({ timeout: closingWait });
  expect(closes()).toBe(0);
  await page.keyboard.press('Enter');
  await expect(closedLine(page)).toBeVisible({ timeout: closingWait });
  // The keyboard is taken to the way back, which stands where the control did.
  await expect(
    page.getByRole('button', { name: 'Reopen the day' }),
  ).toBeFocused();
  await expect.poll(closes).toBe(1);

  // A held press brings the blind down behind the control, which stands on
  // ground of its own above it, so the press that holds it is never covered.
  await reopen(page);
  await pressOn(page, close);
  await expect(
    page.getByText('Keep holding until the blind is down.'),
  ).toBeVisible();
  await expect.poll(() => holdOf(close)).toBeGreaterThan(wellBegun);
  await expect(blind(page)).toBeVisible();
  const levels = await close.evaluate((button) => ({
    blind: Number(
      getComputedStyle(
        document.querySelector('[data-close-blind]') ?? document.body,
      ).zIndex,
    ),
    control: Number(
      getComputedStyle(button.parentElement ?? document.body).zIndex,
    ),
  }));
  expect(levels.blind).toBeGreaterThan(0);
  expect(levels.control).toBeGreaterThan(levels.blind);
  await expect(closedLine(page)).toBeVisible({ timeout: closingWait });
  await page.mouse.up();
  await expect.poll(closes).toBe(2);
  // The blind rises on the closed day and is gone.
  await expect(blind(page)).toBeHidden({ timeout: closingWait });

  // With reduced motion the hold fills its bar and closes with no blind.
  await reopen(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await pressOn(page, close);
  await expect(
    page.getByText('Keep holding until the bar is full.'),
  ).toBeVisible();
  await expect.poll(() => holdOf(close)).toBeGreaterThan(wellBegun);
  await expect(blind(page)).toBeHidden();
  await expect(closedLine(page)).toBeVisible({ timeout: closingWait });
  await page.mouse.up();
  await expect.poll(closes).toBe(3);
});
