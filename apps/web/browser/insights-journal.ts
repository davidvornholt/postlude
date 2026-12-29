/**
 * The year the Insights journeys read and the steps they share. 2016 is the
 * made-up journal a pull request preview would show if it were opened on the
 * last evening of that year, so every question has days to answer from; no
 * other journey writes to 2016. The journeys that write keep to days of 2015,
 * each a week of its own, and 2013 stays empty for an empty year.
 */

import type * as playwright from '@playwright/test';
import { expect } from '@playwright/test';

import { journalDateLabel } from '../src/features/journal/day-label.ts';
import {
  type JournalDate,
  journalDateWeekday,
  parseJournalDate,
  shiftJournalDate,
} from '../src/features/journal/journal-day.ts';
import {
  journalMonthLabel,
  journalWeekdayLabel,
} from '../src/features/journal/journal-labels.ts';
import type { SampleDay } from '../src/features/journal/sample/sample-day.ts';
import { samplePlan } from '../src/features/journal/sample/sample-plan.ts';
import { sampleReportDocument } from '../src/features/journal/sample/sample-report.ts';
import { journalTimeZone } from './addresses.ts';
import type { SeedDay } from './seed.ts';
import { seedDays } from './sign-in.ts';

export const insightsYear = 2016;
export const emptyYear = 2013;
/** The last evening of the year the sample journal is drawn up to. */
const yearsLastEvening = new Date('2016-12-31T20:00:00+01:00');

const iso = (instant: Date | null | undefined): string | undefined =>
  instant === null || instant === undefined ? undefined : instant.toISOString();

const seedDayOf = ({
  date,
  entry,
  rating,
  wrap,
  note,
}: SampleDay): SeedDay => ({
  date,
  ...(entry === undefined
    ? {}
    : {
        entry: {
          journalMarkdown: entry.journalMarkdown,
          scriptureMarkdown: entry.scriptureMarkdown,
          scriptureReference: entry.scriptureReference,
          writtenAt:
            iso(entry.scriptureFirstUsedAt ?? entry.journalFirstUsedAt) ??
            entry.updatedAt.toISOString(),
        },
      }),
  ...(rating === undefined
    ? {}
    : {
        rating: {
          energy: rating.energy,
          progress: rating.progress,
          repeatDay: rating.repeatDay,
          ...(rating.closedAt === null
            ? {}
            : { closedAt: rating.closedAt.toISOString() }),
        },
      }),
  ...(wrap === undefined
    ? {}
    : {
        report: {
          metrics: wrap.dayMetrics,
          document: sampleReportDocument(wrap.dayMetrics),
          generatedAt: wrap.generatedAt.toISOString(),
        },
      }),
  ...(note?.status === 'ready'
    ? {
        note: {
          status: 'ready',
          weekNote: note.weekNote,
          brief: note.brief,
          model: 'Browser journeys model',
          basedOnRevision: 1,
          generatedAt: note.generatedAt.toISOString(),
        },
      }
    : {}),
});

const yearsDays: ReadonlyArray<SeedDay> = samplePlan({
  now: yearsLastEvening,
  timeZone: journalTimeZone,
})
  .days.filter(({ date }) => date.startsWith(`${insightsYear}-`))
  .map(seedDayOf);

const longWord = /\p{L}{9,}/u;

/** A word the evening of a day of the year was written with. */
export const eveningWordOf = (date: JournalDate): string => {
  const markdown = yearsDays.find((day) => day.date === date)?.entry
    ?.journalMarkdown;
  const word =
    markdown === undefined ? undefined : longWord.exec(markdown)?.[0];
  if (word === undefined) {
    throw new Error(`The year has no evening written on ${date}.`);
  }
  return word;
};

/** Writes the made-up year, once for every worker that asks. */
export const seedInsightsYear = async (
  browser: playwright.Browser,
): Promise<void> => {
  const page = await browser.newPage();
  try {
    await seedDays(page, yearsDays);
  } finally {
    await page.close();
  }
};

/** A day of 2015 the journey may write to, a week further on for each repeat. */
export const dayOfOwn = (
  first: JournalDate,
  testInfo: playwright.TestInfo,
): JournalDate => shiftJournalDate(first, 7 * testInfo.repeatEachIndex);

/** "Tuesday, March 3, 2015", a day page's heading. */
export const headingOf = (date: JournalDate): string => journalDateLabel(date);

/** The start of the name of a day's window in the week above a day page. */
export const windowNameOf = (date: JournalDate): RegExp => {
  const { year, month, day } = parseJournalDate(date);
  const weekday = journalWeekdayLabel(journalDateWeekday(date)).slice(0, 3);
  return new RegExp(
    `^${weekday} ${day}, ${journalMonthLabel(month)} ${year}`,
    'u',
  );
};

/**
 * Waits until React has hydrated the element, since until then a press does
 * what it would without JavaScript. React marks the elements it hydrated.
 */
export const hydrated = (locator: playwright.Locator): Promise<void> =>
  locator.evaluate(
    (element) =>
      new Promise<void>((resolve) => {
        const check = () =>
          Object.keys(element).some((key) => key.startsWith('__reactFiber'))
            ? resolve()
            : requestAnimationFrame(check);
        check();
      }),
  );

/** Opens Insights at an address and waits for the page to be ready to use. */
export const openInsights = async (
  page: playwright.Page,
  address: string,
): Promise<void> => {
  await page.goto(address);
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toBeVisible();
  await hydrated(page.getByRole('navigation', { name: 'Insights range' }));
};

