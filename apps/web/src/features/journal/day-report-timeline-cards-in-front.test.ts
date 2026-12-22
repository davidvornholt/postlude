import { describe, expect, it } from 'bun:test';

import { cardOf, cardText } from './day-report-timeline-cards.ts';
import type {
  InFront,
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
  it('lists what was in front in a stretch, with how long each was, and leaves out time no window was recorded for', () => {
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
    expect(cardFor(screen, 0, ['Work']).list).toEqual({
      entries: [
        { name: 'Inbox', detail: 'Mail', time: '15 min' },
        { name: 'Parser refactor', detail: 'T3 Code', time: '8 min' },
        { name: 'T3 Code', detail: 'thread not known', time: '4 min' },
        { name: 'Winword', time: '1 min' },
        { name: '3 more', time: '2 min' },
      ],
    });
  });

  it('gives one thing its time where no window was recorded for the rest, and no list where nothing has a name', () => {
    const listOf = (inFront: ReadonlyArray<InFront>) =>
      cardFor(
        rowOf('Screen', [
          {
            kind: 'screen',
            start: at('09:00'),
            end: at('09:10'),
            minutes: 10,
            inFront,
          },
        ]),
        0,
        ['Work'],
      ).list;
    const unrecorded = { kind: 'unrecorded', seconds: 420 } as const;
    expect(
      listOf([unrecorded, { kind: 'window', app: 'Scanner', seconds: 180 }]),
    ).toEqual({ entries: [{ name: 'Scanner', time: '3 min' }] });
    expect(listOf([unrecorded])).toBeUndefined();
  });

  it('gives one thing in front without its time, and says of which area an Other row is', () => {
    const other: TimelineRow = {
      label: 'Other',
      area: 'Work',
      rest: true,
      total: { minutes: 40 },
      inFront: [{ kind: 'window', title: 'Drafts - Mail', seconds: 900 }],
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
      'Other in Work. You · 12:35–12:50 · 10 min of 15 min on screen. T3 Code, thread not known',
    );
    // What was in front over the whole day is on the card of the row's name.
    expect(cardFor(other, 1, ['Work']).list).toBeUndefined();
  });
});
