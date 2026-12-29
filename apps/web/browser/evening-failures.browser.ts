/**
 * The evening when the journal can't be reached: a rating whose save is lost,
 * and a day read again whose evening could not be read, neither of which
 * touches the writing between the evening's parts. The lost requests are
 * forced, as the real backend answers both.
 */

import { expect, test } from '@playwright/test';

import { eveningConnectionMessage } from '../src/features/journal/evening-failure.ts';
import {
  answeredCalls,
  choose,
  closeControl,
  eveningCallUrl,
  openDay,
  runDayOf,
  weekWindowOf,
} from './evening-days.ts';
import { scan } from './pages.ts';
import { signIn } from './sign-in.ts';

const unreadable =
  'The ratings, the report and what agents wrote could not be loaded.';

test('a lost rating falls back and says why, and an evening that could not be read comes and goes around the writing', async ({
  page,
}, testInfo) => {
  const day = runDayOf('2020-04-01', testInfo);
  const calls = answeredCalls(page, day);
  await signIn(page);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await openDay(page, day);
  const writing = page.getByRole('textbox', { name: 'Evening journal' });
  await writing.click();
  await page.keyboard.type('Still here');
  await writing.evaluate((element) => {
    element.dataset.mark = 'first';
  });
  await choose(page, 'Energy', 'Okay');
  await expect.poll(() => calls).toEqual(['read', 'rate:okay']);

  // A rating whose save is lost falls back to the stored one and says why,
  // beside the ratings and above the writing, not by the close.
  await page.route(eveningCallUrl('rate'), (route) => route.abort());
  await choose(page, 'Energy', 'Fresh');
  const failure = page.getByText(eveningConnectionMessage);
  await expect(failure).toBeVisible();
  await expect(failure).toHaveCount(1);
  await expect(page.getByRole('radio', { name: 'Fresh' })).not.toBeChecked();
  await expect(page.getByRole('radio', { name: 'Okay' })).toBeChecked();
  expect((await failure.boundingBox())?.y ?? 0).toBeLessThan(
    (await writing.boundingBox())?.y ?? 0,
  );
  await scan(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await scan(page);
  await page.unroute(eveningCallUrl('rate'));

  // The day read again without its evening leaves out the ratings, the
  // report and what agents wrote, and only those.
  await page.route(eveningCallUrl('read'), (route) => route.abort());
  await weekWindowOf(page, day).click();
  await expect(page.getByText(unreadable)).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'End of the day' }),
  ).toHaveCount(0);
  await scan(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await scan(page);
  await page.unroute(eveningCallUrl('read'));

  // Read again with its evening, the day shows the stored rating, and the
  // writing was never built anew.
  await weekWindowOf(page, day).click();
  await expect(page.getByRole('radio', { name: 'Okay' })).toBeChecked();
  await expect(page.getByText(unreadable)).toBeHidden();
  await expect(closeControl(page)).toHaveAccessibleDescription(
    'Answer all three ratings above to close the day.',
  );
  await expect(writing).toHaveText('Still here');
  await expect(writing).toHaveAttribute('data-mark', 'first');
});
