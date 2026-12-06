import { expect, test } from '@playwright/test';

import { eveningConnectionMessage } from '../src/features/journal/evening-failure.ts';
import {
  choose,
  closeDay,
  eveningCalls,
  holdEveningCalls,
  mountEvening,
  noteModel,
  readyBriefText,
  readyNoteText,
  releaseEveningCalls,
  reloadDay,
  revisitDay,
  scanPage,
} from './evening-flow-test-support.ts';

const colorSchemes = ['light', 'dark'] as const;

test('rating the day never moves what follows the close hint, even where it wraps', async ({
  page,
}) => {
  // At the narrowest phone width the longest hint takes two lines.
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountEvening(page, 'report');
  const close = page.getByRole('button', { name: 'Close the day' });
  const hintId = await close.getAttribute('aria-describedby');
  const hintLine = page.locator(`[id="${hintId}"]`).locator('..');
  const height = (await hintLine.boundingBox())?.height;

  await choose(page, 'Energy', 'Okay');
  await choose(page, 'Progress', 'Solid');

  await expect(close).toBeEnabled();
  expect((await hintLine.boundingBox())?.height).toBe(height);
});

for (const colorScheme of colorSchemes) {
  test(`an evening is rated, closed and given its note in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await mountEvening(page, 'report');

    const close = page.getByRole('button', { name: 'Close the day' });
    await expect(close).toBeDisabled();
    // Each row's choices sit under its name on a phone, never past the edge.
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await expect(close).toHaveAccessibleDescription(
      'Rate energy and progress above to close the day.',
    );
    await scanPage(page);

    // The arrow keys move between the choices and save each one.
    await page.getByRole('radio', { name: 'Drained' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('radio', { name: 'Okay' })).toBeChecked();
    await expect(close).toHaveAccessibleDescription(
      'Rate progress above to close the day.',
    );

    await choose(page, 'Progress', 'Solid');
    await choose(page, 'Would you repeat this day?', 'Partly');
    await expect(page.getByRole('radio', { name: 'Partly' })).toBeChecked();
    // The optional answer is undone by choosing it again, so nothing appears
    // beside it and moves the page.
    const repeat = page.getByRole('group', {
      name: 'Would you repeat this day?',
    });
    const heightBefore = (await repeat.boundingBox())?.height;
    await choose(page, 'Would you repeat this day?', 'Partly');
    await expect(page.getByRole('radio', { name: 'Partly' })).not.toBeChecked();
    expect((await repeat.boundingBox())?.height).toBe(heightBefore);
    // Space does the same from the keyboard: it chooses the answer, and on the
    // chosen answer it clears it, leaving the focus where it was and no answer
    // in the group reported as checked.
    const partly = repeat.getByRole('radio', { name: 'Partly' });
    await partly.focus();
    await page.keyboard.press('Space');
    await expect(partly).toBeChecked();
    await page.keyboard.press('Space');
    await expect(partly).not.toBeChecked();
    await expect(partly).toBeFocused();
    await expect(repeat.getByRole('radio', { checked: true })).toHaveCount(0);
    // A Space held long enough to repeat still only clears it.
    await page.keyboard.press('Space');
    await expect(partly).toBeChecked();
    await page.keyboard.down('Space');
    await page.keyboard.down('Space');
    await page.keyboard.up('Space');
    await expect(partly).not.toBeChecked();
    await expect(close).toBeEnabled();

    await closeDay(page);
    await expect(page.getByText('This day is closed.')).toBeVisible();
    // A closed day states its ratings and no longer offers them.
    await expect(page.getByRole('radio')).toHaveCount(0);
    await expect(
      page.getByRole('definition').filter({ hasText: 'Okay' }),
    ).toBeVisible();
    await expect(
      page.getByText('An agent is writing a note on this day.'),
    ).toBeVisible();
    await scanPage(page);

    // The page looks again on its own and shows the note once it is written.
    await expect(page.getByText(readyNoteText)).toBeVisible({ timeout: 8000 });
    await expect(
      page.getByText(`Written by an agent, ${noteModel}`, { exact: true }),
    ).toBeVisible();
    await expect(page.getByText(readyNoteText)).toHaveAttribute('lang', 'en');
    await expect(
      page.getByText(`In brief, written by an agent, ${noteModel}`),
    ).toBeVisible();
    await expect(page.getByText(readyBriefText)).toHaveAttribute('lang', 'en');
    expect(await eveningCalls(page)).toBe(
      [
        'rate:energy=okay rate:progress=solid',
        // A press, then Space, then a held Space choose the answer and clear it.
        ...Array.from(
          { length: 3 },
          () => 'rate:repeatDay=partly rate:repeatDay=null',
        ),
        'close read',
      ].join(' '),
    );
    await scanPage(page);

    await page.getByRole('button', { name: 'Reopen the day' }).click();
    await expect(close).toBeEnabled();
    await expect(page.getByRole('radio', { name: 'Okay' })).toBeEnabled();
    await expect(page.getByText(readyNoteText)).toBeVisible();
  });

  test(`a day closed before agent notes were set up reads calmly in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await mountEvening(page, 'notConfigured');

    const notSetUp = page.getByText('Agent notes are not set up yet');
    await expect(notSetUp).toBeVisible();
    await expect(page.getByText('This day is closed.')).toBeVisible();
    await scanPage(page);

    await page.getByRole('button', { name: 'Ask for a note' }).click();
    await expect(
      page.getByText('An agent is writing a note on this day.'),
    ).toBeVisible();
    await expect(notSetUp).toBeVisible({ timeout: 8000 });
    expect(await eveningCalls(page)).toBe('regenerate read');
  });

  test(`a note the writing moved past says so in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await mountEvening(page, 'stale');

    await expect(
      page.getByText('The writing changed after this note was written.'),
    ).toBeVisible();
    await expect(page.getByText(readyNoteText)).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Ask for a new note' }),
    ).toBeVisible();
    await scanPage(page);
  });

  test(`a rating that could not be saved falls back and says why in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await mountEvening(page, 'failingRatings');

    await choose(page, 'Energy', 'Fresh');
    const failure = page.getByText(eveningConnectionMessage);
    await expect(failure).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Fresh' })).not.toBeChecked();
    // It says so beside the ratings, above the writing, not by the close.
    await expect(failure).toHaveCount(1);
    const failureTop = (await failure.boundingBox())?.y ?? 0;
    const writingTop =
      (
        await page
          .getByRole('textbox', { name: 'Evening journal' })
          .boundingBox()
      )?.y ?? 0;
    expect(failureTop).toBeLessThan(writingTop);
    await scanPage(page);
  });

  test(`an evening that could not be read leaves the writing alone in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await mountEvening(page, 'unavailable');

    await expect(
      page.getByText('The ratings, report and agent note could not be loaded.'),
    ).toBeVisible();
    await expect(page.getByRole('radio')).toHaveCount(0);
    await scanPage(page);
  });
}

test('the evening comes and goes around the writing without building it anew', async ({
  page,
}) => {
  await mountEvening(page, 'report');
  const writing = page.getByRole('textbox', { name: 'Evening journal' });
  await writing.click();
  await page.keyboard.type('Still here');
  await writing.evaluate((element) => {
    element.dataset.mark = 'first';
  });
  await choose(page, 'Energy', 'Okay');

  await reloadDay(page, 'unavailable');
  await expect(
    page.getByText('The ratings, report and agent note could not be loaded.'),
  ).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'End of the day' }),
  ).toHaveCount(0);

  await reloadDay(page, 'read');
  await expect(page.getByRole('radio', { name: 'Okay' })).toBeChecked();
  await expect(
    page.getByRole('button', { name: 'Close the day' }),
  ).toHaveAccessibleDescription('Rate progress above to close the day.');
  await expect(writing).toHaveText('Still here');
  await expect(writing).toHaveAttribute('data-mark', 'first');
});

test('a rating chosen after coming back to the day outlasts the ones before it', async ({
  page,
}) => {
  await mountEvening(page, 'report');
  await holdEveningCalls(page, 'rate:energy=okay');
  await choose(page, 'Energy', 'Okay');
  await choose(page, 'Energy', 'Fresh');
  await revisitDay(page);
  await choose(page, 'Energy', 'Drained');
  await releaseEveningCalls(page, 'rate:energy=okay');

  // The page that came back reads the evening once the earlier choices have
  // landed, and its own choice follows them.
  await expect
    .poll(() => eveningCalls(page))
    .toBe('rate:energy=okay read rate:energy=fresh read rate:energy=drained');
  await revisitDay(page);
  await expect(page.getByRole('radio', { name: 'Drained' })).toBeChecked();
});

test('coming back to a day shows the calls that landed while it was read again', async ({
  page,
}) => {
  // With reduced motion the day closes at once, with no blind to wait for.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountEvening(page, 'report');
  await holdEveningCalls(page, 'rate:energy=okay');
  await choose(page, 'Energy', 'Okay');
  await choose(page, 'Energy', 'Fresh');
  await choose(page, 'Progress', 'Solid');
  await closeDay(page);

  // The day is read again while Okay is on its way, and that read answers only
  // once Okay and every call behind it have landed.
  await holdEveningCalls(page, 'read');
  const revisited = revisitDay(page);
  await expect.poll(() => eveningCalls(page)).toBe('rate:energy=okay read');
  await releaseEveningCalls(page, 'rate:energy=okay');
  await expect(page.getByText('This day is closed.')).toBeVisible();
  await releaseEveningCalls(page, 'read');
  await revisited;

  // The page it replaced was still waiting to look at its note, so the note is
  // the returning page's and the checks after it are about that page.
  await expect(
    page.getByText(`Written by an agent, ${noteModel}`, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('definition').filter({ hasText: 'Fresh' }),
  ).toBeVisible();
  await expect(page.getByText('This day is closed.')).toBeVisible();
  await expect
    .poll(() => eveningCalls(page))
    .toBe(
      'rate:energy=okay read rate:energy=fresh rate:progress=solid close read',
    );
});

test('a late answer about an earlier note does not replace the one asked for since', async ({
  page,
}) => {
  // With reduced motion the day closes at once, with no blind to wait for.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountEvening(page, 'report');
  await choose(page, 'Energy', 'Okay');
  await choose(page, 'Progress', 'Solid');
  await holdEveningCalls(page, 'read');
  await closeDay(page);

  // The page looks at the note once it is written, but the answer is slow,
  // and meanwhile the day is reopened and closed, which asks for a new note.
  await expect
    .poll(() => eveningCalls(page), { timeout: 8000 })
    .toBe('rate:energy=okay rate:progress=solid close read');
  await page.getByRole('button', { name: 'Reopen the day' }).click();
  await closeDay(page);
  await expect(page.getByText('This day is closed.')).toBeVisible();
  await releaseEveningCalls(page, 'read');

  await expect
    .poll(() => eveningCalls(page), { timeout: 8000 })
    .toBe('rate:energy=okay rate:progress=solid close read reopen close read');
  await expect(
    page.getByText(`Written by an agent, ${noteModel}`, { exact: true }),
  ).toBeVisible();
});
