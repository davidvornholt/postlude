import { expect, test as it, test } from '@playwright/test';

import {
  type JournalDate,
  parseJournalDate,
  shiftJournalDate,
} from '../src/features/journal/journal-day.ts';

import {
  answerExportsAsUnavailable,
  downloadExport,
  type ExportGrouping,
  exportButton,
  exportCases,
  exportedDate,
  exportedFiles,
  exportFileName,
  groupingChoice,
  productionStyleSheetHrefs,
  recoveryActionContrasts,
  recoveryFonts,
  referenceOnlyDay,
} from './insights-export.ts';
import {
  dayOfOwn,
  eveningWordOf,
  holdSaves,
  hydrated,
  insightsYear,
  openInsights,
  seedInsightsYear,
  sidewaysOverflow,
} from './insights-journal.ts';
import {
  expectPageFrameGeometry,
  expectReadingMeasureGeometry,
} from './navigation-frame.ts';
import { scan } from './pages.ts';
import { seedDays, signIn } from './sign-in.ts';

const colorSchemes = ['light', 'dark'] as const;
const yearAddress = `/insights?year=${insightsYear}`;
const privateCaching = 'private, no-store, max-age=0';
const unavailableStatus = 503;
const textContrastMinimum = 4.5;
const nonTextContrastMinimum = 3;
const loginAddress = /\/login$/u;
/** Tuesdays of 2015 the pending-draft journeys write to, one a scheme. */
const draftDays = {
  light: '2015-07-07',
  dark: '2015-08-04',
} as const satisfies Record<string, JournalDate>;

test.beforeAll(async ({ browser }) => {
  await seedInsightsYear(browser);
  const page = await browser.newPage();
  try {
    await seedDays(page, [referenceOnlyDay]);
  } finally {
    await page.close();
  }
});

for (const grouping of Object.keys(exportCases) as Array<ExportGrouping>) {
  const { label, path } = exportCases[grouping];
  test(`a download by ${grouping} holds the year's days, and the form stays spent`, async ({
    page,
  }) => {
    await signIn(page);
    await openInsights(page, yearAddress);

    const radio = page.getByRole('radio', { name: label, exact: true });
    await radio.check();
    await expect(radio).toBeChecked();
    await exportButton(page).focus();
    const { file, response } = await downloadExport(page);

    expect(response.request().method()).toBe('POST');
    expect(response.headers()['cache-control']).toBe(privateCaching);
    expect(file.suggestedFilename()).toBe(exportFileName(grouping));
    const files = await exportedFiles(file);
    expect(files.get(path)).toContain(exportedDate);
    expect(files.get(path)).toContain(eveningWordOf(exportedDate));
    // The exact backup is always there, whatever the reading copies.
    expect(files.has('manifest.json')).toBe(true);

    // Once sent, the form keeps the choice it sent and sends nothing more.
    const button = exportButton(page);
    await expect(button).toBeFocused();
    await expect(button).toHaveText('Download started');
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await expect(groupingChoice(page)).toHaveAttribute('disabled', '');
    await expect(radio).toBeDisabled();
    await expect(radio).toBeChecked();
    await expect(page.locator('input[type=hidden]')).toHaveValue(grouping);
  });
}

test.describe('without JavaScript', () => {
  it.use({ javaScriptEnabled: false });

  it('a grouping other than the first stays described and posts as a form', async ({
    page,
  }) => {
    await signIn(page);
    await page.goto(yearAddress);
    const radio = page.getByRole('radio', { name: 'Year', exact: true });
    await radio.check();
    await expect(radio).toBeChecked();
    await expect(radio).toHaveAttribute(
      'aria-describedby',
      'export-year-description',
    );
    await expect(
      page.getByText('One Markdown file for each calendar year', {
        exact: false,
      }),
    ).toBeVisible();
    await expect(
      page.getByText('One Markdown file for each journal day', {
        exact: false,
      }),
    ).toBeHidden();
    // The choice carries the same sliding thumb as the Insights range
    // switcher, placed from the checked radio itself while the script is
    // absent.
    await expect
      .poll(() =>
        page
          .locator('label')
          .filter({ has: radio })
          .evaluate((segment) => {
            const thumb = segment.parentElement?.firstElementChild;
            return thumb === null || thumb === undefined
              ? Number.NaN
              : Math.abs(
                  thumb.getBoundingClientRect().left -
                    segment.getBoundingClientRect().left,
                );
          }),
      )
      .toBeLessThan(1);

    const { file, response } = await downloadExport(page);
    expect(response.request().method()).toBe('POST');
    expect(file.suggestedFilename()).toBe(exportFileName('year'));
    // A morning that only names its passage is in the journal's year too.
    const files = await exportedFiles(file);
    expect(files.get('2015.md')).toContain(
      referenceOnlyDay.entry?.scriptureReference ?? '',
    );
  });
});

