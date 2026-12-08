/**
 * What a timeline mark's card says: what the mark is, when, and what it
 * holds. It says only what the mark holds, which by the schema is never a
 * word of a prompt or a conversation.
 *
 * A screen-time card answers why its stretch counted as focus or didn't, by
 * the activity summary's rule: a focus block lasts while every switch away
 * from its area is shorter than two minutes, and needs 25 minutes at the
 * computer. Its bar joins those short switches, so the card gives the minutes
 * on screen within the stretch when they are fewer than the stretch is long.
 *
 * Screen time and focus are named by their area: the mark's own or its row's,
 * and in a timeline that doesn't name areas, the row's label, since each of
 * its areas had a row of its own. Screen time in a task's row, one that names
 * an area or holds agents' work, is the user's own time on the task, so its
 * card names the task as an agent's run beside it does, and says who spent
 * it. A run, a prompt and the user's time on a task say the area of their
 * row, and the user's time on a task in no area says so, since only the
 * group heading, which assistive technology doesn't read, shows it otherwise.
 * The user's time in an area's last row, Other, is the area's time outside the
 * day's tasks, and its card says so.
 *
 * A stretch's card lists what was in front in it, and in a row of more than
 * one stretch, such as a task's, also what was in front in the row over the
 * whole day, so a short stretch still shows what the row's time went to.
 */

import {
  clockOf,
  clockRange,
  minutesBetween,
  minutesText,
} from './day-report-format.ts';
import type {
  InFront,
  ScreenFocus,
  TimelineMark,
  TimelineRow,
} from './schemas/day-report-timeline.ts';

/** The summary's switch grace: a switch away this long ends a focus block. */
const switchGraceMinutes = 2;
const millisecondsPerMinute = 60_000;
const secondsPerMinute = 60;

/** An entry of a card's list: what it names, such as an app, a detail, such as a window's title, and how long. */
export type CardEntry = {
  readonly name: string;
  readonly detail?: string;
  readonly time: string;
};

export type CardList = {
  readonly heading: string;
  readonly entries: ReadonlyArray<CardEntry>;
};

export type MarkCard = {
  readonly title: string;
  readonly lines: ReadonlyArray<string>;
  readonly lists?: ReadonlyArray<CardList>;
};

/**
 * How long a mark lasted. A mark always has some length, so one that rounds
 * to no minutes lasted less than one.
 */
const lengthText = (minutes: number): string =>
  minutes === 0 ? 'under 1 min' : minutesText(minutes);

const span = (start: string, end: string): string =>
  `${clockRange(start, end)} · ${lengthText(minutesBetween(start, end))}`;

/** Seconds as "40 s" under a minute and as whole minutes from there. */
const secondsText = (seconds: number): string =>
  seconds < secondsPerMinute
    ? `${seconds} s`
    : minutesText(Math.round(seconds / secondsPerMinute));

const entryOf = (item: InFront): CardEntry => {
  const time = secondsText(item.seconds);
  switch (item.kind) {
    case 'window':
      return item.app === undefined || item.title === undefined
        ? { name: item.app ?? item.title ?? '', time }
        : { name: item.app, detail: item.title, time };
    case 'thread':
      return { name: 'T3 Code', detail: item.name ?? 'thread not known', time };
    case 'unrecorded':
      return { name: 'No window recorded', time };
    default:
      return { name: `${item.count} more`, time };
  }
};

/** Whole minutes from start to end, cut down like a stretch's screen time. */
const wholeMinutesBetween = (start: string, end: string): number =>
  Math.floor((Date.parse(end) - Date.parse(start)) / millisecondsPerMinute);

type PullRequest = {
  readonly repository: string;
  readonly number?: number;
  readonly title: string;
};

const pullRequestName = ({ repository, number }: PullRequest): string =>
  number === undefined ? repository : `${repository} #${number}`;

const pullRequestText = (pr: PullRequest): string =>
  `${pullRequestName(pr)}: ${pr.title}`;

/** A row's label as its card names it, with the row's note where it has one. */
const rowName = (row: TimelineRow): string =>
  row.note === undefined ? row.label : `${row.label} · ${row.note}`;

