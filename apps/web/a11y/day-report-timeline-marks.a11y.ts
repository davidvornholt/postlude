/**
 * The timeline's marks that a pointer and the eye find among others: moments
 * in their lanes, one drawn on another where they crowd, and a prompt on its
 * run with forced colors.
 */

import { mobileDeviceTag } from '@davidvornholt/a11y-testing/playwright-config';
import { expect, test } from '@playwright/test';

import {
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
} from './day-report-document-test-support.ts';
import { crowdedMoments, mountEvening } from './evening-flow-test-support.ts';

/** The first moment in time. */
const firstMoment = walkedMark(momentRow);

test("a moment's label shows on its row, and pointing at it shows the moment's card", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountEvening(page, 'report');
  await openReport(page);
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

  const { x, y } = await middleOf(label);
  await page.mouse.move(x, y);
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
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountEvening(page, 'report');
  await openReport(page);
  expect(twinMoments).toHaveLength(2);
  for (const { index, label } of twinMoments) {
    const tick = markAt(page, momentRow, index);
    await tick.scrollIntoViewIfNeeded();
    const { x, y } = await middleOf(tick);
    await (hasTouch ? page.touchscreen.tap(x, y) : page.mouse.move(x, y));
    await expect(markCard(page)).toContainText(label);
  }
});

test('where more moments meet than there are lanes, the tick drawn on top shows its own card', {
  tag: mobileDeviceTag,
}, async ({ page, hasTouch }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountEvening(page, 'crowdedMoments');
  await openReport(page);
  const last = crowdedMoments.length - 1;
  const tick = markAt(page, momentRow, last);
  await tick.scrollIntoViewIfNeeded();
  const { x, y } = await middleOf(tick);
  // The last moment's tick is drawn on the first one's, in the first lane.
  expect(
    await page.evaluate(
      ([pointX, pointY]) =>
        document.elementFromPoint(pointX, pointY)?.getAttribute('data-mark'),
      [x, y] as const,
    ),
  ).toBe(`${momentRow}:${last}`);
  expect(await spanOf(tick)).toEqual(await spanOf(markAt(page, momentRow, 0)));
  await (hasTouch ? page.touchscreen.tap(x, y) : page.mouse.move(x, y));
  await expect(markCard(page)).toContainText(crowdedMoments[last] ?? '');
});

/** A line of work's first prompt, drawn in its area's color on its run. */
const lineOfWork = rows.findIndex(
  (row) =>
    row.area !== undefined && row.marks.some((mark) => mark.kind === 'prompt'),
);
const linePrompt =
  rows[lineOfWork]?.marks.findIndex((mark) => mark.kind === 'prompt') ?? -1;

test('with forced colors, a prompt keeps an outline of the page color on its run', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await mountEvening(page, 'report');
  await openReport(page);
  const prompt = markAt(page, lineOfWork, linePrompt);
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
