/**
 * What the card of a name on the timeline says: what stands behind a task's
 * row or an area over the day. The row already gives the user's time and the
 * agents', and an area's heading the user's, so a card repeats neither, and
 * only the live region says them. It gives how long agents worked while the
 * user did something else, which is what working with agents gained. That is no
 * ratio of the two times, because agents also wait, such as on slow tests, so
 * more agent time isn't more work done.
 *
 * A task's card also lists what was in front in the user's time over the
 * whole day, and an area's gives its agents' time and its prompts.
 * The card of a row that stands for a whole group counts them too.
 */

import { minutesText } from './day-report-format.ts';
import {
  inFrontListOf,
  lengthText,
  rowName,
  spokenAreaOf,
  type TimelineCard,
} from './day-report-timeline-cards.ts';
import { type DrawnRow, holdsAgentWork } from './day-report-timeline-rows.ts';
import {
  type AgentWork,
  agentWorkOf,
  marksOf,
} from './day-report-timeline-work.ts';

const promptLinesOf = (
  rows: ReadonlyArray<DrawnRow>,
): ReadonlyArray<string> => {
  const { prompts = 0, phonePrompts = 0 } = agentWorkOf(rows) ?? {};
  return prompts === 0
    ? []
    : [
        [
          prompts === 1 ? '1 prompt' : `${prompts} prompts`,
          ...(phonePrompts === 0 ? [] : [`${phonePrompts} from the phone`]),
        ].join(' · '),
      ];
};

/** The agents' work a row or an area holds, or nothing where none ran. */
const ranIn = (rows: ReadonlyArray<DrawnRow>): AgentWork | undefined =>
  marksOf(rows).some((mark) => mark.kind === 'run')
    ? agentWorkOf(rows)
    : undefined;

/**
 * How long agents worked while the user did something else, where the user
 * had time on the work too. Without any, all of the agents' time was that.
 */
const elsewhereMinutesOf = (
  yours: number | undefined,
  agents: AgentWork | undefined,
): number =>
  yours === undefined || yours === 0 ? 0 : (agents?.withoutYouMinutes ?? 0);

/**
 * The user's time as the live region says it, or nothing where they had none.
 * A visit too short to count is one, which the drawing leaves out.
 */
const spokenYoursOf = (
  yours: number | undefined,
  rows: ReadonlyArray<DrawnRow>,
): ReadonlyArray<string> =>
  yours === undefined ||
  (yours === 0 &&
    !marksOf(rows).some(
      (mark) => mark.kind === 'screen' || mark.kind === 'focus',
    ))
    ? []
    : [`You ${lengthText(yours)}`];

/**
 * The card of a task's name. `yours` is the user's time on it, which its row
 * leaves out where it is the area's only one. The row's note, which names the
 * threads agents worked in or their project, shows only where what was in
 * front names no thread. A lone row stands for its whole group, so its card
 * also counts the prompts.
 */
export const rowCardOf = (
  row: DrawnRow,
  yours: number | undefined,
  areas: ReadonlyArray<string> | undefined,
  lone = false,
): TimelineCard => {
  const agents = ranIn([row]);
  const elsewhere = elsewhereMinutesOf(yours, agents);
  const namesThreads = (row.inFront ?? []).some(
    ({ kind }) => kind === 'thread',
  );
  return {
    title: rowName(row),
    lines: [
      ...(elsewhere === 0
        ? []
        : [
            `Agents worked ${minutesText(elsewhere)} while you did something else`,
          ]),
      ...(lone ? promptLinesOf([row]) : []),
      ...(row.rest === true ? ["Outside the day's tasks"] : []),
      ...(row.note === undefined || namesThreads
        ? []
        : [holdsAgentWork(row) ? `In T3 Code: ${row.note}` : row.note]),
    ],
    ...inFrontListOf(row.inFront, 'On your screen'),
    spoken: [
      ...spokenYoursOf(yours, [row]),
      ...(agents === undefined ? [] : [`Agents ${lengthText(agents.minutes)}`]),
      ...spokenAreaOf(row, areas),
    ],
  };
};

/** The card of an area's name, over the rows of its group. */
export const areaCardOf = (
  area: string,
  rows: ReadonlyArray<DrawnRow>,
  yours: number | undefined,
): TimelineCard => {
  const agents = ranIn(rows);
  const elsewhere = elsewhereMinutesOf(yours, agents);
  return {
    title: area,
    lines: [
      ...(agents === undefined
        ? []
        : [`Agents · ${lengthText(agents.minutes)}`]),
      ...(elsewhere === 0
        ? []
        : [`${minutesText(elsewhere)} of it while you did something else`]),
      ...promptLinesOf(rows),
    ],
    spoken: spokenYoursOf(yours, rows),
  };
};