/** The area of a task, which its row gives its marks. */
const rowAreaLines = (row: TimelineRow): ReadonlyArray<string> =>
  row.area === undefined ? [] : [`Area: ${row.area}`];

/** A row that holds agents' work, such as a task's or a thread's. */
const holdsAgentWork = (row: TimelineRow): boolean =>
  row.marks.some((mark) => mark.kind === 'run' || mark.kind === 'prompt');

/**
 * The area of the user's time on a task: its row's, or, in a timeline that
 * names its areas, none, which its bar's outline shows too.
 */
const taskAreaLines = (
  row: TimelineRow,
  areas: ReadonlyArray<string> | undefined,
): ReadonlyArray<string> =>
  row.area === undefined && areas !== undefined
    ? ['No area']
    : rowAreaLines(row);

/**
 * The area of the user's time in a row: a task's, or, in an area's last row,
 * the area's time that went to none of the day's tasks.
 */
const ownTimeAreaLines = (
  row: TimelineRow,
  areas: ReadonlyArray<string> | undefined,
): ReadonlyArray<string> =>
  row.rest === true && row.area !== undefined
    ? [`In ${row.area}, outside the day's tasks`]
    : taskAreaLines(row, areas);

const withoutBreak = `without a break of ${switchGraceMinutes} min or more`;

const focusLine = (
  focus: ScreenFocus,
  stretch: { readonly start: string; readonly end: string },
): string => {
  switch (focus.status) {
    case 'counted': {
      const whole =
        Date.parse(focus.start) <= Date.parse(stretch.start) &&
        Date.parse(focus.end) >= Date.parse(stretch.end);
      const at = `${minutesText(focus.minutes)} at the computer ${withoutBreak}`;
      return whole
        ? `Focus: ${at}`
        : `Focus from ${clockRange(focus.start, focus.end)}: ${at}`;
    }
    case 'short':
      return `Not focus: ${minutesText(focus.minutes)} at the computer ${withoutBreak}, and focus needs ${minutesText(focus.needs)}`;
    case 'noArea':
      return 'Not focus: time in no area never counts';
    default:
      return focus.within === undefined
        ? 'Not counted as focus'
        : `Not focus: its start counted toward focus in ${focus.within}`;
  }
};

const namesLine = (
  label: string,
  names: ReadonlyArray<string> | undefined,
  more = 0,
): ReadonlyArray<string> =>
  names === undefined || names.length === 0
    ? []
    : [`${label}: ${names.join(', ')}${more === 0 ? '' : ` and ${more} more`}`];

/**
 * What a stretch of screen time or a focus block was in, or nothing for one
 * in no area, in a timeline whose `areas` are given.
 */
const areaName = (
  mark: { readonly area?: string },
  row: TimelineRow,
  areas: ReadonlyArray<string> | undefined,
): string | undefined =>
  mark.area ?? row.area ?? (areas === undefined ? row.label : undefined);

/**
 * What was in front in a stretch, and, in a row of more than one stretch,
 * over the whole day in the row.
 */
const inFrontLists = (
  mark: Extract<TimelineMark, { kind: 'screen' }>,
  row: TimelineRow,
): ReadonlyArray<CardList> => {
  const stretches = row.marks.filter((other) => other.kind === 'screen');
  const day = stretches.length > 1 ? row.inFront : undefined;
  const dayMinutes =
    row.total?.minutes ??
    Math.round(
      (day ?? []).reduce((sum, item) => sum + item.seconds, 0) /
        secondsPerMinute,
    );
  return [
    ...(mark.inFront === undefined
      ? []
      : [{ heading: 'On screen', entries: mark.inFront.map(entryOf) }]),
    ...(day === undefined
      ? []
      : [
          {
            heading: `Over the whole day · ${minutesText(dayMinutes)}`,
            entries: day.map(entryOf),
          },
        ]),
  ];
};

