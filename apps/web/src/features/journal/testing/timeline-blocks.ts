/**
 * Timeline blocks for the tests of its layout: one drawn in the colors of its
 * kinds of mark, and one that names its areas, with moments.
 */

import type {
  TimelineBlock,
  TimelineRow,
} from '../schemas/day-report-timeline.ts';

export const at = (clock: string) => `2026-10-29T${clock}:00+01:00`;

export const parts: TimelineRow = {
  label: 'Parts',
  marks: [
    { kind: 'part', number: 1, start: at('08:10'), end: at('11:00') },
    {
      kind: 'part',
      number: 2,
      title: 'Parser',
      start: at('11:00'),
      end: at('16:40'),
    },
  ],
};

export const code: TimelineRow = {
  label: 'Code',
  total: { minutes: 150 },
  marks: [
    {
      kind: 'screen',
      start: at('09:00'),
      end: at('11:30'),
      minutes: 150,
      apps: [
        { name: 'Editor', minutes: 120 },
        { name: 'Terminal', minutes: 30 },
      ],
    },
  ],
};

export const thread: TimelineRow = {
  label: 'Parser refactor',
  note: 'demo',
  marks: [
    {
      kind: 'run',
      start: at('11:00'),
      end: at('12:30'),
      pullRequests: [{ repository: 'demo', number: 7, title: 'Parser' }],
    },
    { kind: 'prompt', at: at('10:58'), fromPhone: true },
  ],
};

export const events: TimelineRow = {
  label: 'Landed and sent',
  marks: [
    {
      kind: 'pullRequest',
      at: at('12:31'),
      repository: 'demo',
      number: 7,
      title: 'Parser',
    },
    { kind: 'mail', at: at('13:15'), mailbox: 'Work' },
  ],
};

export const block: TimelineBlock = {
  kind: 'timeline',
  heading: 'Timeline',
  groups: [
    { title: 'The day', rows: [parts] },
    { title: 'Screen', rows: [code] },
    { title: 'Agents', rows: [thread, events] },
  ],
};

/** A day as /wrap draws it with areas: one row of screen time, tasks, and moments. */
export const areas = ['Learning', 'Work', 'Side projects', 'Leisure'];
export const screen: TimelineRow = {
  label: 'Screen',
  marks: [
    {
      kind: 'screen',
      area: 'Work',
      start: at('09:00'),
      end: at('10:00'),
      minutes: 60,
    },
    { kind: 'screen', start: at('10:00'), end: at('10:15'), minutes: 15 },
    {
      kind: 'screen',
      area: 'Leisure',
      start: at('10:15'),
      end: at('11:00'),
      minutes: 45,
    },
  ],
};
/** A task, with the user's own time on it and an agent's work. */
export const task: TimelineRow = {
  label: 'Day report timeline',
  note: '2 threads',
  area: 'Work',
  total: { minutes: 45 },
  marks: [
    { kind: 'screen', start: at('09:15'), end: at('10:00'), minutes: 45 },
    { kind: 'run', start: at('10:00'), end: at('10:40') },
    { kind: 'prompt', at: at('10:00') },
  ],
};
export const moments: TimelineRow = {
  label: 'Moments',
  marks: [
    { kind: 'moment', at: at('07:50'), label: 'Up early' },
    { kind: 'moment', at: at('18:05'), label: 'PR #221 landed' },
  ],
};
export const withAreas: TimelineBlock = {
  kind: 'timeline',
  heading: 'Timeline',
  areas,
  groups: [
    { title: 'Day', rows: [moments, screen] },
    { title: 'Work', rows: [task] },
    { title: 'Events', rows: [events] },
  ],
};
