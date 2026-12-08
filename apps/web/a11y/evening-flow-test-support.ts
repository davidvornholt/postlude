/**
 * Day pages with an evening in each state the server can hand over, built once
 * and shared by the evening tests. Every rating, report and note in them is
 * made up.
 */

import { scanWcag22AaViolations } from '@davidvornholt/a11y-testing/axe';
import type * as playwright from '@playwright/test';
import { expect } from '@playwright/test';
import { notConfiguredMessage } from '../src/features/journal/evening-messages.ts';
import { sampleReportDocument } from '../src/features/journal/sample/sample-report.ts';
import type {
  TimelineBlock,
  TimelineMark,
} from '../src/features/journal/schemas/day-report-timeline.ts';
import { sampleDayMetrics } from '../src/features/journal/testing/evening-view.ts';
import { buildDayPageFixtures } from './day-page-fixture-build.ts';
import type {
  DayPageFixtureConfig,
  DayPageFixtureWindow,
  FixtureAgentNote,
  FixtureEvening,
} from './day-page-fixture-contract.ts';
import { fixtureConfig, mountFixture, today } from './day-page-mount.ts';

const closedAt = '2026-08-26T21:00:00.000Z';
const entryRevision = 1;

export const noteModel = 'Synthetic Model 2';
export const readyNoteText = 'A synthetic note about a synthetic day.';
export const readyBriefText = 'A synthetic brief of a synthetic day.';

const noNote: FixtureAgentNote = {
  status: 'none',
  note: null,
  brief: null,
  model: null,
  basedOnRevision: null,
  entryRevision,
  error: null,
  requestedAt: null,
  generatedAt: null,
};

const readyNote: FixtureAgentNote = {
  ...noNote,
  status: 'ready',
  note: readyNoteText,
  brief: readyBriefText,
  model: noteModel,
  basedOnRevision: entryRevision,
  generatedAt: closedAt,
};

const notConfiguredNote: FixtureAgentNote = {
  ...noNote,
  status: 'failed',
  error: notConfiguredMessage,
  requestedAt: closedAt,
};

const openRating: FixtureEvening['rating'] = {
  energy: null,
  progress: null,
  repeatDay: null,
  ratingVersion: null,
  closedAt: null,
};

const closedRating: FixtureEvening['rating'] = {
  energy: 'okay',
  progress: 'solid',
  repeatDay: 'partly',
  ratingVersion: 1,
  closedAt,
};

const noReport: FixtureEvening['wrap'] = {
  date: today,
  dayMetrics: null,
  metricsVersion: null,
  reportDocument: null,
  reportModel: null,
  reportGeneratedAt: null,
  areaCorrections: null,
};

/** Every number made up, and one of them unmeasured, as /wrap leaves a gap. */
export const reportMetrics = { ...sampleDayMetrics(today), landedPrs: null };

/** What a later Postlude might add to the catalogue, which this one draws as words. */
export const unknownBlockText = 'A block from a later version of Postlude.';

/**
 * The document /wrap composed for the report's day: it lands pull requests, so
 * the timeline has marks of every kind except focus, which only older reports
 * hold.
 */
export const reportDocument = sampleReportDocument(sampleDayMetrics(today));

/** The document's timeline, which the tests walk mark by mark. */
export const reportTimeline = (): TimelineBlock => {
  const timeline = reportDocument.blocks.find(
    (block): block is TimelineBlock => block.kind === 'timeline',
  );
  if (timeline === undefined) {
    throw new Error('The report document has no timeline.');
  }
  return timeline;
};

type Moment = Extract<TimelineMark, { kind: 'moment' }>;

/** More moments at one time than a row of them has lanes. */
const crowdedMomentCount = 4;

/** A timeline whose first four moments all fall at the first one's time. */
const crowdMoments = (block: TimelineBlock): TimelineBlock => ({
  ...block,
  groups: block.groups.map((group) => ({
    ...group,
    rows: group.rows.map((row) => {
      const moments = row.marks
        .filter((mark): mark is Moment => mark.kind === 'moment')
        .slice(0, crowdedMomentCount);
      const [first] = moments;
      return first === undefined
        ? row
        : { ...row, marks: moments.map((mark) => ({ ...mark, at: first.at })) };
    }),
  })),
});

/** The crowded moments by their place in their row, the last of them drawn on the first. */
export const crowdedMoments: ReadonlyArray<string> = (
  crowdMoments(reportTimeline())
    .groups.flatMap((group) => group.rows)
    .find((row) => row.marks.some((mark) => mark.kind === 'moment'))?.marks ??
  []
).flatMap((mark) => (mark.kind === 'moment' ? [mark.label] : []));

