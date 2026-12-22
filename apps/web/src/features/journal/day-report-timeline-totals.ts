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
 */

import { minutesText } from './day-report-format.ts';
import {
  inFrontListOf,
  lengthText,
  rowName,
  spokenAreaOf,
  type TimelineCard,
} from './day-report-timeline-cards.ts';
import { holdsAgentWork } from './day-report-timeline-rows.ts';
import { type AgentWork, agentWorkOf } from './day-report-timeline-work.ts';
import type { TimelineRow } from './schemas/day-report-timeline.ts';

const promptsText = ({ prompts, phonePrompts }: AgentWork): string =>
  [
    prompts === 1 ? '1 prompt' : `${prompts} prompts`,
    ...(phonePrompts === 0 ? [] : [`${phonePrompts} from the phone`]),
  ].join(' · ');

/** The agents' work a row or an area holds, or nothing where none ran. */
const ranIn = (work: AgentWork | undefined): AgentWork | undefined =>
  work === undefined || work.minutes === 0 ? undefined : work;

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
 * The times the drawing gives beside a name, for the live region. Like the
 * drawing, it leaves out the user's where they had none on what agents did.
 */
const spokenTimesOf = (
  yours: number | undefined,
  agents: AgentWork | undefined,
): ReadonlyArray<string> => [
  ...(yours === undefined || (yours === 0 && agents !== undefined)
    ? []
    : [`You ${lengthText(yours)}`]),
  ...(agents === undefined ? [] : [`Agents ${lengthText(agents.minutes)}`]),
];

/**
 * The card of a task's name. `yours` is the user's time on it, which its row
 * leaves out where it is the area's only one. The row's note, which names the
 * threads agents worked in or their project, shows only where what was in
 * front names no thread.
 */
export const rowCardOf = (
  row: TimelineRow,
  yours: number | undefined,
  areas: ReadonlyArray<string> | undefined,
): TimelineCard => {
  const agents = ranIn(agentWorkOf([row]));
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
      ...(row.rest === true ? ["Outside the day's tasks"] : []),
      ...(row.note === undefined || namesThreads
        ? []
        : [holdsAgentWork(row) ? `In T3 Code: ${row.note}` : row.note]),
    ],
    ...inFrontListOf(row.inFront, 'On your screen'),
    spoken: [...spokenTimesOf(yours, agents), ...spokenAreaOf(row, areas)],
  };
};

/** The card of an area's name, over the rows of its group. */
export const areaCardOf = (
  area: string,
  rows: ReadonlyArray<TimelineRow>,
  yours: number | undefined,
): TimelineCard => {
  const work = agentWorkOf(rows);
  const agents = ranIn(work);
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
      ...(work === undefined || work.prompts === 0 ? [] : [promptsText(work)]),
    ],
    spoken: spokenTimesOf(yours, undefined),
  };
};
