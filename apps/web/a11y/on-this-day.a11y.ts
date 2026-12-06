import { expect, test } from '@playwright/test';

import { buildDayPageFixture } from './day-page-fixture-build.ts';
import type { DayPageFixtureConfig } from './day-page-fixture-contract.ts';
import { fixtureConfig, mountFixture } from './day-page-mount.ts';
import { mountDayPage, scan } from './day-page-test-support.ts';
import { largestRetreat, layoutRoundingTolerance } from './fold-motion.ts';

const colorSchemes = ['light', 'dark'] as const;
const lastYearDate = 'Tuesday, August 26, 2025';
const rememberedBrief = 'A synthetic brief of a day spent packing for a trip.';

const rememberedConfig: DayPageFixtureConfig = {
  ...fixtureConfig(['stored'], ''),
  anniversaries: [
    {
      date: '2025-08-26',
      journalMarkdown: 'A long walk by the river after the rain.',
      scriptureMarkdown: '',
      yearsAgo: 1,
      words: 9,
    },
    {
      date: '2024-08-26',
      journalMarkdown: '',
      scriptureMarkdown: 'Slow to anger, and quick to listen.',
      scriptureTopic: 'Patience',
      yearsAgo: 2,
      words: 7,
    },
    {
      date: '2023-08-26',
      journalMarkdown: 'Packed for the trip and called home.',
      scriptureMarkdown: '',
      yearsAgo: 3,
      words: 7,
      brief: { text: rememberedBrief, lang: 'en' },
    },
  ],
};
const rememberedAssets = await buildDayPageFixture(rememberedConfig);

const rememberedRegion = (page: Parameters<typeof scan>[0]) =>
  page.getByRole('region', { name: 'On this day' });

for (const colorScheme of colorSchemes) {
  test(`the same date in earlier years waits folded below the day in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await mountFixture(page, rememberedConfig, rememberedAssets);
    const region = rememberedRegion(page);
    const lastYear = region.getByRole('listitem').filter({ hasText: '2025' });

    // Folded, each year is one line: the year, its first words and the way
    // to that day.
    await expect(
      lastYear.getByRole('heading', { level: 3, name: '2025' }),
    ).toBeVisible();
    await expect(lastYear).toContainText('A long walk by the river');
    await expect(
      lastYear.getByRole('link', { name: `Open ${lastYearDate}` }),
    ).toHaveAttribute('href', '/day/2025-08-26');
    // A year with a brief shows it instead, and is still opened by its date.
    const threeYears = region.getByRole('listitem').filter({ hasText: '2023' });
    const brief = threeYears.getByText(rememberedBrief).first();
    await expect(brief).toBeVisible();
    await expect(brief).toHaveAttribute('lang', 'en');
    await expect(
      threeYears.getByRole('button', {
        name: 'Show Saturday, August 26, 2023',
      }),
    ).toHaveAttribute('aria-expanded', 'false');
    await expect(threeYears.getByText('Packed for the trip')).toBeHidden();
    await scan(page);

    // A press anywhere on the line opens the year, not only one on its
    // chevron, and then the year's words are read in full under the line.
    const year = lastYear.getByRole('heading');
    await year.scrollIntoViewIfNeeded();
    const line = await year.boundingBox();
    await page.mouse.click((line?.x ?? 0) + 2, (line?.y ?? 0) + 2);
    await expect(
      lastYear.getByRole('button', { name: `Hide ${lastYearDate}` }),
    ).toHaveAttribute('aria-expanded', 'true');
    await expect(
      lastYear
        .locator('.journal-prose')
        .getByText('A long walk by the river after the rain.'),
    ).toBeVisible();

    // The keyboard opens a year the same way, and a topic is read as one.
    const twoYears = region.getByRole('listitem').filter({ hasText: '2024' });
    await twoYears.getByRole('button').focus();
    await page.keyboard.press('Enter');
    await expect(twoYears.getByText('Patience', { exact: true })).toBeVisible();
    await expect(
      twoYears
        .locator('.journal-prose')
        .getByText('Slow to anger, and quick to listen.'),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await scan(page);
  });
}

test('a date with nothing from earlier years says so in a line', async ({
  page,
}) => {
  await mountDayPage(page, ['stored']);
  const region = rememberedRegion(page);

  await expect(region).toContainText(
    'Nothing was written on this date in an earlier year.',
  );
  await expect(region.getByRole('listitem')).toHaveCount(0);
});

test('a year opens and folds without the years below it jumping', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await mountFixture(page, rememberedConfig, rememberedAssets);
  const region = rememberedRegion(page);
  await region
    .getByRole('button', { name: `Show ${lastYearDate}` })
    .scrollIntoViewIfNeeded();

  /**
   * Where the pressed year and the next one sit on every frame for a while
   * after the press. Folded words that vanish before the year grows would show
   * as the next year moving back up for a frame.
   */
  const pressAndTrack = (): Promise<
    ReadonlyArray<{ readonly pressed: number; readonly next: number }>
  > =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const [pressed, next] = Array.from(
            document.querySelectorAll('section ul > li h3'),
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

  const steady = (
    tops: ReadonlyArray<{ readonly pressed: number; readonly next: number }>,
    direction: 1 | -1,
  ) => ({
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

  const opening = steady(await pressAndTrack(), 1);
  expect(opening.pressed).toBe(1);
  expect(opening.retreat).toBeLessThanOrEqual(layoutRoundingTolerance);
  expect(opening.travel).toBeGreaterThan(0);
  expect(opening.largestStep).toBeLessThan(opening.travel / 2);

  // On a busy machine the year may still be opening after the frames above,
  // and folding it then would count the rest of its opening as a jump.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map(({ finished }) => finished)),
  );
  const folding = steady(await pressAndTrack(), -1);
  expect(folding.pressed).toBe(1);
  expect(folding.retreat).toBeLessThanOrEqual(layoutRoundingTolerance);
  expect(folding.largestStep).toBeLessThan(folding.travel / 2);
});
