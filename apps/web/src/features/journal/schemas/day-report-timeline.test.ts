import { describe, expect, it } from 'bun:test';
import { Exit, Schema } from 'effect';

import {
  type TimelineBlock,
  TimelineBlockSchema,
} from './day-report-timeline.ts';

const at = (clock: string) => `2026-10-29T${clock}:00+01:00`;

const decode = (value: unknown) =>
  Schema.decodeUnknownExit(TimelineBlockSchema)(value, {
    onExcessProperty: 'error',
  });

const decodes = (value: unknown) => Exit.isSuccess(decode(value));

/** Why a block was refused, as `agent-area check` would say it. */
const refusal = (value: unknown): string => {
  const exit = decode(value);
  return Exit.isFailure(exit) ? String(exit.cause) : '';
};

/** A timeline as /wrap drew one before areas had colors: a row for each area and each thread. */
const before: TimelineBlock = {
  kind: 'timeline',
  heading: 'Timeline',
  groups: [
    {
      title: 'Your screen time by area',
      rows: [
        {
          label: 'Work',
          total: { minutes: 60 },
          marks: [
            {
              kind: 'screen',
              start: at('09:00'),
              end: at('10:00'),
              minutes: 60,
              focus: {
                status: 'counted',
                start: at('09:00'),
                end: at('10:00'),
                minutes: 60,
              },
            },
            {
              kind: 'focus',
              start: at('09:00'),
              end: at('10:00'),
              minutes: 60,
            },
          ],
        },
      ],
    },
    {
      title: 'Threads · Postlude',
      rows: [
        {
          label: 'Parser refactor',
          note: 'demo',
          marks: [
            { kind: 'run', start: at('10:00'), end: at('10:40') },
            { kind: 'prompt', at: at('10:00'), fromPhone: true },
          ],
        },
      ],
    },
  ],
};

/** A timeline as /wrap draws one now: one row of screen time colored by area, lines of work, and moments. */
const now: TimelineBlock = {
  kind: 'timeline',
  heading: 'Timeline',
  areas: ['Learning', 'Work', 'Leisure'],
  groups: [
    {
      title: 'Day',
      rows: [
        {
          label: 'Moments',
          marks: [
            { kind: 'moment', at: at('10:41'), label: 'PR #221 landed' },
            { kind: 'moment', at: at('09:15'), label: 'Decided on Opus' },
          ],
        },
        {
          label: 'Screen',
          marks: [
            {
              kind: 'screen',
              area: 'Work',
              start: at('09:00'),
              end: at('10:00'),
              minutes: 60,
            },
            {
              kind: 'screen',
              start: at('10:00'),
              end: at('10:10'),
              minutes: 10,
            },
          ],
        },
        {
          label: 'Focus',
          marks: [
            {
              kind: 'focus',
              area: 'Work',
              start: at('09:00'),
              end: at('10:00'),
            },
          ],
        },
      ],
    },
    {
      title: 'Work',
      rows: [
        {
          label: 'Day report timeline',
          note: '2 threads',
          area: 'Work',
          marks: [
            { kind: 'run', start: at('10:00'), end: at('10:40') },
            { kind: 'prompt', at: at('10:00') },
          ],
        },
      ],
    },
  ],
};

/** The new style with one change made to its first screen mark. */
const withScreen = (change: Record<string, unknown>) => ({
  ...now,
  groups: now.groups.map((group, groupIndex) =>
    groupIndex === 0
      ? {
          ...group,
          rows: group.rows.map((row) =>
            row.label === 'Screen'
              ? {
                  ...row,
                  marks: row.marks.map((mark, index) =>
                    index === 0 ? { ...mark, ...change } : mark,
                  ),
                }
              : row,
          ),
        }
      : group,
  ),
});

