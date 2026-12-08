import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { JournalDate } from '../src/features/journal/journal-day.ts';
import { journalLanguage } from '../src/features/journal/journal-language.ts';
import { scan } from './pages.ts';
import { seedDays, signIn } from './sign-in.ts';
import { field, openDay, savedWhen, writingDay } from './writing-pages.ts';

const utcNoon = (date: JournalDate) => new Date(`${date}T12:00:00Z`);

/** The stops of the week a day stands in: its step back, its days, its step on. */
const weekStops = (date: JournalDate): ReadonlyArray<string | RegExp> => {
  const day = utcNoon(date);
  const monday = new Date(day);
  monday.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, index) => {
    const shown = new Date(monday);
    shown.setUTCDate(monday.getUTCDate() + index);
    const name = `${shown.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })} ${shown.getUTCDate()}`;
    // Each day goes on to say its month and what was written on it.
    return new RegExp(`^${name}, `, 'u');
  });
  return ['Previous week', ...days, 'Next week'];
};

/** What the focused control is called, the way the page names it. */
const focusedName = (page: playwright.Page) =>
  page.evaluate(() => {
    const element = document.activeElement;
    if (!(element instanceof HTMLElement)) {
      return '';
    }
    const labelledBy = element.getAttribute('aria-labelledby');
    const name =
      element.getAttribute('aria-label') ??
      (labelledBy === null
        ? undefined
        : document.querySelector(`#${CSS.escape(labelledBy)}`)?.textContent) ??
      (element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement
        ? element.labels?.[0]?.textContent
        : undefined) ??
      element.textContent ??
      '';
    const legend =
      element instanceof HTMLInputElement && element.type === 'radio'
        ? element.closest('fieldset')?.querySelector('legend')?.textContent
        : undefined;
    const said = name.replaceAll(/\s+/gu, ' ').trim();
    return legend === undefined || legend === null
      ? said
      : `${legend}: ${said}`;
  });

test('a day is written by keyboard alone, in the order the page reads, and keeps its words', async ({
  page,
}, testInfo) => {
  const date = writingDay(testInfo, 7);
  await signIn(page);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await openDay(page, date);
  const month = utcNoon(date).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  // The way around the journal and past it, then the week, then the way back to the month and the copy. Each part's
  // tools take one stop ahead of its writing, and the day is rated before it
  // is written about, one stop per scale.
  const expected = [
    'Skip to content',
    'Postlude',
    'Today',
    'Calendar',
    'Insights',
    'Search',
    ...weekStops(date),
    `${month} in the calendar`,
    'Copy day as Markdown',
    'Bold',
    'Passage or topic',
    'Read Proverbs 12:5-13 on bibleserver.com',
    'Morning scripture notes',
    'Energy: Drained',
    'Progress: Little',
    'Would you repeat this day?: No',
    'Bold',
    'Evening journal',
  ];
  const visited: Array<string> = [];
  const toolsShown: Array<boolean> = [];
  let morningSaved: Promise<playwright.Response> | undefined;
  let morningSavedOk: boolean | undefined;
  let eveningSaved: Promise<playwright.Response> | undefined;
  while (visited.at(-1) !== 'Evening journal' && visited.length < 40) {
    await page.keyboard.press('Tab');
    const name = await focusedName(page);
    visited.push(name);
    if (name === 'Energy: Drained') {
      // The morning's words are saved while the first scale has focus,
      // which draws the page again under it.
      morningSavedOk = (await morningSaved)?.ok();
      await page.waitForFunction(
        () => document.querySelector('[data-save-status="saving"]') === null,
      );
    } else if (name === 'Bold') {
      toolsShown.push(
        await page
          .getByRole('toolbar')
          .filter({ has: page.locator(':focus') })
          .isVisible(),
      );
    } else if (name === 'Passage or topic') {
      await page.keyboard.type('Proverbs 12:5-13');
    } else if (name === 'Morning scripture notes') {
      morningSaved = savedWhen(page, (body) =>
        body.includes('Mercy arrived this morning.'),
      );
      await page.keyboard.type('Mercy arrived this morning.');
    } else if (name === 'Evening journal') {
      eveningSaved = savedWhen(page, (body) =>
        body.includes('A quiet evening ended well.'),
      );
      await page.keyboard.type('A quiet evening ended well.');
    }
  }
  expect(visited).toEqual(
    expected.map((name) =>
      typeof name === 'string' ? name : expect.stringMatching(name),
    ),
  );
  expect(morningSavedOk).toBe(true);
  // The tools show when focus reaches them.
  expect(toolsShown).toEqual([true, true]);
  const morning = field(page, 'Morning scripture notes');
  const evening = field(page, 'Evening journal');
  await expect(morning).toHaveAttribute('aria-multiline', 'true');
  await expect(evening).toHaveAttribute('aria-multiline', 'true');
  await page.keyboard.press('Tab');
  expect((await eveningSaved)?.ok()).toBe(true);
  await expect(page.getByText('Autosave on', { exact: true })).toBeVisible();
  await scan(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await scan(page);

  await page.reload();
  await expect(field(page, 'Passage or topic')).toHaveValue('Proverbs 12:5-13');
  await expect(morning).toHaveText('Mercy arrived this morning.');
  await expect(evening).toHaveText('A quiet evening ended well.');
});

// Long enough to wrap at every width the journeys run at.
const longTopic =
  'The Sermon on the Mount, read slowly, with the beatitudes and the salt and light that follow them';

// In page order. The evening is the day's own text and is set a size above
// the morning's notes.
const expectedSettings = [
  { fontSize: '18px', lineHeight: '28px', minHeight: '112px' },
  { fontSize: '20px', lineHeight: '32px', minHeight: '384px' },
].map((setting) => ({
  ...setting,
  lang: journalLanguage,
  whiteSpace: 'pre-wrap',
}));

const writingSettings = (areas: playwright.Locator) =>
  areas.evaluateAll((elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element);
      return {
        fontSize: style.fontSize,
        lang: element.getAttribute('lang'),
        lineHeight: style.lineHeight,
        minHeight: style.minHeight,
        whiteSpace: style.whiteSpace,
      };
    }),
  );

