/**
 * What a timeline mark's card says: what the mark is part of, who it shows,
 * when, and what it holds. It says only what the mark holds, which by the
 * schema is never a word of a prompt or a conversation.
 *
 * A card is about its mark alone. What a task's row or an area adds up to over
 * the day is on the card of its name (`day-report-timeline-totals.ts`), so
 * nothing is said twice. A stretch of the user's time and an agent's run in a
 * task's row are both titled by the task and tell apart by who they show, "You"
 * or "Agents". The area is said aloud only, since the group's heading, which
 * assistive technology doesn't read, and the color show it.
 *
 * A stretch's card gives the minutes on screen within the stretch when they
 * are fewer than the stretch is long, because its bar joins short switches
 * away. It lists what was in front, each with its time, or without where one
 * thing was in front throughout. Time no window was recorded for isn't in
 * the list.
 *
 * Screen time and focus are named by their area: the mark's own or its row's,
 * and in a timeline that doesn't name areas, the row's label, since each of
 * its areas had a row of its own. A report /wrap wrote while it measured focus
 * also says why a stretch counted as focus or didn't: a focus block lasts
 * while every switch away from its area is shorter than two minutes, and needs
 * 25 minutes at the computer.
 */

import {
  clockOf,
  clockRange,
  minutesBetween,
  minutesText,
} from './day-report-format.ts';
import { isTaskRow } from './day-report-timeline-rows.ts';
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

/** An entry of a card's list: what it names, such as a window's title, a detail, such as its app, and how long. */
export type CardEntry = {
  readonly name: string;
  readonly detail?: string;
  /** Missing on an entry that takes all of its card's time. */
  readonly time?: string;
};

export type CardList = {
  readonly heading?: string;
  readonly entries: ReadonlyArray<CardEntry>;
};

export type TimelineCard = {
  readonly title: string;
  readonly lines: ReadonlyArray<string>;
  readonly list?: CardList;
  /** What only the live region says, because the drawing shows it. */
  readonly spoken?: ReadonlyArray<string>;
};

/**
 * How long a mark lasted. A mark always has some length, so one that rounds
 * to no minutes lasted less than one.
 */
export const lengthText = (minutes: number): string =>
  minutes === 0 ? 'under 1 min' : minutesText(minutes);

const span = (start: string, end: string): string =>
  `${clockRange(start, end)} · ${lengthText(minutesBetween(start, end))}`;

/** Seconds as "40 s" under a minute and as whole minutes from there. */
const secondsText = (seconds: number): string =>
  seconds < secondsPerMinute
    ? `${seconds} s`
    : minutesText(Math.round(seconds / secondsPerMinute));

const entryOf = (
  item: Exclude<InFront, { kind: 'unrecorded' }>,
): CardEntry & { readonly time: string } => {
  const time = secondsText(item.seconds);
  switch (item.kind) {
    case 'window':
      return item.app === undefined || item.title === undefined
        ? { name: item.title ?? item.app ?? '', time }
        : { name: item.title, detail: item.app, time };
    case 'thread':
      return item.name === undefined
        ? { name: 'T3 Code', detail: 'thread not known', time }
        : { name: item.name, detail: 'T3 Code', time };
    default:
      return { name: `${item.count} more`, time };
  }
};

/**
 * What was in front, each with its time, or a single thing without, since it
 * takes all the time the card or the row gives already. Time no window was
 * recorded for is left out, because it names nothing.
 */
export const entriesOf = (
  inFront: ReadonlyArray<InFront>,
): ReadonlyArray<CardEntry> =>
  inFront.flatMap((item) => {
    if (item.kind === 'unrecorded') {
      return [];
    }
    const { time, ...entry } = entryOf(item);
    return [inFront.length === 1 ? entry : { ...entry, time }];
  });

