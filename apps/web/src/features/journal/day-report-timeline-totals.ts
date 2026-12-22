/**
 * What the card of a name on the timeline says: what a task's row or an area
 * adds up to over the day. The user's time stands beside the agents', drawn to
 * one scale, with how long both were on it at the same time. The card gives no
 * ratio of the two, because agents also wait, such as on slow tests, so more
 * agent time isn't more work done.
 *
 * A task's card also lists what was in front in the user's time over the
 * whole day, and an area's gives its prompts.
 */

import { minutesText } from './day-report-format.ts';
import {
  entriesOf,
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

/** The user's and the agents' time, side by side where both are known. */
const timesOf = (
  yours: number | undefined,
  work: AgentWork | undefined,
): Pick<TimelineCard, 'times' | 'lines'> => {
  const agents = work === undefined || work.minutes === 0 ? undefined : work;
  if (yours !== undefined && agents !== undefined) {
    return {
      times: { yours, agents: agents.minutes },
      lines:
        agents.withYouMinutes === 0
          ? []
          : [`Both at the same time · ${minutesText(agents.withYouMinutes)}`],
    };
  }
  return {
    lines: [
      ...(yours === undefined ? [] : [`You · ${minutesText(yours)}`]),
      ...(agents === undefined
        ? []
        : [`Agents · ${lengthText(agents.minutes)}`]),
    ],
  };
};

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
  const { lines, ...times } = timesOf(yours, agentWorkOf([row]));
  const namesThreads = (row.inFront ?? []).some(
    ({ kind }) => kind === 'thread',
  );
  return {
    title: rowName(row),
    ...times,
    lines: [
      ...lines,
      ...(row.rest === true ? ["Outside the day's tasks"] : []),
      ...(row.note === undefined || namesThreads
        ? []
        : [holdsAgentWork(row) ? `In T3 Code: ${row.note}` : row.note]),
    ],
    ...(row.inFront === undefined
      ? {}
      : {
          list: { heading: 'On your screen', entries: entriesOf(row.inFront) },
        }),
    spoken: spokenAreaOf(row, areas),
  };
};

/** The card of an area's name, over the rows of its group. */
export const areaCardOf = (
  area: string,
  rows: ReadonlyArray<TimelineRow>,
  yours: number | undefined,
): TimelineCard => {
  const work = agentWorkOf(rows);
  const { lines, ...times } = timesOf(yours, work);
  return {
    title: area,
    ...times,
    lines: [
      ...lines,
      ...(work === undefined || work.prompts === 0 ? [] : [promptsText(work)]),
    ],
  };
};