export const question = (page: playwright.Page, name: string) => ({
  button: page.getByRole('button', { name }),
  panel: page.getByRole('region', { name }),
});

/** Opens every question on the page and waits until each has drawn its answer. */
export const openEveryQuestion = async (page: playwright.Page) => {
  const closed = page.locator('button[aria-expanded="false"]');
  const count = await closed.count();
  expect(count).toBeGreaterThan(0);
  for (let opened = 0; opened < count; opened += 1) {
    await closed.first().click();
  }
  await expect(
    page.locator('[role="region"][aria-labelledby^="question-"]'),
  ).toHaveCount(count);
};

/** How far the page reaches past the window's right edge. */
export const sidewaysOverflow = (page: playwright.Page): Promise<number> =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

export const smallestTarget = 24;

/** The width and height of every element the locator finds. */
export const sizesOf = (
  locator: playwright.Locator,
): Promise<
  ReadonlyArray<{ readonly height: number; readonly width: number }>
> =>
  locator.evaluateAll((elements) =>
    elements.map((element) => {
      const { height, width } = element.getBoundingClientRect();
      return { height, width };
    }),
  );

/** Opens a day's page and waits until its evening can be written in. */
export const openDay = async (
  page: playwright.Page,
  date: JournalDate,
): Promise<playwright.Locator> => {
  await page.goto(`/day/${date}`);
  const evening = page.getByRole('textbox', { name: 'Evening journal' });
  await expect(evening).toBeVisible();
  await hydrated(page.getByRole('link', { name: 'Insights', exact: true }));
  await findInsightsRead(page);
  return evening;
};

const entryScript = /\/assets\/index-[\w-]+\.js/u;
const insightsChunk = /insights-fns-[\w-]+\.js/u;
const serverFunctionId = /handler\(\w+\(`(?<id>[\da-f]{64})`\)\)/u;
let insightsReadPath: string | undefined;

/**
 * Finds the address of the Insights read, the server function Insights reads
 * the journal with. Its name is a hash the build gives it, so it is read from
 * the scripts the app serves: the entry names the chunk the read is in.
 */
const findInsightsRead = async (page: playwright.Page): Promise<string> => {
  if (insightsReadPath === undefined) {
    const text = async (address: string) =>
      (await page.request.get(address)).text();
    const entry = entryScript.exec(await page.content())?.[0];
    const chunk =
      entry === undefined ? undefined : insightsChunk.exec(await text(entry));
    const id =
      chunk === undefined || chunk === null
        ? undefined
        : serverFunctionId.exec(await text(`/assets/${chunk[0]}`))?.groups?.id;
    if (id === undefined) {
      throw new Error('The app serves no Insights read to find.');
    }
    insightsReadPath = `/_serverFn/${id}`;
  }
  return insightsReadPath;
};

const isInsightsRead = (url: URL): boolean => url.pathname === insightsReadPath;

/** Whether a request is an autosave of a day's writing. */
const isSave = (request: playwright.Request): boolean =>
  request.method() === 'POST' &&
  new URL(request.url()).pathname.startsWith('/_serverFn/') &&
  (request.postData() ?? '').includes('journalMarkdown');

/**
 * What the page asks the server, in order: `read` when an Insights read is
 * sent, `stored` when an autosave comes back stored.
 */
export const watchInsightsCalls = (
  page: playwright.Page,
): (() => ReadonlyArray<'read' | 'stored'>) => {
  const calls: Array<'read' | 'stored'> = [];
  page.on('request', (request) => {
    if (isInsightsRead(new URL(request.url()))) {
      calls.push('read');
    }
  });
  page.on('response', (response) => {
    if (isSave(response.request()) && response.ok()) {
      calls.push('stored');
    }
  });
  return () => [...calls];
};

/** Fails every Insights read, as a lost connection would. */
export const failInsightsReads = async (
  page: playwright.Page,
): Promise<void> => {
  await page.route(isInsightsRead, (route) => route.abort('failed'));
};

/**
 * Holds the first Insights read until released, so the journey can act while
 * it is under way; later reads pass.
 */
export const holdFirstInsightsRead = async (
  page: playwright.Page,
): Promise<{
  readonly underWay: Promise<void>;
  readonly release: () => void;
}> => {
  let markUnderWay = (): void => undefined;
  const underWay = new Promise<void>((resolve) => {
    markUnderWay = resolve;
  });
  let release = (): void => undefined;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let held = false;
  await page.route(isInsightsRead, async (route) => {
    if (!held) {
      held = true;
      markUnderWay();
      await released;
    }
    await route.continue();
  });
  return { underWay, release };
};

/** Turns every autosave away, as a lost connection would. */
export const failSaves = async (page: playwright.Page): Promise<void> => {
  await page.route('**/_serverFn/**', (route) =>
    isSave(route.request())
      ? route.abort('internetdisconnected')
      : route.fallback(),
  );
};

/** Holds every autosave until let through, so the journey sees what waits on it. */
export const holdSaves = async (
  page: playwright.Page,
): Promise<{
  readonly underWay: Promise<void>;
  readonly pass: () => void;
}> => {
  let markUnderWay = (): void => undefined;
  const underWay = new Promise<void>((resolve) => {
    markUnderWay = resolve;
  });
  let letThrough = (): void => undefined;
  const passed = new Promise<void>((resolve) => {
    letThrough = resolve;
  });
  await page.route('**/_serverFn/**', async (route) => {
    if (!isSave(route.request())) {
      await route.fallback();
      return;
    }
    markUnderWay();
    await passed;
    await route.continue();
  });
  return { underWay, pass: letThrough };
};
