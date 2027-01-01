/**
 * The day report /wrap wrote, drawn from its document: its parts in words, a
 * block this Postlude doesn't know as words, the timeline read mark by mark
 * from the keyboard, a mark's card for a pointer or a tap, and the report on
 * the narrowest phones.
 */

import { mobileDeviceTag } from '@davidvornholt/browser-testing/playwright-config';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { workLanesOf } from '../src/features/journal/day-report-timeline-rows.ts';
import { sampleReportDocument } from '../src/features/journal/sample/sample-report.ts';
import { sampleDayMetrics } from '../src/features/journal/testing/evening-view.ts';
import { dayPath } from './evening-days.ts';
import { scan } from './pages.ts';
import {
  boxOf,
  bringIntoView,
  cardTextOf,
  drawingOf,
  liveRegion,
  markAt,
  markCard,
  middleOf,
  momentLabelsOf,
  openReport,
  rows,
  scrollsSideways,
  spanOf,
  tabToDrawing,
  unknownBlockText,
  walkedMark,
  walkOf,
  widen,
} from './report-drawing.ts';
import { seedDays, signIn } from './sign-in.ts';

const sourcesHeading = /^Sources/u;
const firstPartHeading = /^Part 1: A slow start/u;
const landedPullRequest = /Landed postlude #\d+: /u;
const drawingHint =
  /^Screen time: (?:\d+ h(?: \d+ min)?|\d+ min)\. The report's text describes the day in words\. Use the arrow keys to read the timeline's marks one at a time\. Left of a task's first mark is what the task adds up to over the day\.$/u;
/** The sample day as recorded: from its first mark, after 07:00, until the report was written. */
const recordedDay = /^07:\d\d–23:00$/u;
/** The time under a pointer a pixel before the axis's end at 23:00. */
const endTime = /^(?:22:5\d|23:00)$/u;
/** A corner of the window, away from the drawing. */
const awayPx = 4;
/** Longer than a card stays once the pointer has left it and its mark. */
const pastHideDelayMs = 600;

