import { describe, expect, it } from 'bun:test';

import { cardOf, cardText } from './day-report-timeline-cards.ts';
import type {
  TimelineMark,
  TimelineRow,
} from './schemas/day-report-timeline.ts';

const at = (clock: string) => `2026-10-29T${clock}:00+01:00`;

const cardFor = (row: TimelineRow, index = 0, areas?: ReadonlyArray<string>) =>
  cardOf(row.marks[index] as TimelineMark, row, areas);

const rowOf = (label: string, marks: TimelineRow['marks']): TimelineRow => ({
  label,
  marks,
});

describe('what was in front', () => {
  it('lists what was in front in a stretch, with how long each was', () => {
    const screen = rowOf('Screen', [
      {
        kind: 'screen',
        area: 'Work',
        start: at('09:00'),
        end: at('09:30'),
        minutes: 30,
        inFront: [
          {
            kind: 'window',
            app: 'Mail',
            title: 'Inbox',
            seconds: 900,
          },
          { kind: 'thread', name: 'Parser refactor', seconds: 450 },
          { kind: 'thread', seconds: 210 },
          { kind: 'window', app: 'Winword', seconds: 89 },
          { kind: 'unrecorded', seconds: 40 },
          { kind: 'more', count: 3, seconds: 111 },
        ],
      },
    ]);
    expect(cardFor(screen, 0, ['Work']).lists).toEqual([
      {
        heading: 'On screen',
        entries: [
          { name: 'Mail', detail: 'Inbox', time: '15 min' },
          { name: 'T3 Code', detail: 'Parser refactor', time: '8 min' },
          { name: 'T3 Code', detail: 'thread not known', time: '4 min' },
          { name: 'Winword', time: '1 min' },
          { name: 'No window recorded', time: '40 s' },
          { name: '3 more', time: '2 min' },
        ],
      },
    ]);
  });

  it("says that an area's last row is its time outside the day's tasks, and lists the row's whole day under its stretch", () => {
    const other: TimelineRow = {
      label: 'Other',
      area: 'Work',
      rest: true,
      total: { minutes: 40 },
      inFront: [
        { kind: 'thread', seconds: 1500 },
        { kind: 'window', title: 'Drafts - Mail', seconds: 900 },
      ],
      marks: [
        {
          kind: 'screen',
          start: at('12:35'),
          end: at('12:50'),
          minutes: 10,
          inFront: [{ kind: 'thread', seconds: 600 }],
        },
        { kind: 'screen', start: at('16:21'), end: at('16:51'), minutes: 30 },
      ],
    };
    expect(cardText(cardFor(other, 0, ['Work']))).toBe(
      "Your screen time · Other. 12:35–12:50 · 10 min of 15 min on screen. In Work, outside the day's tasks. On screen: T3 Code, thread not known, 10 min. Over the whole day · 40 min: T3 Code, thread not known, 25 min; Drafts - Mail, 15 min",
    );
    expect(cardFor(other, 1, ['Work']).lists).toEqual([
      {
        heading: 'Over the whole day · 40 min',
        entries: [
          { name: 'T3 Code', detail: 'thread not known', time: '25 min' },
          { name: 'Drafts - Mail', time: '15 min' },
        ],
      },
    ]);
  });

  it("gives no minutes over the whole day on an area's only row, whose group heading gives them", () => {
    const only: TimelineRow = {
      label: 'Other',
      area: 'Work',
      rest: true,
      inFront: [{ kind: 'window', app: 'Mail', title: 'Inbox', seconds: 204 }],
      marks: [
        {
          kind: 'screen',
          start: at('09:00'),
          end: at('09:02'),
          minutes: 2,
          inFront: [
            { kind: 'window', app: 'Mail', title: 'Inbox', seconds: 102 },
          ],
        },
        {
          kind: 'screen',
          start: at('11:00'),
          end: at('11:02'),
          minutes: 2,
          inFront: [
            { kind: 'window', app: 'Mail', title: 'Inbox', seconds: 102 },
          ],
        },
      ],
    };
    expect(cardFor(only, 0, ['Work']).lists?.at(-1)?.heading).toBe(
      'Over the whole day',
    );
  });

  it("leaves out the row's whole day where its one stretch already says it", () => {
    const task: TimelineRow = {
      label: 'Garden plan',
      area: 'Work',
      inFront: [{ kind: 'unrecorded', seconds: 120 }],
      marks: [
        {
          kind: 'screen',
          start: at('10:00'),
          end: at('10:02'),
          minutes: 2,
          inFront: [{ kind: 'unrecorded', seconds: 120 }],
        },
      ],
    };
    expect(cardFor(task, 0, ['Work']).lists).toEqual([
      {
        heading: 'On screen',
        entries: [{ name: 'No window recorded', time: '2 min' }],
      },
    ]);
  });
});
