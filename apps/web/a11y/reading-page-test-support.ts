import { scanWcag22AaViolations } from '@davidvornholt/a11y-testing/axe';
import type * as playwright from '@playwright/test';
import { expect } from '@playwright/test';

import { viewportContent } from '../src/shared/ui/viewport.ts';
import { buildReadingPageFixture } from './reading-page-fixture-build.ts';
import type {
  ReadingPageFixtureConfig,
  ReadingPageFixtureWindow,
} from './reading-page-fixture-contract.ts';

const today = '2026-08-26';

export const readingPageFixtureConfigs = {
  calendar: {
    requestedDay: '2026-08-19',
    view: {
      // One window of every kind the front draws: each colour of light, a day
      // written and not rated, a day rated and not written, and today open.
      days: [
        {
          date: '2026-08-18',
          energy: 'okay',
          hasEntry: true,
          hasScripture: true,
          journalWords: 310,
          scriptureWords: 45,
          snippet: 'An ordinary day, and that was fine.',
        },
        {
          date: '2026-08-19',
          closedAt: '22:10',
          energy: 'fresh',
          hasEntry: true,
          hasScripture: false,
          journalWords: 120,
          scriptureWords: 0,
          snippet: 'A quiet kind of progress.',
        },
        {
          date: '2026-08-20',
          energy: null,
          hasEntry: true,
          hasScripture: false,
          journalWords: 640,
          scriptureWords: 0,
          snippet: 'A long one, and nothing rated.',
        },
        {
          date: '2026-08-21',
          energy: 'drained',
          hasEntry: false,
          hasScripture: false,
          journalWords: 0,
          scriptureWords: 0,
          snippet: '',
        },
        {
          date: today,
          energy: null,
          hasEntry: true,
          hasScripture: false,
          journalWords: 80,
          scriptureWords: 0,
          snippet: 'Still writing this one.',
        },
      ],
      earliest: '2025-03-02',
      month: '2026-08',
      today,
    },
  },
} satisfies Record<string, ReadingPageFixtureConfig>;

const assets = new Map<
  ReadingPageFixtureConfig,
  Awaited<ReturnType<typeof buildReadingPageFixture>>
>();

const assetsFor = async (config: ReadingPageFixtureConfig) => {
  const fixtureAssets =
    assets.get(config) ?? (await buildReadingPageFixture(config));
  assets.set(config, fixtureAssets);
  return fixtureAssets;
};

export const mountReadingPage = async (
  page: playwright.Page,
  config: ReadingPageFixtureConfig,
): Promise<void> => {
  const fixtureAssets = await assetsFor(config);
  const browserErrors: Array<string> = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  await page.setContent(
    `<html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Reading page fixture</title></head><body><main id="reading-page-fixture">${fixtureAssets.markup}</main></body></html>`,
  );
  await page.addStyleTag({ content: fixtureAssets.styles });
  await page.evaluate((fixture) => {
    const fixtureWindow = globalThis as unknown as ReadingPageFixtureWindow;
    fixtureWindow.postludeReadingPageFixture = fixture;
  }, config);
  await page.addScriptTag({ content: fixtureAssets.script, type: 'module' });
  try {
    await page.locator('html[data-hydrated="true"]').waitFor();
  } catch (error) {
    throw new Error(
      `The hydrated reading-page fixture failed: ${browserErrors.join(' | ')}`,
      { cause: error },
    );
  }
};

/** The server markup alone, as a browser that ran no script would have it. */
export const mountUnhydratedReadingPage = async (
  page: playwright.Page,
  config: ReadingPageFixtureConfig,
): Promise<void> => {
  const fixtureAssets = await assetsFor(config);
  await page.setContent(
    `<html lang="en"><head><base href="http://127.0.0.1:3130/"><meta name="viewport" content="${viewportContent}"><title>Reading page fixture</title></head><body><main id="reading-page-fixture">${fixtureAssets.markup}</main></body></html>`,
  );
  await page.addStyleTag({ content: fixtureAssets.styles });
};

export const scanReadingPage = async (page: playwright.Page): Promise<void> => {
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};
