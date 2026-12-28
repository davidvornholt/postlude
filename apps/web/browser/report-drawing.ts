/**
 * The day report the report journeys read: a made-up report seeded on a day
 * of 2020 of their own, rated so the report can be shown, and the ways into
 * its drawing, a mark's card and what it reads out, the figure that widens,
 * where things are, and the moments' labels.
 *
 * Every report is the sample /wrap document of one fixed day, moved to the
 * journey's day, so each journey draws the same marks: moments that meet, a
 * task with agents' runs, and a landed pull request.
 */

import type * as playwright from '@playwright/test';
import { expect } from '@playwright/test';

import {
  cardOf,
  cardText,
} from '../src/features/journal/day-report-timeline-cards.ts';
import { walkOrderOf } from '../src/features/journal/day-report-timeline-layout.ts';
import { drawnGroupsOf } from '../src/features/journal/day-report-timeline-rows.ts';
import type { JournalDate } from '../src/features/journal/journal-day.ts';
import { sampleReportDocument } from '../src/features/journal/sample/sample-report.ts';
import type { ReportDocument } from '../src/features/journal/schemas/day-report-blocks.ts';
import type {
  TimelineBlock,
  TimelineMark,
  TimelineRow,
} from '../src/features/journal/schemas/day-report-timeline.ts';
import { sampleDayMetrics } from '../src/features/journal/testing/evening-view.ts';
import { dayPath } from './evening-days.ts';
import type { SeedDay } from './seed.ts';
import { seedDays } from './sign-in.ts';

/** The day whose sample document every report is made from. */
const sampleDay = '2026-08-26';

/** What a later Postlude might add to the catalogue, which this one draws as words. */
export const unknownBlockText = 'A block from a later version of Postlude.';

const sampleDocument = sampleReportDocument(sampleDayMetrics(sampleDay));

const timelineOf = (document: ReportDocument): TimelineBlock => {
  const timeline = document.blocks.find(
    (block): block is TimelineBlock => block.kind === 'timeline',
  );
  if (timeline === undefined) {
    throw new Error('The report document has no timeline.');
  }
  return timeline;
};

/** The document's timeline, which the journeys walk mark by mark. */
const timeline = timelineOf(sampleDocument);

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
  crowdMoments(timeline)
    .groups.flatMap((group) => group.rows)
    .find((row) => row.marks.some((mark) => mark.kind === 'moment'))?.marks ??
  []
).flatMap((mark) => (mark.kind === 'moment' ? [mark.label] : []));

/** The sample document on another day, with a block this Postlude doesn't know. */
const documentOn = (date: JournalDate, crowded: boolean): ReportDocument => {
  const blocks = sampleDocument.blocks.map((block) =>
    crowded && block.kind === 'timeline' ? crowdMoments(block) : block,
  );
  const document = {
    ...sampleDocument,
    blocks: [
      ...blocks,
      { kind: 'chart', title: 'Later', caption: unknownBlockText },
    ],
  } as ReportDocument;
  return JSON.parse(
    JSON.stringify(document).replaceAll(sampleDay, date),
  ) as ReportDocument;
};

/**
 * A summer day of 2020 with its report, written by /wrap at 23:00 on the day,
 * and all three ratings, so the report can be shown while the day is open.
 * One of the numbers is left unmeasured, as /wrap leaves a gap.
 */
export const reportDay = (date: JournalDate, crowded: boolean): SeedDay => ({
  date,
  rating: { energy: 'okay', progress: 'solid', repeatDay: 'yes' },
  report: {
    metrics: { ...sampleDayMetrics(date), landedPrs: null },
    document: documentOn(date, crowded),
    generatedAt: `${date}T21:00:00.000Z`,
  },
});

export const drawingOf = (page: playwright.Page): playwright.Locator =>
  page.getByRole('group', {
    name: 'Timeline: a drawing of the day by the hour',
  });

/** Seeds the report's day, opens it and shows its report. */
export const openReport = async (
  page: playwright.Page,
  date: JournalDate,
  options: { readonly crowded?: boolean } = {},
): Promise<void> => {
  await seedDays(page, [reportDay(date, options.crowded === true)]);
  await page.goto(dayPath(date));
  await page.getByRole('button', { name: 'Show the report' }).click();
  await expect(drawingOf(page)).toBeVisible();
};

export const widen = { name: 'Widen the timeline' } as const;

/** The report's timeline rows, in the order the drawing shows them. */
export const rows: ReadonlyArray<TimelineRow> = drawnGroupsOf(timeline).flatMap(
  (group) => group.rows,
);

const rowAt = (rowIndex: number): TimelineRow => {
  const row = rows[rowIndex];
  if (row === undefined) {
    throw new Error(`There is no row ${rowIndex}.`);
  }
  return row;
};

/** The marks of a row in the order the arrow keys walk them. */
export const walkOf = (rowIndex: number): ReadonlyArray<TimelineMark> => {
  const row = rowAt(rowIndex);
  return walkOrderOf(row.marks).flatMap((index) => {
    const mark = row.marks[index];
    return mark === undefined ? [] : [mark];
  });
};