const withReport: FixtureEvening['wrap'] = {
  date: today,
  dayMetrics: reportMetrics,
  metricsVersion: reportMetrics.metricsVersion,
  reportDocument: {
    ...reportDocument,
    blocks: [
      ...reportDocument.blocks,
      { kind: 'chart', title: 'Later', caption: unknownBlockText },
    ],
  },
  reportModel: 'Synthetic Model 1',
  reportGeneratedAt: closedAt,
  areaCorrections: { threads: {}, windows: {} },
};

const withEvening = (
  evening: FixtureEvening | 'unavailable',
): DayPageFixtureConfig => ({
  ...fixtureConfig(['stored'], ''),
  evening,
});

const configs = {
  /** Not yet rated, with a report waiting behind energy and progress. */
  report: withEvening({
    rating: openRating,
    wrap: withReport,
    agentNote: noNote,
    settledNote: readyNote,
  }),
  /** The same report, with more moments at one time than lanes for them. */
  crowdedMoments: withEvening({
    rating: openRating,
    wrap: {
      ...withReport,
      reportDocument: {
        ...reportDocument,
        blocks: reportDocument.blocks.map((block) =>
          block.kind === 'timeline' ? crowdMoments(block) : block,
        ),
      },
    },
    agentNote: noNote,
    settledNote: readyNote,
  }),
  /** Closed while no note generator is set up. */
  notConfigured: withEvening({
    rating: closedRating,
    wrap: noReport,
    agentNote: notConfiguredNote,
    settledNote: notConfiguredNote,
  }),
  /** Closed, with writing saved after its note was written. */
  stale: withEvening({
    rating: closedRating,
    wrap: noReport,
    agentNote: {
      ...readyNote,
      status: 'stale',
      basedOnRevision: entryRevision - 1,
    },
  }),
  /** Open, with every rating save lost on the way. */
  failingRatings: withEvening({
    rating: openRating,
    wrap: noReport,
    agentNote: noNote,
    ratingSaves: 'failed',
  }),
  /** The evening couldn't be read with the day. */
  unavailable: withEvening('unavailable'),
} as const;

export type EveningFixture = keyof typeof configs;

const names = Object.keys(configs) as ReadonlyArray<EveningFixture>;
const built = await buildDayPageFixtures(names.map((name) => configs[name]));
const assets = new Map(names.map((name, index) => [name, built[index]]));

export const mountEvening = async (
  page: playwright.Page,
  name: EveningFixture,
): Promise<void> => {
  const fixtureAssets = assets.get(name);
  if (fixtureAssets === undefined) {
    throw new Error(`The ${name} evening fixture was not built.`);
  }
  const hydrationErrors: Array<string> = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      hydrationErrors.push(message.text());
    }
  });
  await mountFixture(page, configs[name], fixtureAssets);
  expect(hydrationErrors).toEqual([]);
};

export const scanPage = async (page: playwright.Page): Promise<void> => {
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

export const eveningCalls = (page: playwright.Page) =>
  page.locator('html').getAttribute('data-evening-calls');

/** Holds back the answers to an evening call, such as `read`, until released. */
export const holdEveningCalls = (
  page: playwright.Page,
  call: string,
): Promise<void> =>
  page.evaluate((name) => {
    (globalThis as unknown as DayPageFixtureWindow).postludeHoldEveningCalls(
      name,
    );
  }, call);

export const releaseEveningCalls = (
  page: playwright.Page,
  call: string,
): Promise<void> =>
  page.evaluate((name) => {
    (globalThis as unknown as DayPageFixtureWindow).postludeReleaseEveningCalls(
      name,
    );
  }, call);

/** See `postludeReloadDay` in `day-page-fixture-contract.ts`. */
export const reloadDay = (
  page: playwright.Page,
  evening: 'read' | 'unavailable',
): Promise<void> =>
  page.evaluate(
    (read) =>
      (globalThis as unknown as DayPageFixtureWindow).postludeReloadDay(read),
    evening,
  );

/** Leaves the day and comes back to it, as following a link away and back does. */
export const revisitDay = (page: playwright.Page): Promise<void> =>
  page.evaluate(() =>
    (globalThis as unknown as DayPageFixtureWindow).postludeRevisitDay(),
  );

/**
 * Closes the day from the keyboard. A pointer has to hold the control, which
 * `day-close-hold.a11y.ts` covers; Enter closes without holding, and at once
 * when motion is reduced.
 */
export const closeDay = async (page: playwright.Page): Promise<void> => {
  const close = page.getByRole('button', { name: 'Close the day' });
  await expect(close).toBeEnabled();
  await close.focus();
  await page.keyboard.press('Enter');
};

export const choose = (
  page: playwright.Page,
  group: string,
  choice: string,
): Promise<void> =>
  page
    .getByRole('group', { name: group })
    .locator('label', { hasText: choice })
    .click();
