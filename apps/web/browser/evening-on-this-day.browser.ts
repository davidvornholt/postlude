/**
 * The day page ends on what was written on its date in earlier years: folded
 * to a line each, opened from anywhere on the line or from the keyboard,
 * without the years below jumping, and a line of its own where there is
 * nothing.
 */

import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import { agentTextLanguage } from '../src/features/journal/journal-language.ts';

import { headingOf, openDay } from './evening-days.ts';
import { largestRetreat, layoutRoundingTolerance } from './fold-motion.ts';
import { scan } from './pages.ts';
import { seedDays, signIn } from './sign-in.ts';

/** A note on a day with writing is in the writing's language. */
const noteLanguage = agentTextLanguage(false);

/** The day read, a year after the evening journeys' own 2020. */
const readDay = '2021-11-23';
const lastYear = '2020-11-23';
const threeYearsAgo = '2018-11-23';
/** A date no journey writes an earlier year of. */
const firstYearsDay = '0002-11-23';
const rememberedBrief = 'A made-up brief of a day spent packing for a trip.';

type Tops = ReadonlyArray<{ readonly pressed: number; readonly next: number }>;

const steady = (tops: Tops, direction: 1 | -1) => ({
  pressed: new Set(tops.map(({ pressed }) => pressed)).size,
  // The next year moves on in one direction only. It may settle back by
  // layout rounding, but not by anything more.
  retreat: largestRetreat(
    tops.map(({ next }) => next),
    direction,
  ),
  // And no single frame carries it most of the way.
  largestStep: Math.max(
    ...tops.map(({ next }, index) =>
      Math.abs(next - (tops[index - 1]?.next ?? next)),
    ),
  ),
  travel: Math.abs((tops.at(-1)?.next ?? 0) - (tops[0]?.next ?? 0)),
});

/**
 * A year opens and folds without the years below it jumping: folded words
 * that vanished before the year grew would show as the next year moving back
 * up for a frame.
 */
const expectFoldsWithoutJumping = async (
  page: playwright.Page,
  region: playwright.Locator,
): Promise<void> => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await region
    .getByRole('heading', { level: 3 })
    .first()
    .scrollIntoViewIfNeeded();
  /** Where the first year and the next sit on every frame for a while after the first is pressed. */
  const pressAndTrack = (): Promise<Tops> =>
    region.evaluate(
      (section) =>
        new Promise((resolve) => {
          const [pressed, next] = Array.from(
            section.querySelectorAll('ul > li h3'),
          );
          const tops: Array<{ pressed: number; next: number }> = [];
          const start = performance.now();
          const read = () => {
            tops.push({
              next: next?.getBoundingClientRect().top ?? 0,
              pressed: pressed?.getBoundingClientRect().top ?? 0,
            });
            if (performance.now() - start < 500) {
              requestAnimationFrame(read);
            } else {
              resolve(tops);
            }
          };
          read();
          pressed?.closest('li')?.querySelector('button')?.click();
          requestAnimationFrame(read);
        }),
    );
  const allSettled = () =>
    page.evaluate(() =>
      Promise.all(document.getAnimations().map(({ finished }) => finished)),
    );
  const opening = steady(await pressAndTrack(), 1);
  expect(opening.pressed).toBe(1);
  expect(opening.retreat).toBeLessThanOrEqual(layoutRoundingTolerance);
  expect(opening.travel).toBeGreaterThan(0);
  expect(opening.largestStep).toBeLessThan(opening.travel / 2);
  // On a busy machine the year may still be opening after the frames above,
  // and folding it then would count the rest of its opening as a jump.
  await allSettled();
  const folding = steady(await pressAndTrack(), -1);
  expect(folding.pressed).toBe(1);
  expect(folding.retreat).toBeLessThanOrEqual(layoutRoundingTolerance);
  expect(folding.largestStep).toBeLessThan(folding.travel / 2);
  await allSettled();
};

test('the same date in earlier years waits folded below the day, and opens from its line or the keyboard without the years below jumping', async ({
  page,
}) => {
  await signIn(page);
  await seedDays(page, [
    {
      date: lastYear,
      entry: { journalMarkdown: 'A long walk by the river after the rain.' },
    },
    {
      date: threeYearsAgo,
      entry: {
        journalMarkdown: 'Packed for the trip and called home.',
        scriptureMarkdown: 'Slow to anger, and quick to listen.',
        scriptureReference: 'Patience',
      },
      note: {
        status: 'ready',
        note: 'A made-up note on a day of packing.',
        brief: rememberedBrief,
        model: 'Browser journeys note model',
        basedOnRevision: 1,
        generatedAt: '2018-11-23T21:00:00.000Z',
      },
    },
  ]);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await openDay(page, readDay);
  const region = page.getByRole('region', { name: 'On this day' });
  const oneYear = region.getByRole('listitem').filter({ hasText: '2020' });
  const threeYears = region.getByRole('listitem').filter({ hasText: '2018' });

  // Folded, each year is one line: the year, its first words and the way to
  // that day.
  await expect(
    oneYear.getByRole('heading', { level: 3, name: '2020' }),
  ).toBeVisible();
  await expect(oneYear).toContainText('A long walk by the river');
  await expect(
    oneYear.getByRole('link', { name: `Open ${headingOf(lastYear)}` }),
  ).toHaveAttribute('href', `/day/${lastYear}`);
  // A year with a brief shows it instead, and is still opened by its date.
  const brief = threeYears.getByText(rememberedBrief).first();
  await expect(brief).toBeVisible();
  await expect(brief).toHaveAttribute('lang', noteLanguage);
  await expect(
    threeYears.getByRole('button', {
      name: `Show ${headingOf(threeYearsAgo)}`,
    }),
  ).toHaveAttribute('aria-expanded', 'false');
  await expect(threeYears.getByText('Packed for the trip')).toBeHidden();
  await scan(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await scan(page);

  await expectFoldsWithoutJumping(page, region);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  // A press anywhere on the line opens the year, not only one on its
  // chevron, and then the year's words are read in full under the line.
  const year = oneYear.getByRole('heading');
  const line = await year.boundingBox();
  await page.mouse.click((line?.x ?? 0) + 2, (line?.y ?? 0) + 2);
  await expect(
    oneYear.getByRole('button', { name: `Hide ${headingOf(lastYear)}` }),
  ).toHaveAttribute('aria-expanded', 'true');
  await expect(
    oneYear
      .locator('.journal-prose')
      .getByText('A long walk by the river after the rain.'),
  ).toBeVisible();
  // The line gives up its first words to the year that now shows them.
  await expect(
    oneYear.getByText('A long walk by the river').filter({ visible: true }),
  ).toHaveCount(1);

  // The keyboard opens a year the same way, and a topic is read as one.
  await threeYears.getByRole('button').focus();
  await page.keyboard.press('Enter');
  await expect(threeYears.getByText('Patience', { exact: true })).toBeVisible();
  await expect(
    threeYears
      .locator('.journal-prose')
      .getByText('Slow to anger, and quick to listen.'),
  ).toBeVisible();
  await expect(
    threeYears.locator('.journal-prose').getByText('Packed for the trip'),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await scan(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await scan(page);

  // A date with nothing from earlier years says so in a line.
  await openDay(page, firstYearsDay);
  await expect(region).toContainText(
    'Nothing was written on this date in an earlier year.',
  );
  await expect(region.getByRole('listitem')).toHaveCount(0);
});