/** The list of what was in front, or none where nothing has a name. */
export const inFrontListOf = (
  inFront: ReadonlyArray<InFront> | undefined,
  heading?: string,
): Pick<TimelineCard, 'list'> => {
  const entries = entriesOf(inFront ?? []);
  return entries.length === 0
    ? {}
    : { list: { ...(heading === undefined ? {} : { heading }), entries } };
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

/** A row as its cards name it. A group's last row, Other, says of which area. */
export const rowName = (row: TimelineRow): string =>
  row.rest === true ? `${row.label} in ${row.area ?? 'no area'}` : row.label;

/**
 * The area of a task, for the live region: its row's, or, in a timeline that
 * names its areas, none. The name of a group's last row says it already, and
 * so does that of a group drawn as one row.
 */
export const spokenAreaOf = (
  row: TimelineRow,
  areas: ReadonlyArray<string> | undefined,
): ReadonlyArray<string> => {
  if (row.rest === true || row.label === (row.area ?? 'No area')) {
    return [];
  }
  if (row.area === undefined) {
    return areas === undefined ? [] : ['No area'];
  }
  return [`Area: ${row.area}`];
};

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

const screenCard = (
  mark: Extract<TimelineMark, { kind: 'screen' }>,
  row: TimelineRow,
  areas: ReadonlyArray<string> | undefined,
): TimelineCard => {
  const within = wholeMinutesBetween(mark.start, mark.end);
  const onScreen =
    within > mark.minutes
      ? `${minutesText(mark.minutes)} of ${minutesText(within)} on screen`
      : lengthText(mark.minutes);
  const projects = mark.projects ?? [];
  const task = mark.area === undefined && isTaskRow(row);
  return {
    title: task ? rowName(row) : (areaName(mark, row, areas) ?? 'No area'),
    lines: [
      `You · ${clockRange(mark.start, mark.end)} · ${onScreen}`,
      ...(mark.focus === undefined ? [] : [focusLine(mark.focus, mark)]),
      ...namesLine(projects.length > 1 ? 'Projects' : 'Project', projects),
      // What was in front names the threads already.
      ...(mark.inFront === undefined
        ? namesLine('Prompted in', mark.threads, mark.moreThreads)
        : []),
      ...namesLine(
        'Apps',
        mark.apps?.map((app) => `${app.name} ${minutesText(app.minutes)}`),
      ),
      ...(mark.windows === undefined || mark.windows.length === 0
        ? []
        : [`Windows: ${mark.windows.join('; ')}`]),
    ],
    ...inFrontListOf(mark.inFront),
    ...(task ? { spoken: spokenAreaOf(row, areas) } : {}),
  };
};

const runCard = (
  mark: Extract<TimelineMark, { kind: 'run' }>,
  row: TimelineRow,
  areas: ReadonlyArray<string> | undefined,
): TimelineCard => {
  const more = mark.moreThreads ?? 0;
  const threads = [
    ...(mark.threads ?? []),
    ...(more === 0 ? [] : [`${more} more`]),
  ];
  return {
    title: rowName(row),
    lines: [
      `Agents · ${span(mark.start, mark.end)}`,
      ...(mark.pullRequests ?? []).map((pr) => `Landed ${pullRequestText(pr)}`),
    ],
    ...(threads.length === 0
      ? {}
      : { list: { entries: threads.map((name) => ({ name })) } }),
    spoken: spokenAreaOf(row, areas),
  };
};

const focusCard = (
  mark: Extract<TimelineMark, { kind: 'focus' }>,
  row: TimelineRow,
  areas: ReadonlyArray<string> | undefined,
): TimelineCard => {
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
): TimelineCard => {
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
      return runCard(mark, row, areas);
    case 'prompt':
      return {
        title: rowName(row),
        lines: [
          `${mark.fromPhone === true ? 'Prompt from the phone' : 'Prompt'} · ${clockOf(mark.at)}`,
        ],
        ...(mark.thread === undefined
          ? {}
          : { list: { entries: [{ name: mark.thread }] } }),
        spoken: spokenAreaOf(row, areas),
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
  [name, detail, time].filter((part) => part !== undefined).join(', ');

const listText = ({ heading, entries }: CardList): string => {
  const text = entries.map(entryText).join('; ');
  return heading === undefined ? text : `${heading}: ${text}`;
};

/** A card as one sentence, for the live region that reads it out. */
export const cardText = (card: TimelineCard): string =>
  [
    card.title,
    ...card.lines,
    ...(card.list === undefined ? [] : [listText(card.list)]),
    ...(card.spoken ?? []),
  ].join('. ');