/** The mark the arrow keys reach at a place in a row's walk, the first by default. */
export const walkedMark = (rowIndex: number, place = 0): TimelineMark => {
  const mark = walkOf(rowIndex)[place];
  if (mark === undefined) {
    throw new Error(`Row ${rowIndex} has no mark ${place}.`);
  }
  return mark;
};

/** What the live region reads out for a mark of a row. */
export const cardTextOf = (rowIndex: number, mark: TimelineMark): string =>
  cardText(cardOf(mark, rowAt(rowIndex), timeline.areas));

/** The card a mark shows, beside the drawing. */
export const markCard = (page: playwright.Page): playwright.Locator =>
  drawingOf(page).locator('xpath=following-sibling::div[1]');

/** The live region that reads out the mark a reader reached. */
export const liveRegion = (page: playwright.Page): playwright.Locator =>
  drawingOf(page).locator('xpath=following-sibling::p[@aria-live]');

/** The figure that holds the drawing and its legend, which widens. */
export const figureOf = (page: playwright.Page): playwright.Locator =>
  drawingOf(page).locator('xpath=../..');

/** The background of the report's sunken panel, which widens with the figure. */
export const panelOf = (page: playwright.Page): playwright.Locator =>
  page.locator('[data-wide-panel] > [aria-hidden="true"]');

/** The figure's place in the text column, which never moves. */
export const slotOf = (page: playwright.Page): playwright.Locator =>
  drawingOf(page).locator('xpath=../../..');

export const markAt = (
  page: playwright.Page,
  row: number,
  mark: number,
): playwright.Locator => page.locator(`[data-mark="${row}:${mark}"]`);

/** The name of a task's row, or of the area its group is in, on the group's first row. */
export const nameAt = (
  page: playwright.Page,
  row: number,
  name: 'row' | 'area',
): playwright.Locator => page.locator(`[data-mark="${row}:${name}"]`);

export const boxOf = async (
  locator: playwright.Locator,
): Promise<{ x: number; y: number; width: number; height: number }> => {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error('The element has no box.');
  }
  return box;
};

/**
 * Scrolls to a mark or a name, and resolves once the page has been told of
 * the scroll. The browser tells it only with its next frame, which on a busy
 * machine comes after the pointer has shown the card, and a scroll hides it.
 */
export const bringIntoView = async (
  locator: playwright.Locator,
): Promise<void> => {
  await locator.scrollIntoViewIfNeeded();
  await locator.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
};

export type Span = { readonly left: number; readonly right: number };

export const spanOf = async (locator: playwright.Locator): Promise<Span> => {
  const box = await boxOf(locator);
  return { left: box.x, right: box.x + box.width };
};

export const middleOf = async (
  locator: playwright.Locator,
): Promise<{ x: number; y: number }> => {
  const box = await boxOf(locator);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Tabs from the report's own button to the drawing, past the widen control where there is one. */
export const tabToDrawing = async (page: playwright.Page): Promise<void> => {
  await page.getByRole('button', { name: 'Hide the report' }).focus();
  const drawing = drawingOf(page);
  for (const _ of [1, 2, 3]) {
    if (
      await drawing.evaluate((element) => element === document.activeElement)
    ) {
      return;
    }
    await page.keyboard.press('Tab');
  }
  await expect(drawing).toBeFocused();
};

export const scrollsSideways = (page: playwright.Page): Promise<boolean> =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );

/** The row of moments. */
export const momentRow = rows.findIndex((row) =>
  row.marks.some((mark) => mark.kind === 'moment'),
);

/**
 * Whether the moments' labels show, and those that run into another label or
 * a tick, or off their track.
 */
export const momentLabelsOf = (page: playwright.Page) =>
  drawingOf(page).evaluate((drawing) => {
    const rectOf = (element: Element) => element.getBoundingClientRect();
    const labels = [...drawing.querySelectorAll('[data-mark-label]')];
    const track = labels[0]?.closest('[data-track]');
    const ticks = [...(track?.querySelectorAll('[data-mark]') ?? [])];
    const meet = (a: DOMRect, b: DOMRect) =>
      a.left < b.right &&
      b.left < a.right &&
      a.top < b.bottom &&
      b.top < a.bottom;
    const edges =
      track === null || track === undefined ? undefined : rectOf(track);
    return {
      shown: labels.length > 0,
      crossing: labels.flatMap((label, index) =>
        [...labels.slice(index + 1), ...ticks]
          .filter((other) => meet(rectOf(label), rectOf(other)))
          .map(
            (other) =>
              `${label.textContent} and ${other.textContent || 'a tick'}`,
          ),
      ),
      offTrack: labels.flatMap((label) =>
        edges !== undefined &&
        (rectOf(label).left < edges.left - 0.5 ||
          rectOf(label).right > edges.right + 0.5)
          ? [label.textContent]
          : [],
      ),
    };
  });
