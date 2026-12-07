/**
 * Closing the day by holding its control: the blind that comes down with the
 * hold, what letting go early and Escape do, and the ways that need no
 * holding.
 */

import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
  choose,
  eveningCalls,
  mountEvening,
} from './evening-flow-test-support.ts';

const rated = 'rate:energy=okay rate:progress=solid rate:repeatDay=yes';
/** Far enough into a hold for the blind to be on its way down. */
const wellBegun = 0.25;
/** A hold, the beat the blind stays down, and its rise, with room to spare. */
const closingWait = 8000;

const mountRated = async (
  page: playwright.Page,
  reducedMotion: 'reduce' | 'no-preference',
): Promise<playwright.Locator> => {
  await page.emulateMedia({ reducedMotion });
  await mountEvening(page, 'report');
  await choose(page, 'Energy', 'Okay');
  await choose(page, 'Progress', 'Solid');
  await choose(page, 'Would you repeat this day?', 'Yes');
  const close = page.getByRole('button', { name: 'Close the day' });
  await expect(close).toBeEnabled();
  await close.scrollIntoViewIfNeeded();
  return close;
};

const pressOn = async (
  page: playwright.Page,
  close: playwright.Locator,
): Promise<void> => {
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

test('a held press brings the blind down behind the control and closes the day', async ({
  page,
}) => {
  const close = await mountRated(page, 'no-preference');
  // A finger that rests on the control must not select, scroll or zoom.
  await expect(close).toHaveCSS('touch-action', 'none');
  await expect(close).toHaveCSS('user-select', 'none');

  await pressOn(page, close);
  await expect(
    page.getByText('Keep holding until the blind is down.'),
  ).toBeVisible();
  await expect.poll(() => holdOf(close)).toBeGreaterThan(wellBegun);
  await expect(blind(page)).toBeVisible();
  // The control stands on ground of its own above the blind, so the press
  // that holds the blind is never covered by it.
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

  await expect(page.getByText('This day is closed.')).toBeVisible({
    timeout: closingWait,
  });
  await page.mouse.up();
  expect(await eveningCalls(page)).toContain(`${rated} close`);
  // The blind rises on the closed day and is gone.
  await expect(blind(page)).toBeHidden({ timeout: closingWait });
});

test('a press let go early leaves the day open and says so', async ({
  page,
}) => {
  const close = await mountRated(page, 'no-preference');
  const early = page.getByText('You let go early, so the day is still open.');

  // A click is a press let go at once.
  await close.click();
  await expect(early).toBeVisible();

  await pressOn(page, close);
  await expect.poll(() => holdOf(close)).toBeGreaterThan(wellBegun);
  await page.mouse.up();
  await expect(early).toBeVisible();
  // The blind runs back up.
  await expect(blind(page)).toBeHidden({ timeout: closingWait });
  await expect(close).toBeEnabled();
  await expect(page.getByText('This day is closed.')).toHaveCount(0);
  expect(await eveningCalls(page)).toBe(rated);
});

test('Enter closes the day without holding, and Escape stops it on the way', async ({
  page,
}) => {
  const close = await mountRated(page, 'no-preference');
  await close.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Closing. Press Escape to stop.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Stopped. The day is still open.')).toBeVisible();
  // Escape stopped the close. It did not also leave the day for its month.
  await expect(page.locator('html')).toHaveAttribute('data-route', '/');
  await expect(blind(page)).toBeHidden({ timeout: closingWait });
  expect(await eveningCalls(page)).toBe(rated);

  await page.keyboard.press('Enter');
  await expect(page.getByText('This day is closed.')).toBeVisible({
    timeout: closingWait,
  });
  // The keyboard is taken to the way back, which stands where the control did.
  await expect(
    page.getByRole('button', { name: 'Reopen the day' }),
  ).toBeFocused();
  expect(await eveningCalls(page)).toContain(`${rated} close`);
});

test('with reduced motion the hold fills its bar and closes with no blind', async ({
  page,
}) => {
  const close = await mountRated(page, 'reduce');
  await pressOn(page, close);
  await expect(
    page.getByText('Keep holding until the bar is full.'),
  ).toBeVisible();
  await expect.poll(() => holdOf(close)).toBeGreaterThan(wellBegun);
  await expect(blind(page)).toBeHidden();
  await expect(page.getByText('This day is closed.')).toBeVisible({
    timeout: closingWait,
  });
  await page.mouse.up();
  expect(await eveningCalls(page)).toContain(`${rated} close`);
});