describe('the timeline schema', () => {
  it('reads a timeline drawn before areas had colors as it was', () => {
    const exit = decode(before);
    expect(Exit.isSuccess(exit) ? exit.value : undefined).toEqual(before);
  });

  it('reads areas, the area of a row and of a mark, and moments', () => {
    const exit = decode(now);
    expect(Exit.isSuccess(exit) ? exit.value : undefined).toEqual(now);
  });

  it('refuses an area that the block does not list, and says where it is', () => {
    expect(refusal(withScreen({ area: 'Faith' }))).toContain(
      `"Faith" is not one of the block's areas`,
    );
    expect(refusal(withScreen({ area: 'Faith' }))).toContain(
      '["groups"][0]["rows"][1]["marks"][0]["area"]',
    );
    const { areas: _, ...unlisted } = now;
    expect(refusal(unlisted)).toContain(
      `"Work" is not one of the block's areas`,
    );
    expect(refusal(unlisted)).toContain('["groups"][1]["rows"][0]["area"]');
  });

  it('holds the areas to nine that differ', () => {
    expect(decodes({ ...now, areas: ['Work', 'Work'] })).toBe(false);
    expect(
      decodes({
        ...now,
        areas: [...(now.areas ?? []), 'A', 'B', 'C', 'D', 'E', 'F'],
      }),
    ).toBe(true);
    expect(
      decodes({
        ...now,
        areas: [...(now.areas ?? []), 'A', 'B', 'C', 'D', 'E', 'F', 'G'],
      }),
    ).toBe(false);
  });

  it('gives an area only to screen time and focus among the marks', () => {
    const run = {
      ...now,
      groups: [
        {
          title: 'Work',
          rows: [
            {
              label: 'Line',
              marks: [
                {
                  kind: 'run',
                  area: 'Work',
                  start: at('10:00'),
                  end: at('10:40'),
                },
              ],
            },
          ],
        },
      ],
    };
    expect(decodes(run)).toBe(false);
  });

  it('keeps a moment to its time and a label of plain text', () => {
    const moment = (mark: unknown) => ({
      ...now,
      groups: [{ title: 'Day', rows: [{ label: 'Moments', marks: [mark] }] }],
    });
    const landed = { kind: 'moment', at: at('10:41'), label: 'PR #221 landed' };
    expect(decodes(moment(landed))).toBe(true);
    expect(decodes(moment({ ...landed, label: ' ' }))).toBe(false);
    expect(
      decodes(moment({ ...landed, label: [{ emphasis: 'Landed' }] })),
    ).toBe(false);
    expect(decodes(moment({ ...landed, note: 'More words' }))).toBe(false);
    expect(decodes(moment({ ...landed, at: '10:41' }))).toBe(false);
  });
});

describe('what was in front, in the timeline schema', () => {
  it('lists what was in front, by window, thread or neither, with seconds, in five entries and the rest', () => {
    const inFront = (entries: unknown) => withScreen({ inFront: entries });
    const window = { kind: 'window', app: 'Mail', title: 'Inbox', seconds: 90 };
    expect(
      decodes(
        inFront([
          window,
          { kind: 'window', app: 'Winword', seconds: 30 },
          { kind: 'window', title: 'Seed list', seconds: 30 },
          { kind: 'thread', name: 'Parser refactor', seconds: 60 },
          { kind: 'thread', seconds: 20 },
          { kind: 'more', count: 2, seconds: 15 },
        ]),
      ),
    ).toBe(true);
    expect(decodes(inFront([{ kind: 'unrecorded', seconds: 5 }]))).toBe(true);
    expect(decodes(inFront([{ kind: 'window', seconds: 30 }]))).toBe(false);
    expect(decodes(inFront([{ ...window, seconds: 0 }]))).toBe(false);
    expect(decodes(inFront([{ ...window, seconds: 1.5 }]))).toBe(false);
    expect(decodes(inFront([]))).toBe(false);
    expect(decodes(inFront(Array.from({ length: 7 }, () => window)))).toBe(
      false,
    );
  });

  it("marks an area's last row and lists what was in front over its day", () => {
    const [, work] = now.groups;
    const other: TimelineBlock = {
      ...now,
      groups: [
        {
          title: 'Work',
          rows: [
            ...(work?.rows ?? []),
            {
              label: 'Other',
              area: 'Work',
              rest: true,
              inFront: [{ kind: 'thread', seconds: 600 }],
              marks: [],
            },
          ],
        },
      ],
    };
    const exit = decode(other);
    expect(Exit.isSuccess(exit) ? exit.value : undefined).toEqual(other);
    expect(
      decodes({
        ...other,
        groups: [
          { title: 'Work', rows: [{ label: 'Other', rest: false, marks: [] }] },
        ],
      }),
    ).toBe(false);
  });
});
