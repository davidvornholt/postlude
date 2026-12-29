/**
 * Rating a past day, closing it, and what an agent writes about it, a Sunday's
 * note on its week included: written, outrun by the writing, or not written
 * because no agent is set up, which in this suite none ever is. Texts that were
 * written are seeded.
 */

import { expect, test } from '@playwright/test';
import { notConfiguredMessage } from '../src/features/journal/evening-messages.ts';
import { agentTextLanguage } from '../src/features/journal/journal-language.ts';
import {
  answeredCalls,
  choose,
  closeControl,
  closeDay,
  closedLine,
  holdCalls,
  notSetUp,
  openDay,
  pendingNote,
  runDayOf,
} from './evening-days.ts';
import { scan } from './pages.ts';
import { seedDays, signIn } from './sign-in.ts';

/** A note on a day with writing is in the writing's language. */
const noteLanguage = agentTextLanguage(false);

const needsAllThree = 'Answer all three ratings above to close the day.';
const noteModel = 'Browser journeys note model';
const dayNoteText = 'A made-up note about a made-up day.';
const weekNoteText = 'A made-up note about a made-up week.';
const briefText = 'A made-up brief of a made-up day.';
const closedAt = '2020-03-20T21:00:00.000Z';
const closed = {
  energy: 'okay',
  progress: 'solid',
  repeatDay: 'partly',
  closedAt,
} as const;
const readyNote = {
  status: 'ready',
  brief: briefText,
  model: noteModel,
  generatedAt: closedAt,
} as const;