test('choosing a grouping never moves the download button, even where a description wraps', async ({
  page,
}) => {
  await signIn(page);
  await openInsights(page, yearAddress);
  const button = exportButton(page);
  // Measured on the page rather than in the window, which scrolls as each
  // choice is brought into view.
  const pageTop = () =>
    button.evaluate(
      (element) => element.getBoundingClientRect().top + window.scrollY,
    );
  // The descriptions run from one line to several, and at a phone's width
  // even the shortest wraps, so each width is a different tallest one.
  for (const width of [1280, 767, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.getByRole('radio', { name: 'Day', exact: true }).check();
    const top = await pageTop();
    for (const label of ['Month', 'Year', 'Week', 'Day']) {
      await page.getByRole('radio', { name: label, exact: true }).check();
      expect(await pageTop(), `${label} at ${width}px`).toBe(top);
    }
  }
});

test('an expired session opens the sign-in page instead of a download', async ({
  page,
}) => {
  const session = await signIn(page);
  await openInsights(page, yearAddress);
  await session.end();
  const posted = page.waitForRequest('**/insights/export');
  await exportButton(page).click();

  expect((await posted).method()).toBe('POST');
  await expect(page).toHaveURL(loginAddress);
  await expect(page.getByRole('heading', { name: 'Postlude' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Sign in with GitHub' }),
  ).toBeVisible();
  await scan(page);
});

for (const colorScheme of colorSchemes) {
  test(`an export the journal could not be read for offers a way back in ${colorScheme} mode`, async ({
    page,
  }) => {
    await signIn(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const styleSheetHrefs = await productionStyleSheetHrefs(page);
    await answerExportsAsUnavailable(page, styleSheetHrefs);
    await openInsights(page, yearAddress);
    const answered = page.waitForResponse('**/insights/export');
    await exportButton(page).click();
    const response = await answered;

    expect(response.status()).toBe(unavailableStatus);
    expect(response.headers()['cache-control']).toBe(privateCaching);
    expect(response.headers().pragma).toBe('no-cache');
    expect(response.headers()['x-content-type-options']).toBe('nosniff');
    await expect(page).toHaveTitle('Export unavailable | Postlude');
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Export unavailable' }),
    ).toBeVisible();
    for (const href of styleSheetHrefs) {
      await expect(page.locator(`link[href="${href}"]`)).toHaveCount(1);
    }
    const recovery = page.getByRole('link', { name: 'Return to Insights' });
    await expect(recovery).toBeFocused();
    const message = page.getByText('Your journal is unchanged.');
    await expect(message).toBeVisible();
    await expectPageFrameGeometry(message.locator('xpath=../..'));
    await expectReadingMeasureGeometry(page, message);
    const fonts = await recoveryFonts(page);
    expect(fonts.bodyFamily).toContain('Signika Variable');
    expect(fonts.headingFamily).toContain('Signika Variable');
    expect(fonts.bodyFaceLoaded).toBe(true);
    expect(fonts.headingFaceLoaded).toBe(true);
    const contrasts = await recoveryActionContrasts(page, recovery);
    expect(contrasts.hoverText).toBeGreaterThanOrEqual(textContrastMinimum);
    expect(contrasts.focusIndicator).toBeGreaterThanOrEqual(
      nonTextContrastMinimum,
    );
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await scan(page);

    await recovery.click();
    await expect(page).toHaveURL('/insights');
  });
}

for (const colorScheme of colorSchemes) {
  test(`a download waits for a draft still being saved, and the file holds it, in ${colorScheme} mode`, async ({
    page,
  }, testInfo) => {
    const day = dayOfOwn(draftDays[colorScheme], testInfo);
    const monday = shiftJournalDate(day, -1);
    const weekAddress = `/insights?range=week&week=${monday}`;
    const words = `Written just before the download ${testInfo.repeatEachIndex}.`;
    await signIn(page);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openInsights(page, weekAddress);
    await page
      .getByRole('region', { name: 'Day by day' })
      .getByRole('link', {
        name: new RegExp(`^Tue ${parseJournalDate(day).day}\\b`, 'u'),
      })
      .click();
    const evening = page.getByRole('textbox', { name: 'Evening journal' });
    await expect(evening).toBeVisible();
    await hydrated(page.getByRole('link', { name: 'Insights', exact: true }));
    // The evening is left inside its quiet period, so its draft is not yet
    // sent when the writer goes back to Insights.
    const saves = await holdSaves(page);
    await evening.fill(words);
    await page.goBack();
    await expect(page).toHaveURL(weekAddress);

    const month = page.getByRole('radio', { name: 'Month', exact: true });
    const button = exportButton(page);
    await month.check();
    await month.focus();
    await scan(page);

    // The download waits for the draft, and the form holds still meanwhile.
    await button.click();
    await saves.underWay;
    await expect(button).toHaveText('Saving before download …');
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await expect(groupingChoice(page)).toHaveAttribute('disabled', '');
    await expect(month).toBeDisabled();
    await expect(month).toBeChecked();
    await expect(page.locator('input[type=hidden]')).toHaveValue('month');
    await scan(page);

    const started = page.waitForEvent('download');
    saves.pass();
    const file = await started;
    expect(file.suggestedFilename()).toBe(exportFileName('month'));
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(button).toHaveText('Download started');
    await expect(button).not.toHaveAttribute('aria-describedby');
    await scan(page);
    const files = await exportedFiles(file);
    expect(files.get(`months/2015/${day.slice(0, 7)}.md`)).toContain(words);
  });
}
