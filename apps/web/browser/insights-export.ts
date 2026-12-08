/**
 * What the export journeys share: the form, the files a download holds, and
 * the days they read in it. An export holds the whole shared journal, so the
 * journeys look only for days of their own.
 */

import type * as playwright from '@playwright/test';
import { expect } from '@playwright/test';
import { unzipSync } from 'fflate';

import type { JournalDate } from '../src/features/journal/journal-day.ts';
import { controlOrigin } from './addresses.ts';
import { journalToday } from './pages.ts';
import type { SeedDay } from './seed.ts';

export const exportButton = (page: playwright.Page): playwright.Locator =>
  page.locator('form[action="/insights/export"] button');

export const groupingChoice = (page: playwright.Page): playwright.Locator =>
  page.getByRole('group', { name: 'One reading-copy file per' });

export const exportCases = {
  day: { label: 'Day', file: 'daily', path: 'days/2016/2016-12-16.md' },
  week: { label: 'Week', file: 'weekly', path: 'weeks/2016/2016-W50.md' },
  month: { label: 'Month', file: 'monthly', path: 'months/2016/2016-12.md' },
  year: { label: 'Year', file: 'yearly', path: '2016.md' },
} as const;

export type ExportGrouping = keyof typeof exportCases;

/** The name the download is given today. */
export const exportFileName = (grouping: ExportGrouping): string =>
  `postlude-${journalToday()}-${exportCases[grouping].file}.zip`;

/** The day the grouped files are looked in. */
export const exportedDate: JournalDate = '2016-12-16';

/** A morning with only a passage named: no words, but something to export. */
export const referenceOnlyDay: SeedDay = {
  date: '2015-09-15',
  entry: {
    scriptureReference: 'Psalms 121',
    writtenAt: '2015-09-15T05:30:00Z',
  },
};

/** The files of a downloaded export, by path, as text. */
export const exportedFiles = async (
  file: playwright.Download,
): Promise<ReadonlyMap<string, string>> => {
  const stream = await file.createReadStream();
  const chunks: Array<Buffer> = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const files = unzipSync(new Uint8Array(Buffer.concat(chunks)));
  const decoder = new TextDecoder();
  return new Map(
    Object.entries(files).map(([name, bytes]) => [name, decoder.decode(bytes)]),
  );
};

/** Presses Download and waits for the file and for the answer that sent it. */
export const downloadExport = async (
  page: playwright.Page,
): Promise<{
  readonly file: playwright.Download;
  readonly response: playwright.Response;
}> => {
  const started = page.waitForEvent('download');
  const answered = page.waitForResponse('**/insights/export');
  await exportButton(page).click();
  return { file: await started, response: await answered };
};

/**
 * Answers the export with the page the app gives when the journal cannot be
 * read, made by the app's own code on the suite's control server: the running
 * app's database cannot be made to fail on demand.
 */
export const answerExportsAsUnavailable = async (
  page: playwright.Page,
  styleSheetHrefs: ReadonlyArray<string>,
): Promise<void> => {
  await page.route('**/insights/export', async (route) => {
    const response = await page.request.post(
      `${controlOrigin}/export-unavailable`,
      { data: { styleSheetHrefs } },
    );
    await route.fulfill({ response });
  });
};

// Signika's stylesheet, Vollkorn's upright and italic ones, and the app's own,
// under the names the production build gives them.
const styleSheetAssets = [
  /^\/assets\/full-[\w-]+\.css$/u,
  /^\/assets\/wght-(?!italic-)[\w-]+\.css$/u,
  /^\/assets\/wght-italic-[\w-]+\.css$/u,
  /^\/assets\/styles-[\w-]+\.css$/u,
] as const;

/** The four stylesheets the production build serves, read from a page that links them all. */
export const productionStyleSheetHrefs = async (
  page: playwright.Page,
): Promise<ReadonlyArray<string>> => {
  await page.goto('/login');
  const hrefs = await page
    .locator('link[rel="stylesheet"]')
    .evaluateAll((links) =>
      links.map((link) => new URL((link as HTMLLinkElement).href).pathname),
    );
  expect(hrefs).toHaveLength(styleSheetAssets.length);
  for (const pattern of styleSheetAssets) {
    expect(hrefs.filter((href) => pattern.test(href))).toHaveLength(1);
  }
  return hrefs;
};

type RecoveryFonts = {
  readonly bodyFamily: string;
  readonly headingFamily: string;
  readonly bodyFaceLoaded: boolean;
  readonly headingFaceLoaded: boolean;
};

/** The recovery page's typefaces, and whether each has loaded. */
export const recoveryFonts = (page: playwright.Page): Promise<RecoveryFonts> =>
  page.evaluate(async () => {
    // A recovery page says everything in Signika: the body at its regular
    // weight and the heading large and light.
    const body = '16px "Signika Variable"';
    const title = '300 48px "Signika Variable"';
    const heading = document.querySelector('h1');
    if (heading === null) {
      throw new Error('The recovery heading is missing.');
    }
    const [bodyFaces, headingFaces] = await Promise.all([
      document.fonts.load(body, 'Postlude'),
      document.fonts.load(title, 'Export unavailable'),
    ]);
    await document.fonts.ready;
    return {
      bodyFamily: getComputedStyle(document.body).fontFamily,
      headingFamily: getComputedStyle(heading).fontFamily,
      bodyFaceLoaded:
        bodyFaces.length > 0 && document.fonts.check(body, 'Postlude'),
      headingFaceLoaded:
        headingFaces.length > 0 &&
        document.fonts.check(title, 'Export unavailable'),
    };
  });

type Colors = { readonly foreground: string; readonly background: string };

/** The contrast of a hovered action's text and of its focus ring. */
export const recoveryActionContrasts = async (
  page: playwright.Page,
  action: playwright.Locator,
): Promise<{ readonly focusIndicator: number; readonly hoverText: number }> => {
  await action.hover();
  await action.evaluate((element) => {
    for (const animation of element.getAnimations()) {
      animation.finish();
    }
  });
  const hover: Colors = await action.evaluate((element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundColor, foreground: style.color };
  });
  await action.focus();
  const focus: Colors = await action.evaluate((element) => ({
    background: getComputedStyle(document.body).backgroundColor,
    foreground: getComputedStyle(element).outlineColor,
  }));
  return page.evaluate(
    ({ focusColors, hoverColors }) => {
      const channelsOf = (color: string): ReadonlyArray<number> => {
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (context === null) {
          throw new Error('The browser did not provide a canvas context.');
        }
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3));
      };
      // Relative luminance and contrast ratio as WCAG 2.2 defines them.
      const luminance = (color: string): number => {
        const [red = 0, green = 0, blue = 0] = channelsOf(color).map(
          (channel) => {
            const normalized = channel / 255;
            return normalized <= 0.040_45
              ? normalized / 12.92
              : ((normalized + 0.055) / 1.055) ** 2.4;
          },
        );
        return red * 0.2126 + green * 0.7152 + blue * 0.0722;
      };
      const contrast = ({ foreground, background }: Colors): number => {
        const first = luminance(foreground);
        const second = luminance(background);
        return (
          (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
        );
      };
      return {
        focusIndicator: contrast(focusColors),
        hoverText: contrast(hoverColors),
      };
    },
    { focusColors: focus, hoverColors: hover },
  );
};