test('a day is rated from the keyboard and the pointer, closed, and told its brief could not be written', async ({
  page,
}, testInfo) => {
  const day = runDayOf('2020-03-02', testInfo);
  const calls = answeredCalls(page, day);
  await signIn(page);
  // At the narrowest phone width the longest hint takes two lines.
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await openDay(page, day);

  const close = closeControl(page);
  await expect(close).toBeDisabled();
  await expect(close).toHaveAccessibleDescription(needsAllThree);
  const hintId = await close.getAttribute('aria-describedby');
  const hintLine = page.locator(`[id="${hintId}"]`).locator('..');
  const hintHeight = (await hintLine.boundingBox())?.height;
  // Each row's choices sit under its name on a phone, never past the edge.
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await scan(page);

  // The arrow keys move between the choices and save each one.
  await page.getByRole('radio', { name: 'Drained' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Okay' })).toBeChecked();
  await choose(page, 'Progress', 'Solid');
  // Energy and progress alone don't close the day: it waits for all three.
  await expect(close).toBeDisabled();
  await expect(close).toHaveAccessibleDescription(needsAllThree);
  await choose(page, 'Would you repeat this day?', 'Partly');
  await expect(page.getByRole('radio', { name: 'Partly' })).toBeChecked();
  // Choosing the chosen answer again keeps it, as a radio button does.
  await choose(page, 'Would you repeat this day?', 'Partly');
  await expect(page.getByRole('radio', { name: 'Partly' })).toBeChecked();
  await expect(close).toBeEnabled();
  // Rating never moves what follows the hint, even where it wraps.
  expect((await hintLine.boundingBox())?.height).toBe(hintHeight);

  await page.setViewportSize({ width: 1280, height: 720 });
  const completion = await holdCalls(page, day, (call) => call === 'read');
  await closeDay(page);
  await expect(closedLine(page)).toBeVisible();
  // A closed day states its ratings and no longer offers them.
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(
    page.getByRole('definition').filter({ hasText: 'Okay' }),
  ).toBeVisible();
  await expect(pendingNote(page)).toBeVisible();
  await scan(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await scan(page);

  // Release the completion only after checking the pending state.
  await completion.releaseAll();
  await expect(notSetUp(page)).toBeVisible();
  await expect(pendingNote(page)).toBeHidden();
  await expect
    .poll(() => calls)
    .toEqual([
      'read',
      'rate:okay',
      'rate:solid',
      'rate:partly',
      'close',
      'read',
    ]);
  await scan(page);

  // The closed day is stored, and reopening it keeps what is said about its brief.
  await page.reload();
  await expect(closedLine(page)).toBeVisible();
  await expect(notSetUp(page)).toBeVisible();
  await page.getByRole('button', { name: 'Reopen the day' }).click();
  await expect(close).toBeEnabled();
  await expect(page.getByRole('radio', { name: 'Okay' })).toBeEnabled();
  await expect(page.getByRole('radio', { name: 'Okay' })).toBeChecked();
  await expect(notSetUp(page)).toBeVisible();
});

test('what an agent wrote about a closed day reads as written, as outrun by the writing, or as not set up, in both colour schemes', async ({
  page,
}) => {
  const written = '2020-03-20';
  const outrun = '2020-03-21';
  const notConfigured = '2020-03-22';
  await signIn(page);
  await seedDays(page, [
    {
      date: written,
      entry: { journalMarkdown: 'A made-up evening.' },
      rating: closed,
      note: { ...readyNote, dayNote: dayNoteText, basedOnRevision: 1 },
    },
    {
      date: outrun,
      entry: { journalMarkdown: 'Writing saved after the note.' },
      rating: closed,
      note: { ...readyNote, basedOnRevision: 0 },
    },
    {
      date: notConfigured,
      rating: closed,
      note: {
        status: 'failed',
        error: notConfiguredMessage,
        requestedAt: closedAt,
      },
    },
  ]);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });

  await openDay(page, written);
  await expect(closedLine(page)).toBeVisible();
  // A day keeps the note agents wrote before they wrote one a week.
  await expect(page.getByText(dayNoteText)).toHaveAttribute(
    'lang',
    noteLanguage,
  );
  await expect(
    page.getByText(`In brief, written by an agent, ${noteModel}`),
  ).toBeVisible();
  await expect(page.getByText(briefText)).toHaveAttribute('lang', noteLanguage);
  // The evening's first words are on the page once, in the open writing or on
  // the folded line.
  const evening = page.getByRole('region', { name: 'Evening' });
  const firstWords = evening
    .getByText('A made-up evening.')
    .filter({ visible: true });
  const editor = evening.getByRole('textbox', { name: 'Evening journal' });
  await expect(editor).toBeVisible();
  await expect(firstWords).toHaveCount(1);
  await evening.getByRole('button', { name: 'Hide the evening' }).click();
  await expect(editor).toBeHidden();
  await expect(firstWords).toHaveCount(1);
  await evening.getByRole('button', { name: 'Show the evening' }).click();
  await expect(editor).toBeVisible();
  await scan(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await scan(page);

  await openDay(page, outrun);
  await expect(
    page.getByText('The writing changed after the day in brief was written.'),
  ).toBeVisible();
  await expect(page.getByText(briefText)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Ask for a new brief' }),
  ).toBeVisible();
  await scan(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await scan(page);

  // A Sunday closed before an agent was set up reads calmly, and asking again
  // waits on the agent and then says the same.
  await openDay(page, notConfigured);
  await expect(notSetUp(page)).toBeVisible();
  await expect(closedLine(page)).toBeVisible();
  await scan(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await scan(page);
  const calls = answeredCalls(page, notConfigured);
  const completion = await holdCalls(
    page,
    notConfigured,
    (call) => call === 'read',
  );
  await page.getByRole('button', { name: 'Ask for a note' }).click();
  await expect(pendingNote(page)).toBeVisible();
  await completion.releaseAll();
  await expect(notSetUp(page)).toBeVisible();
  await expect.poll(() => calls).toEqual(['regenerate', 'read']);
});

test("a week's note stands on the Sunday that ends the week, in both colour schemes", async ({
  page,
}) => {
  const sunday = '2020-03-29';
  await signIn(page);
  await seedDays(page, [
    {
      date: sunday,
      entry: { journalMarkdown: 'A made-up Sunday.' },
      rating: closed,
      note: { ...readyNote, weekNote: weekNoteText, basedOnRevision: 1 },
    },
  ]);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await openDay(page, sunday);
  await expect(
    page.getByRole('heading', { level: 2, name: 'Week note' }),
  ).toBeVisible();
  await expect(page.getByText(weekNoteText)).toHaveAttribute(
    'lang',
    noteLanguage,
  );
  await expect(
    page.getByText(`Written by an agent, ${noteModel}`, { exact: true }),
  ).toBeVisible();
  await scan(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await scan(page);
});