const fieldGeometry = (passage: playwright.Locator) =>
  passage.evaluate((element) => ({
    clientHeight: element.clientHeight,
    height: element.getBoundingClientRect().height,
    lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight),
    scrollHeight: element.scrollHeight,
  }));

/** The day's two places to write, without On this day beside them. */
const writingRegions = /^(?:Morning scripture|Evening)$/u;

/** Keeps the page's scripts from loading, so it stays as the server drew it. */
const withoutScripts = (route: playwright.Route) =>
  route.request().resourceType() === 'script'
    ? route.abort()
    : route.fallback();

test('the first paint sets the writing as the live page does, a long topic wraps, and the passage stays one paragraph', async ({
  page,
}, testInfo) => {
  const date = writingDay(testInfo, 8);
  await signIn(page);
  await seedDays(page, [{ date, entry: { scriptureReference: longTopic } }]);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  await page.route('**/*', withoutScripts);
  await page.goto(`/day/${date}`);
  const passage = field(page, 'Passage or topic');
  const firstPaint = await fieldGeometry(passage);
  // The prompts wear the prose recipe too, but stand beside the writing. On
  // this day may show another journey's day of an earlier year in it as well.
  expect(
    await writingSettings(
      page
        .getByRole('region', { name: writingRegions })
        .locator('.journal-prose:not([aria-hidden])'),
    ),
  ).toEqual(expectedSettings);
  await page.unroute('**/*', withoutScripts);

  await openDay(page, date);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(
    await writingSettings(
      page.locator(
        '[role="textbox"][aria-label="Morning scripture notes"], [role="textbox"][aria-label="Evening journal"]',
      ),
    ),
  ).toEqual(expectedSettings);
  await expect(passage).toHaveValue(longTopic);
  await expect(page.getByText('Kept as a topic')).toBeVisible();
  // Every line shows, the field is as tall as it was drawn before hydration,
  // and nothing runs past the edge of the page.
  const hydrated = await fieldGeometry(passage);
  expect(hydrated.height).toBeGreaterThanOrEqual(2 * hydrated.lineHeight);
  expect(hydrated.scrollHeight).toBeLessThanOrEqual(hydrated.clientHeight);
  expect(hydrated.height).toBe(firstPaint.height);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    ),
  ).toBe(false);
  await scan(page);

  await passage.fill('');
  const oneLine = await fieldGeometry(passage);
  expect(oneLine.height).toBeLessThan(2 * oneLine.lineHeight);
  // A line break put in with other text becomes a space, and the caret stays
  // after what was put in.
  await passage.focus();
  await page.keyboard.type('Grace truth');
  await page.keyboard.press('Home');
  for (const _ of 'Grace') {
    await page.keyboard.press('ArrowRight');
  }
  await page.keyboard.insertText('\nand');
  await page.keyboard.type(',');
  await expect(passage).toHaveValue('Grace and, truth');
  await passage.fill('Light\n\n  and salt\n');
  await expect(passage).toHaveValue('Light and salt ');
  // Enter leaves the field instead of starting a second line.
  await page.keyboard.press('Enter');
  await expect(passage).not.toBeFocused();
  await expect(passage).toHaveValue('Light and salt ');
  expect((await fieldGeometry(passage)).height).toBe(oneLine.height);
});
