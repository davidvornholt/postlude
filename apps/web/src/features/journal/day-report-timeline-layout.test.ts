import { describe, expect, it } from 'bun:test';

import {
  axisClockOf,
  axisLabelsOf,
  axisOf,
  daySpanText,
  dividersOf,
  instantAtShare,
  labelSpacingPx,
  labelStepOf,
  legendOf,
  nearestMarkOf,
  placeOf,
  walkOrderOf,
} from './day-report-timeline-layout.ts';
import type { TimelineRow } from './schemas/day-report-timeline.ts';
import { at, block, code, thread } from './testing/timeline-blocks.ts';

const axis = axisOf(block);
if (axis === undefined) {
  throw new Error('The timeline has marks, so it has an axis.');
}

describe('the timeline axis', () => {
  it('runs in whole hours of the day’s clock around every mark', () => {
    expect(axis).toEqual({
      start: Date.parse(at('08:00')),
      end: Date.parse(at('17:00')),
      scale: { gaps: [], duration: 9 * 3_600_000 },
      offsetMinutes: 60,
      timeZone: undefined,
      day: { from: Date.parse(at('08:10')), until: Date.parse(at('16:40')) },
    });
  });

  it('gives the day as recorded, until the report was written when that was on the day', () => {
    expect(daySpanText(axis)).toBe('08:10–16:40');
    const wrapped = axisOf(block, Date.parse(at('18:20')));
    expect(wrapped && daySpanText(wrapped)).toBe('08:10–18:20');
  });

  it('ends when the report was written, where the record stops, and labels every hour before it', () => {
    const wrapped = axisOf(block, Date.parse(at('18:20')));
    expect(wrapped).toMatchObject({
      start: Date.parse(at('08:00')),
      end: Date.parse(at('18:20')),
    });
    expect(wrapped?.scale.duration).toBe(620 * 60_000);
    expect(
      wrapped &&
        axisLabelsOf(wrapped, 1)
          .map(({ text }) => text)
          .at(-1),
    ).toBe('18:00');
  });

  it('ends at the last mark should one run on past the time the report was written', () => {
    const last = Math.max(
      ...block.groups.flatMap((group) =>
        group.rows.flatMap((row) =>
          row.marks.map((mark) =>
            Date.parse('at' in mark ? mark.at : mark.end),
          ),
        ),
      ),
    );
    expect(axisOf(block, Date.parse(at('12:00')))?.end).toBe(last);
  });

  it('is an hour long for a single moment, and missing without marks', () => {
    expect(
      axisOf({
        ...block,
        groups: [
          {
            title: 'Mail',
            rows: [
              {
                label: 'Work',
                marks: [{ kind: 'mail', at: at('13:00'), mailbox: 'Work' }],
              },
            ],
          },
        ],
      })?.scale.duration,
    ).toBe(3_600_000);
    expect(
      axisOf({
        ...block,
        groups: [{ title: 'Empty', rows: [{ label: 'None', marks: [] }] }],
      }),
    ).toBeUndefined();
  });

  it('places marks in percent of the axis, and moments without a width', () => {
    const [screen] = code.marks;
    const [, prompt] = thread.marks;
    const place = screen === undefined ? undefined : placeOf(screen, axis);
    expect(place?.left).toBeCloseTo((1 / 9) * 100);
    expect(place?.width).toBeCloseTo((2.5 / 9) * 100);
    expect(prompt && placeOf(prompt, axis).width).toBeUndefined();
  });

  it('draws a divider where each part after the first begins', () => {
    expect(dividersOf(block, axis)).toEqual([(3 / 9) * 100]);
  });

  it('labels the hours that are multiples of the step', () => {
    expect(axisLabelsOf(axis, 3).map(({ text }) => text)).toEqual([
      '09:00',
      '12:00',
      '15:00',
    ]);
    expect(axisLabelsOf(axis, 1)).toHaveLength(9);
  });

  it('labels an hour twice when the day runs past it, so the labels are keyed by place', () => {
    const longDay = axisOf({
      kind: 'timeline',
      heading: 'Timeline',
      groups: [
        {
          title: 'Screen time',
          rows: [
            {
              label: 'Code',
              marks: [
                {
                  kind: 'screen',
                  start: at('04:00'),
                  end: '2026-10-30T04:30:00+01:00',
                  minutes: 1470,
                },
              ],
            },
          ],
        },
      ],
    });
    const texts = longDay
      ? axisLabelsOf(longDay, 4).map(({ text }) => text)
      : [];
    expect(texts.at(0)).toBe('04:00');
    expect(texts.at(-1)).toBe('04:00');
  });
});