test("a report is drawn with its parts in words, a block it doesn't know as words, and its sources folded, in both colour schemes", async ({
  page,
}) => {
  await signIn(page);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await openReport(page, '2020-08-03');

  await expect(
    page.getByRole('group', { name: 'The day in numbers' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'The day in parts', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: firstPartHeading }),
  ).toBeVisible();
  // The day's screen time has no mark or name of its own to read it from.
  await expect(drawingOf(page)).toHaveAccessibleDescription(drawingHint);
  await expect(page.getByText(unknownBlockText)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Show full timeline' }),
  ).toHaveCount(0);
  // /wrap wrote the report at 23:00 on the day itself, so the axis ends
  // there, where the record stops, and the day's own heading gives the day
  // as recorded, from its first mark until then.
  await expect(drawingOf(page)).toHaveAccessibleName(
    'Timeline: a drawing of the day by the hour, until 23:00, when the report was written',
  );
  await expect(drawingOf(page).getByText(recordedDay)).toBeVisible();
  // A pointer resting at the tracks' end reads the time there on the axis,
  // and the time goes when the pointer leaves the drawing.
  const track = drawingOf(page).locator('[data-track]').first();
  await bringIntoView(track);
  const trackBox = await track.boundingBox();
  const pointerTime = drawingOf(page).getByText(endTime);
  await page.mouse.move(
    (trackBox?.x ?? 0) + (trackBox?.width ?? 0) - 1,
    (trackBox?.y ?? 0) + (trackBox?.height ?? 0) / 2,
  );
  await expect(pointerTime).toBeVisible();
  await page.mouse.move(awayPx, awayPx);
  await expect(pointerTime).toBeHidden();
  await scan(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await scan(page);

  // A section /wrap folded away opens from its heading.
  const sources = page.getByRole('button', { name: sourcesHeading });
  await expect(sources).toHaveAttribute('aria-expanded', 'false');
  const regionId = await sources.getAttribute('aria-controls');
  await sources.click();
  await expect(sources).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator(`[id="${regionId}"]`)).toBeVisible();

  // A mark's card and its ring, reached from the keyboard.
  await tabToDrawing(page);
  await expect(markCard(page)).toBeVisible();
  await scan(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await scan(page);
});

test("the timeline's marks are read one at a time from the keyboard, each row's first mark from Home", async ({
  page,
}) => {
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openReport(page, '2020-08-04');

  await tabToDrawing(page);
  const live = liveRegion(page);
  const card = markCard(page);
  await expect(live).toHaveText(cardTextOf(0, walkedMark(0)));
  await expect(card).toBeVisible();
  await expect(card).toContainText('Part 1 · A slow start');
  await page.keyboard.press('ArrowRight');
  await expect(live).toHaveText(cardTextOf(0, walkedMark(0, 1)));

  // Down reaches each row in turn, and Home its first mark in time.
  const kinds = new Set<string>();
  const laterRows = [...rows.keys()].filter(
    (index) => index > 0 && (rows[index]?.marks.length ?? 0) > 0,
  );
  for (const index of laterRows) {
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Home');
    const mark = walkedMark(index);
    await expect(live).toHaveText(cardTextOf(index, mark));
    kinds.add(mark.kind);
  }
  expect([...kinds].sort()).toEqual([
    'appointment',
    'mail',
    'moment',
    'pullRequest',
    'run',
    'screen',
  ]);

  // A task's marks, the user's own time on it, an agent's run and the run's
  // prompt, say its area, which only its group's heading shows.
  const task = rows.findIndex((row) =>
    row.marks.some((mark) => mark.kind === 'run'),
  );
  expect(
    walkOf(task)
      .slice(0, 3)
      .map((mark) => mark.kind),
  ).toEqual(['screen', 'run', 'prompt']);
  // The first run landed a pull request, and its card says which.
  expect(cardTextOf(task, walkedMark(task, 1))).toMatch(landedPullRequest);
  const area = `Area: ${rows[task]?.area}`;
  for (const _ of laterRows.slice(laterRows.indexOf(task) + 1)) {
    await page.keyboard.press('ArrowUp');
  }
  await page.keyboard.press('Home');
  for (const place of [0, 1, 2]) {
    if (place > 0) {
      await page.keyboard.press('ArrowRight');
    }
    await expect(live).toHaveText(cardTextOf(task, walkedMark(task, place)));
    await expect(live).toContainText(area);
  }

  // Escape only hides the card: focus and the page stay on the day, and the
  // next key shows a card again. Held down, Escape repeats, and the repeats
  // find no card open but still leave the page on the day. Leaving the
  // drawing hides the card too.
  await page.keyboard.down('Escape');
  await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  await expect(card).toBeHidden();
  await expect(live).toHaveText('');
  await expect(drawingOf(page)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(card).toBeVisible();
  await expect(page).toHaveURL(dayPath('2020-08-04'));
  await page.keyboard.press('Tab');
  await expect(card).toBeHidden();
  await expect(drawingOf(page)).not.toBeFocused();
});

/** A mouse shows the nearest mark's card, which stays while the pointer is on it, and goes once it leaves or on Escape. */
const pointAtMarks = async (page: Page): Promise<void> => {
  const card = markCard(page);
  await bringIntoView(markAt(page, 0, 1));
  const mark = await middleOf(markAt(page, 0, 1));
  await page.mouse.move(mark.x, mark.y);
  await expect(card).toBeVisible();
  await expect(card).toContainText('Part 2 · Into the work');
  // A pointer's card is not read out: the keyboard reaches the same marks.
  await expect(liveRegion(page)).toHaveText('');

  const onCard = await middleOf(card);
  await page.mouse.move(onCard.x, onCard.y);
  // The card has to be seen to stay, so the journey waits out its delay.
  await page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        setTimeout(resolve, ms);
      }),
    pastHideDelayMs,
  );
  await expect(card).toBeVisible();
  await page.mouse.move(4, 4);
  await expect(card).toBeHidden();

  // Escape hides the card and leaves the page on the day, where the next
  // visit shows it again.
  await page.mouse.move(mark.x, mark.y);
  await expect(card).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await page.mouse.move(4, 4);
  await page.mouse.move(mark.x, mark.y);
  await expect(card).toBeVisible();
  await page.mouse.move(4, 4);
  await expect(page).toHaveURL(dayPath('2020-08-05'));
};

/** A tap shows a mark's card, and a second tap or one elsewhere hides it. */
const tapMarks = async (page: Page): Promise<void> => {
  const card = markCard(page);
  await bringIntoView(markAt(page, 0, 0));
  const first = await middleOf(markAt(page, 0, 0));
  await page.touchscreen.tap(first.x, first.y);
  await expect(card).toBeVisible();
  await expect(card).toContainText('Part 1 · A slow start');
  await expect(liveRegion(page)).toHaveText(cardTextOf(0, walkedMark(0)));
  await page.touchscreen.tap(first.x, first.y);
  await expect(card).toBeHidden();

  const second = await middleOf(markAt(page, 0, 1));
  await page.touchscreen.tap(second.x, second.y);
  await expect(card).toContainText('Part 2 · Into the work');
  const heading = await middleOf(
    page.getByRole('heading', { name: 'Timeline', exact: true }),
  );
  await page.touchscreen.tap(heading.x, heading.y);
  await expect(card).toBeHidden();
};