const screenCard = (
  mark: Extract<TimelineMark, { kind: 'screen' }>,
  row: TimelineRow,
  areas: ReadonlyArray<string> | undefined,
): MarkCard => {
  const within = wholeMinutesBetween(mark.start, mark.end);
  const onScreen =
    within > mark.minutes
      ? `${minutesText(mark.minutes)} of ${minutesText(within)} on screen`
      : `${minutesText(mark.minutes)} on screen`;
  const projects = mark.projects ?? [];
  const task =
    mark.area === undefined && (row.area !== undefined || holdsAgentWork(row));
  const lists = inFrontLists(mark, row);
  return {
    title: task
      ? `Your screen time · ${rowName(row)}`
      : `Screen time · ${areaName(mark, row, areas) ?? 'No area'}`,
    lines: [
      `${clockRange(mark.start, mark.end)} · ${onScreen}`,
      ...(task ? ownTimeAreaLines(row, areas) : []),
      ...(mark.focus === undefined ? [] : [focusLine(mark.focus, mark)]),
      ...namesLine(projects.length > 1 ? 'Projects' : 'Project', projects),
      ...namesLine('Prompted in', mark.threads, mark.moreThreads),
      ...namesLine(
        'Apps',
        mark.apps?.map((app) => `${app.name} ${minutesText(app.minutes)}`),
      ),
      ...(mark.windows === undefined || mark.windows.length === 0
        ? []
        : [`Windows: ${mark.windows.join('; ')}`]),
    ],
    ...(lists.length === 0 ? {} : { lists }),
  };
};

const focusCard = (
  mark: Extract<TimelineMark, { kind: 'focus' }>,
  row: TimelineRow,
  areas: ReadonlyArray<string> | undefined,
): MarkCard => {
  const area = areaName(mark, row, areas);
  return {
    title: area === undefined ? 'Focus' : `Focus · ${area}`,
    lines: [
      mark.minutes === undefined
        ? span(mark.start, mark.end)
        : `${clockRange(mark.start, mark.end)} · ${minutesText(mark.minutes)} at the computer`,
    ],
  };
};

/** A mark's card, in a row of a timeline that names its `areas` or doesn't. */
export const cardOf = (
  mark: TimelineMark,
  row: TimelineRow,
  areas: ReadonlyArray<string> | undefined,
): MarkCard => {
  switch (mark.kind) {
    case 'part':
      return {
        title:
          mark.title === undefined
            ? `Part ${mark.number}`
            : `Part ${mark.number} · ${mark.title}`,
        lines: [span(mark.start, mark.end)],
      };
    case 'screen':
      return screenCard(mark, row, areas);
    case 'focus':
      return focusCard(mark, row, areas);
    case 'run':
      return {
        title: `Agent running · ${rowName(row)}`,
        lines: [
          span(mark.start, mark.end),
          ...rowAreaLines(row),
          ...(mark.pullRequests ?? []).map(
            (pr) => `Landed ${pullRequestText(pr)}`,
          ),
        ],
      };
    case 'prompt':
      return {
        title: mark.fromPhone === true ? 'Prompt from the phone' : 'Prompt',
        lines: [`${clockOf(mark.at)} · ${rowName(row)}`, ...rowAreaLines(row)],
      };
    case 'appointment':
      return { title: mark.title, lines: [span(mark.start, mark.end)] };
    case 'pullRequest':
      return {
        title: pullRequestName(mark),
        lines: [
          mark.title,
          ...(mark.summary === undefined ? [] : [mark.summary]),
          `Landed at ${clockOf(mark.at)}`,
        ],
      };
    case 'moment':
      return { title: mark.label, lines: [clockOf(mark.at)] };
    default:
      return {
        title: 'Mail sent',
        lines: [
          mark.mailbox === undefined
            ? clockOf(mark.at)
            : `${clockOf(mark.at)} · ${mark.mailbox}`,
          ...(mark.subject === undefined ? [] : [mark.subject]),
        ],
      };
  }
};

const entryText = ({ name, detail, time }: CardEntry): string =>
  detail === undefined ? `${name}, ${time}` : `${name}, ${detail}, ${time}`;

/** A card as one sentence, for the live region that reads it out. */
export const cardText = (card: MarkCard): string =>
  [
    card.title,
    ...card.lines,
    ...(card.lists ?? []).map(
      (list) => `${list.heading}: ${list.entries.map(entryText).join('; ')}`,
    ),
  ].join('. ');
