/**
 * The timeline's marks that a pointer and the eye find among others: moments
 * in their lanes, one drawn on another where they crowd, a task's agent work
 * under the user's own time, an area's Other row with what its time went to,
 * and a prompt on its run with forced colors.
 */

import { mobileDeviceTag } from '@davidvornholt/browser-testing/playwright-config';
import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { TimelineMark } from '../src/features/journal/schemas/day-report-timeline.ts';
import {
  boxOf,
  crowdedMoments,
  liveRegion,
  markAt,
  markCard,
  middleOf,
  momentLabelsOf,
  momentRow,
  openReport,
  rows,
  spanOf,
  walkedMark,
} from './report-drawing.ts';
import { signIn } from './sign-in.ts';

/** Points at a place with the mouse, or taps it on a touch screen. */
const point = async (
  page: playwright.Page,
  hasTouch: boolean,
  { x, y }: { readonly x: number; readonly y: number },
): Promise<void> => {
  await (hasTouch ? page.touchscreen.tap(x, y) : page.mouse.move(x, y));
};

/** The first moment in time. */
const firstMoment = walkedMark(momentRow);

test("a moment's label shows on its row, and pointing at it shows the moment's card", async ({
  page,
}) => {
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openReport(page, '2020-08-10');
  if (firstMoment.kind !== 'moment') {
    throw new Error('The report has no moment.');
  }
  const label = page.locator('[data-mark-label]', {
    hasText: firstMoment.label,
  });
  await label.scrollIntoViewIfNeeded();
  await expect(label).toBeVisible();
  expect(await momentLabelsOf(page)).toEqual({
    shown: true,
    crossing: [],
    offTrack: [],
  });

  await point(page, false, await middleOf(label));
  await expect(markCard(page)).toBeVisible();
  await expect(markCard(page)).toContainText(firstMoment.label);
  // A pointer's card is not read out: the keyboard reaches the same moment.
  await expect(liveRegion(page)).toHaveText('');
});

/** Two moments at one time, which the timeline draws in two lanes. */
const twinMoments = (rows[momentRow]?.marks ?? []).flatMap(
  (mark, index, marks) =>
    mark.kind === 'moment' &&
    marks.some(
      (other, otherIndex) =>
        otherIndex !== index && other.kind === 'moment' && other.at === mark.at,
    )
      ? [{ index, label: mark.label }]
      : [],
);

test('each of two moments at one time shows its own card, for a pointer or a tap', {
  tag: mobileDeviceTag,
}, async ({ page, hasTouch }) => {
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openReport(page, '2020-08-11');
  expect(twinMoments).toHaveLength(2);
  for (const { index, label } of twinMoments) {
    const tick = markAt(page, momentRow, index);
    await tick.scrollIntoViewIfNeeded();
    await point(page, hasTouch, await middleOf(tick));
    await expect(markCard(page)).toContainText(label);
  }
});

test('where more moments meet than there are lanes, the tick drawn on top shows its own card', {
  tag: mobileDeviceTag,
}, async ({ page, hasTouch }) => {
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openReport(page, '2020-08-12', { crowded: true });
  const last = crowdedMoments.length - 1;
  const tick = markAt(page, momentRow, last);
  await tick.scrollIntoViewIfNeeded();
  const middle = await middleOf(tick);
  // The last moment's tick is drawn on the first one's, in the first lane.
  expect(
    await page.evaluate(
      ([pointX, pointY]) =>
        document.elementFromPoint(pointX, pointY)?.getAttribute('data-mark'),
      [middle.x, middle.y] as const,
    ),
  ).toBe(`${momentRow}:${last}`);
  expect(await spanOf(tick)).toEqual(await spanOf(markAt(page, momentRow, 0)));
  await point(page, hasTouch, middle);
  await expect(markCard(page)).toContainText(crowdedMoments[last] ?? '');
});

/** A task's row, with the user's own time on it and agents' work for it, all in its area's color. */
const task = rows.findIndex(
  (row) =>
    row.area !== undefined &&
    row.marks.some((mark) => mark.kind === 'screen') &&
    row.marks.some((mark) => mark.kind === 'run'),
);
const agentWork = /^(?:Agent running|Prompt)/u;
const taskMark = (kind: TimelineMark['kind']): number =>
  rows[task]?.marks.findIndex((mark) => mark.kind === kind) ?? -1;

/** An area's last row, Other, with more than one stretch of the user's time. */
const otherRow = rows.findIndex(
  (row) =>
    row.rest === true &&
    row.marks.filter((mark) => mark.kind === 'screen').length > 1,
);

test("a task's row draws agents' work as a thin line under the user's own time, a pointer finds each in its lane, and Other says what its time went to", {
  tag: mobileDeviceTag,
}, async ({ page, hasTouch }) => {
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openReport(page, '2020-08-13');
  const yours = markAt(page, task, taskMark('screen'));
  const agents = markAt(page, task, taskMark('run'));
  await yours.scrollIntoViewIfNeeded();
  const bar = await boxOf(yours);
  const line = await boxOf(agents);
  expect(line.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  expect(line.height * 2).toBeLessThanOrEqual(bar.height);

  // Under the user's bar, in the agents' lane, the bar's card doesn't show.
  const barMiddle = bar.x + bar.width / 2;
  await point(page, hasTouch, { x: barMiddle, y: line.y + line.height / 2 });
  await expect(markCard(page)).not.toContainText('Your screen time');
  await point(page, hasTouch, { x: barMiddle, y: bar.y + bar.height / 2 });
  await expect(markCard(page)).toContainText('Your screen time');
  // On the agents' line, the run's card shows, or that of a prompt on it.
  await point(page, hasTouch, {
    x: line.x + line.width / 2,
    y: line.y + line.height / 2,
  });
  await expect(markCard(page)).toContainText(agentWork);

  // A stretch in an area's Other row says that its time went to none of the
  // day's tasks, and what was in front in it and in the row all day.
  const rest = markAt(page, otherRow, 0);
  await rest.scrollIntoViewIfNeeded();
  await point(page, hasTouch, await middleOf(rest));
  await expect(markCard(page)).toContainText("outside the day's tasks");
  await expect(markCard(page)).toContainText('On screen');
  await expect(markCard(page)).toContainText('Over the whole day');
});

test('with forced colors, a prompt keeps an outline of the page color on its run', async ({
  page,
}) => {
  await signIn(page);
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await openReport(page, '2020-08-14');
  const prompt = markAt(page, task, taskMark('prompt'));
  await expect(prompt).toBeVisible();
  expect(
    await prompt.evaluate((element) => {
      const probe = document.createElement('span');
      probe.style.backgroundColor = 'Canvas';
      document.body.append(probe);
      const canvas = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const style = getComputedStyle(element);
      return {
        outline: `${style.outlineStyle} ${style.outlineWidth}`,
        inPageColor: style.outlineColor === canvas,
        apartFromFill: style.outlineColor !== style.backgroundColor,
      };
    }),
  ).toEqual({ outline: 'solid 2px', inPageColor: true, apartFromFill: true });
});