test(
  "a mark's card shows for a pointer or a tap, and goes again",
  {
    tag: mobileDeviceTag,
  },
  async ({ page, hasTouch }) => {
    await signIn(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openReport(page, '2020-08-05');
    await (hasTouch ? tapMarks(page) : pointAtMarks(page));
    await expect(markCard(page)).toBeHidden();
  },
);

/** The first stretch of screen time, whose card is the widest a timeline shows. */
const screenRow = rows.findIndex((row) =>
  row.marks.some((mark) => mark.kind === 'screen'),
);
const screenMark =
  rows[screenRow]?.marks.findIndex((mark) => mark.kind === 'screen') ?? 0;

/** A task's label beside its total, which may run onto a second line beside the agents' lane. */
const twoLaneLabel = rows.find(
  (row) => workLanesOf(row) !== undefined && row.total !== undefined,
)?.label;

/** Shows the widest card by pointer or tap, and gives its left and right edges. */
const widestCardOf = async (
  page: Page,
  hasTouch: boolean,
): Promise<{ readonly left: number; readonly right: number }> => {
  const mark = markAt(page, screenRow, screenMark);
  await bringIntoView(mark);
  const { x, y } = await middleOf(mark);
  await (hasTouch ? page.touchscreen.tap(x, y) : page.mouse.move(x, y));
  await expect(markCard(page)).toContainText('You · ');
  const box = await markCard(page).boundingBox();
  return { left: box?.x ?? -1, right: (box?.x ?? 0) + (box?.width ?? 0) };
};

/** The hour labels keep apart, the labels and moments fit, and so does the widest card. */
const expectKeptToScreen = async (
  page: Page,
  width: number,
  hasTouch: boolean,
): Promise<void> => {
  const labels = drawingOf(page).locator(
    'xpath=./div[@aria-hidden]/div[1]/span[2]/span',
  );
  expect(await labels.count()).toBeGreaterThan(1);
  const spans = (await Promise.all((await labels.all()).map(spanOf))).sort(
    (a, b) => a.left - b.left,
  );
  for (const [index, span] of spans.entries()) {
    const next = spans[index + 1];
    expect(next === undefined || next.left - span.right >= 4).toBe(true);
    expect(span.right).toBeLessThanOrEqual(width);
  }
  // A row's total leaves its label room for a word or so, or all of a
  // shorter label, on one line or, beside two lanes, on two.
  const cramped = await drawingOf(page).evaluate((drawing) =>
    [...drawing.querySelectorAll('[data-track]')]
      .flatMap((track) => {
        const label = track.previousElementSibling?.firstElementChild;
        return label?.nextElementSibling ? [label] : [];
      })
      .map((label) => ({
        label: label.textContent,
        shown: label.getBoundingClientRect().width,
        cut:
          label.scrollWidth > label.clientWidth ||
          label.scrollHeight > label.clientHeight,
      })),
  );
  expect(cramped.map(({ label }) => label)).toContain(twoLaneLabel);
  expect(cramped.filter(({ shown, cut }) => cut && shown < 40)).toEqual([]);
  expect(await momentLabelsOf(page)).toEqual({
    shown: true,
    crossing: [],
    offTrack: [],
  });
  expect(await scrollsSideways(page)).toBe(false);

  const card = await widestCardOf(page, hasTouch);
  expect(card.left).toBeGreaterThanOrEqual(0);
  expect(card.right).toBeLessThanOrEqual(width);
  expect(await scrollsSideways(page)).toBe(false);
};

test(
  'at 320 and 390 px the hour labels keep apart, and the report keeps to the screen',
  {
    tag: mobileDeviceTag,
  },
  async ({ page, hasTouch }) => {
    await signIn(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await openReport(page, '2020-08-06');
      await expect(page.getByRole('button', widen)).toBeHidden();
      await expectKeptToScreen(page, width, hasTouch);
      await scan(page);
    }
  },
);

test(
  'a long gap gives the active hours more room until the reader shows the full timeline',
  {
    tag: mobileDeviceTag,
  },
  async ({ page, isMobile }) => {
    const date = '2020-08-08';
    const metrics = { ...sampleDayMetrics(date), offComputerMinutes: 240 };
    await signIn(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedDays(page, [
      {
        date,
        rating: { energy: 'okay', progress: 'solid', repeatDay: 'yes' },
        report: {
          metrics,
          document: sampleReportDocument(metrics),
          generatedAt: `${date}T21:00:00.000Z`,
        },
      },
    ]);
    await page.goto(dayPath(date));
    await page.getByRole('button', { name: 'Show the report' }).click();
    const gap = page.getByText('07:12–11:28 · 4 h 16 min compressed', {
      exact: false,
    });
    await expect(gap).toBeVisible();
    if (!isMobile) {
      await page.getByRole('button', widen).click();
    }
    const screen = markAt(page, 2, 0);
    const compressed = await boxOf(screen);
    const drawingWidth = (await boxOf(drawingOf(page))).width;
    await expect(
      drawingOf(page).getByText('09:00', { exact: true }),
    ).toBeHidden();
    expect(await scrollsSideways(page)).toBe(false);
    await scan(page);
    await page.getByRole('button', { name: 'Show full timeline' }).click();
    await expect(gap).toBeHidden();
    expect((await boxOf(screen)).width).toBeLessThan(compressed.width);
    expect((await boxOf(drawingOf(page))).width).toBe(drawingWidth);
    await scan(page);
    await page.getByRole('button', { name: 'Compress long gaps' }).click();
    await expect(gap).toBeVisible();
    expect((await boxOf(screen)).width).toBeCloseTo(compressed.width, 1);
  },
);