describe('the axis on the night the clocks go back', () => {
  it('labels each hour in the journal’s zone, so 02:00 comes twice and a mark at the second sits under it', () => {
    const secondTwo = '2026-10-25T02:00:00+01:00';
    const clocksGoBack = axisOf(
      {
        kind: 'timeline',
        heading: 'Timeline',
        groups: [
          {
            title: 'Mail',
            rows: [
              {
                label: 'Work',
                marks: [
                  {
                    kind: 'mail',
                    at: '2026-10-24T23:00:00+02:00',
                    mailbox: 'Work',
                  },
                  { kind: 'mail', at: secondTwo, mailbox: 'Work' },
                  {
                    kind: 'mail',
                    at: '2026-10-25T03:30:00+01:00',
                    mailbox: 'Work',
                  },
                ],
              },
            ],
          },
        ],
      },
      undefined,
      'Europe/Berlin',
    );
    if (clocksGoBack === undefined) {
      throw new Error('The timeline has marks, so it has an axis.');
    }
    const labels = axisLabelsOf(clocksGoBack, 1);
    expect(labels.map(({ text }) => text)).toEqual([
      '23:00',
      '00:00',
      '01:00',
      '02:00',
      '02:00',
      '03:00',
    ]);
    expect(
      placeOf({ kind: 'mail', at: secondTwo, mailbox: 'Work' }, clocksGoBack)
        .left,
    ).toBe(labels.at(4)?.left ?? Number.NaN);
  });
});

describe('the time under a pointer', () => {
  it('reads the clock time at a place on the axis', () => {
    expect(axisClockOf(instantAtShare(50, axis), axis)).toBe('12:30');
    expect(axisClockOf(instantAtShare(0, axis), axis)).toBe('08:00');
  });
});

describe('the axis labels at a width', () => {
  it('labels every hour where there is room', () => {
    expect(labelStepOf(9, 900)).toBe(1);
  });

  it('thins out so labels never come closer than their spacing, down to a phone', () => {
    for (const hours of [1, 6, 9, 15, 18, 24]) {
      for (const width of [120, 200, 240, 280, 343, 600, 1200, 2400]) {
        const step = labelStepOf(hours, width);
        const shown = Math.ceil(hours / step);
        const gap = (width / hours) * step;
        expect(24 % step).toBe(0);
        expect(shown <= 1 || gap >= labelSpacingPx).toBe(true);
      }
    }
  });
});

describe('the legend', () => {
  it('names the kinds of mark that share a row with another kind, since a row of one kind names its marks in its label', () => {
    expect(legendOf(block).map(([kind]) => kind)).toEqual([
      'run',
      'phonePrompt',
      'pullRequest',
      'mail',
    ]);
  });

  it('also names the kinds in a task’s row, whose label doesn’t say who did the work', () => {
    const onScreen: TimelineRow = {
      label: 'Invoice',
      area: 'Work',
      marks: [
        { kind: 'screen', start: at('09:00'), end: at('09:30'), minutes: 30 },
      ],
    };
    const byAgent: TimelineRow = {
      label: 'Parser refactor',
      area: 'Work',
      marks: [{ kind: 'run', start: at('10:00'), end: at('10:40') }],
    };
    expect(
      legendOf({
        ...block,
        areas: ['Work'],
        groups: [{ title: 'Work', rows: [onScreen, byAgent] }],
      }).map(([kind]) => kind),
    ).toEqual(['screen', 'run']);
  });

  it('leaves out a kind the drawing shows none of, such as a task’s screen time made only of short visits', () => {
    const shortVisits: TimelineRow = {
      label: 'Invoice',
      area: 'Work',
      total: { minutes: 1 },
      marks: [
        {
          kind: 'screen',
          start: at('09:00'),
          end: '2026-10-29T09:00:25+01:00',
          minutes: 0,
        },
        {
          kind: 'screen',
          start: at('14:00'),
          end: '2026-10-29T14:00:25+01:00',
          minutes: 0,
        },
      ],
    };
    const byAgent: TimelineRow = {
      label: 'Parser refactor',
      area: 'Work',
      marks: [{ kind: 'run', start: at('10:00'), end: at('10:40') }],
    };
    expect(
      legendOf({
        ...block,
        areas: ['Work'],
        groups: [{ title: 'Work', rows: [shortVisits, byAgent] }],
      }).map(([kind]) => kind),
    ).toEqual(['run']);
  });
});

describe('finding a mark', () => {
  it('walks a row by time', () => {
    expect(walkOrderOf(thread.marks)).toEqual([1, 0]);
  });

  it('finds a moment within reach first, then the span under the point, then the nearest span', () => {
    const places = [
      { left: 10, width: 30 },
      { left: 20 },
      { left: 60 },
      { left: 70, width: 5 },
      { left: 80, width: 1.5 },
      { left: 80 },
    ];
    expect(nearestMarkOf(places, 20.4, 1)).toBe(1);
    expect(nearestMarkOf(places, 30, 1)).toBe(0);
    expect(nearestMarkOf(places, 59.5, 1)).toBe(2);
    expect(nearestMarkOf(places, 75.5, 1)).toBe(3);
    expect(nearestMarkOf(places, 50, 1)).toBeUndefined();
    // On a span a moment wins only within half the reach, so a short run that
    // begins with its prompt can be found along the rest of it.
    expect(nearestMarkOf(places, 20.8, 1)).toBe(0);
    expect(nearestMarkOf(places, 80.3, 1)).toBe(5);
    expect(nearestMarkOf(places, 81, 1)).toBe(4);
    expect(nearestMarkOf(places, 79.5, 1)).toBe(5);
  });
});
