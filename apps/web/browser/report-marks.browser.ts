/**
 * The timeline's marks that a pointer and the eye find among others: moments
 * in their lanes, one drawn on another where they crowd, a task's agent work
 * under the user's own time, the names of tasks and areas with what each adds
 * up to, an area's Other row with what its time went to,
 * and a prompt on its run with forced colors.
 */

import { mobileDeviceTag } from '@davidvornholt/browser-testing/playwright-config';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { TimelineMark } from '../src/features/journal/schemas/day-report-timeline.ts';
import {
  boxOf,
  bringIntoView,
  crowdedMoments,
  liveRegion,
  markAt,
  markCard,
  middleOf,
  momentLabelsOf,
  momentRow,
  nameAt,
  openReport,
  rows,
  spanOf,
  tabToDrawing,
  walkedMark,
} from './report-drawing.ts';
import { signIn } from './sign-in.ts';

/** Points at a place with the mouse, or taps it on a touch screen. */
const point = async (
  page: Page,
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
  await bringIntoView(label);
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

test(
  'each of two moments at one time shows its own card, for a pointer or a tap',
  {
    tag: mobileDeviceTag,
  },
  async ({ page, hasTouch }) => {
    await signIn(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openReport(page, '2020-08-11');
    expect(twinMoments).toHaveLength(2);
    for (const { index, label } of twinMoments) {
      const tick = markAt(page, momentRow, index);
      await bringIntoView(tick);
      await point(page, hasTouch, await middleOf(tick));
      await expect(markCard(page)).toContainText(label);
    }
  },
);

test(
  'where more moments meet than there are lanes, the tick drawn on top shows its own card',
  {
    tag: mobileDeviceTag,
  },
  async ({ page, hasTouch }) => {
    await signIn(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openReport(page, '2020-08-12', { crowded: true });
    const last = crowdedMoments.length - 1;
    const tick = markAt(page, momentRow, last);
    await bringIntoView(tick);
    const middle = await middleOf(tick);
    // The last moment's tick is drawn on the first one's, in the first lane.
    expect(
      await page.evaluate(
        ([pointX, pointY]) =>
          document.elementFromPoint(pointX, pointY)?.getAttribute('data-mark'),
        [middle.x, middle.y] as const,
      ),
    ).toBe(`${momentRow}:${last}`);
    expect(await spanOf(tick)).toEqual(
      await spanOf(markAt(page, momentRow, 0)),
    );
    await point(page, hasTouch, middle);
    await expect(markCard(page)).toContainText(crowdedMoments[last] ?? '');
  },
);

/** A task's row, with the user's own time on it and agents' work for it, all in its area's color. */
const task = rows.findIndex(
  (row) =>
    row.area !== undefined &&
    row.marks.some((mark) => mark.kind === 'screen') &&
    row.marks.some((mark) => mark.kind === 'run'),
);
const yourTime = /You · \d\d:\d\d/u;
const agentWork = /(?:Agents|Prompt|Prompt from the phone) · \d\d:\d\d/u;
const taskMark = (kind: TimelineMark['kind']): number =>
  rows[task]?.marks.findIndex((mark) => mark.kind === kind) ?? -1;

/** The agents' time without the user on it, in the card of a task's and an area's name. */
const withoutYou = /Agents worked .+ while you did something else/u;
const areaWithoutYou = /Agents · .+ of it while you did something else/u;
const promptCount = /\d prompts?/u;

/** An area's last row, Other, with more than one stretch of the user's time. */
const otherRow = rows.findIndex(
  (row) =>
    row.rest === true &&
    row.marks.filter((mark) => mark.kind === 'screen').length > 1,
);

test(
  "a task's row draws agents' work as a thin line under the user's own time, a pointer finds each in its lane, and Other says what its time went to",
  {
    tag: mobileDeviceTag,
  },
  async ({ page, hasTouch }) => {
    await signIn(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openReport(page, '2020-08-13');
    const yours = markAt(page, task, taskMark('screen'));
    const agents = markAt(page, task, taskMark('run'));
    await bringIntoView(yours);
    const bar = await boxOf(yours);
    const line = await boxOf(agents);
    expect(line.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(line.height * 2).toBeLessThanOrEqual(bar.height);

    // Under the user's bar, in the agents' lane, the bar's card doesn't show.
    const barMiddle = bar.x + bar.width / 2;
    await point(page, hasTouch, { x: barMiddle, y: line.y + line.height / 2 });
    await expect(markCard(page)).not.toContainText(yourTime);
    await point(page, hasTouch, { x: barMiddle, y: bar.y + bar.height / 2 });
    await expect(markCard(page)).toContainText(yourTime);
    // On the agents' line, the run's card shows, or that of a prompt on it.
    await point(page, hasTouch, {
      x: line.x + line.width / 2,
      y: line.y + line.height / 2,
    });
    await expect(markCard(page)).toContainText(agentWork);

    const rest = nameAt(page, otherRow, 'row');
    await bringIntoView(rest);
    await point(page, hasTouch, await middleOf(rest));
    await expect(markCard(page)).toContainText("Outside the day's tasks");
    await expect(markCard(page)).toContainText('On your screen');
  },
);

test(
  "a task's and an area's name show how long agents worked while the user did something else, from a pointer, a tap or the keyboard",
  {
    tag: mobileDeviceTag,
  },
  async ({ page, hasTouch }) => {
    await signIn(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openReport(page, '2020-08-15');
    const card = markCard(page);
    const name = nameAt(page, task, 'row');
    await bringIntoView(name);
    await point(page, hasTouch, await middleOf(name));
    await expect(card).toContainText(rows[task]?.label ?? '');
    await expect(card).toContainText(withoutYou);

    // Beside a wide screen's names the card leaves them free, so a pointer can
    // run down them, and on a phone it goes under the name.
    const names = await boxOf(name);
    const shown = await boxOf(card);
    expect(
      shown.x >= names.x + names.width || shown.y >= names.y + names.height,
    ).toBe(true);

    const area = nameAt(page, task, 'area');
    await point(page, hasTouch, await middleOf(area));
    await expect(card).toContainText(rows[task]?.area ?? '');
    await expect(card).toContainText(areaWithoutYou);
    await expect(card).toContainText(promptCount);
    await page.keyboard.press('Escape');

    // From the task's first mark, Left reaches its name and then its area's.
    await tabToDrawing(page);
    const reachable = [...rows.keys()].filter(
      (index) =>
        index > 0 && index <= task && (rows[index]?.marks.length ?? 0) > 0,
    );
    for (const _ of reachable) {
      await page.keyboard.press('ArrowDown');
    }
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowLeft');
    await expect(liveRegion(page)).toHaveText(
      new RegExp(`^${rows[task]?.label}\\. .*You \\d.*Agents \\d`, 'u'),
    );
    await page.keyboard.press('ArrowLeft');
    await expect(liveRegion(page)).toHaveText(
      new RegExp(`^${rows[task]?.area}\\. .*You \\d`, 'u'),
    );
  },
);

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
