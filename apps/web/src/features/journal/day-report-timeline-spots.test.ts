import { describe, expect, it } from 'bun:test';
import { drawnGroupsOf } from './day-report-timeline-rows.ts';
import {
  firstSpotOf,
  movedBy,
  type SpotAt,
  type SpotMap,
  spotCardOf,
  spotRowsOf,
} from './day-report-timeline-spots.ts';
import type { TimelineRow } from './schemas/day-report-timeline.ts';

const at = (clock: string) => `2026-10-29T${clock}:00+01:00`;

const moments: TimelineRow = {
  label: 'Moments',
  marks: [
    { kind: 'moment', at: at('09:00'), label: 'Coffee' },
    { kind: 'moment', at: at('12:00'), label: 'A walk' },
  ],
};
const task: TimelineRow = {
  label: 'Garden plan',
  area: 'Work',
  marks: [
    { kind: 'run', start: at('11:00'), end: at('12:00') },
    { kind: 'screen', start: at('10:00'), end: at('11:00'), minutes: 60 },
  ],
};
/** A task whose stretches are all too short to draw, so only its name shows a card. */
const glance: TimelineRow = {
  label: 'Invoice',
  area: 'Work',
  total: { minutes: 1 },
  marks: [],
};
const areas = ['Work'];
const rows = spotRowsOf(
  [
    { title: 'Day', rows: [moments] },
    { title: 'Work', rows: [task, glance] },
  ],
  areas,
);
const map: SpotMap = {
  rows,
  places: [
    [{ left: 10 }, { left: 60 }],
    [
      { left: 45, width: 15 },
      { left: 30, width: 15 },
    ],
    [],
  ],
};

const walked = (from: SpotAt, ...keys: ReadonlyArray<string>) =>
  keys.reduce((spot, key) => movedBy(map, key, spot) ?? spot, from);

describe('the walk of the arrow keys', () => {
  it('goes from an area’s name to its first task’s and through the task’s marks by time', () => {
    expect(rows.map(({ walk }) => walk)).toEqual([
      [0, 1],
      ['area', 'row', 1, 0],
      ['row'],
    ]);
    expect(firstSpotOf(map)).toEqual({ row: 0, spot: 0 });
    const first: SpotAt = { row: 1, spot: 1 };
    expect(walked(first, 'ArrowLeft')).toEqual({ row: 1, spot: 'row' });
    expect(walked(first, 'ArrowLeft', 'ArrowLeft', 'ArrowLeft')).toEqual({
      row: 1,
      spot: 'area',
    });
    expect(walked(first, 'ArrowRight', 'ArrowRight')).toEqual({
      row: 1,
      spot: 0,
    });
    expect(walked({ row: 1, spot: 'area' }, 'Home')).toEqual(first);
    expect(walked({ row: 1, spot: 'area' }, 'End')).toEqual({
      row: 1,
      spot: 0,
    });
  });

  it('reaches a group drawn as one row by that row’s name alone', () => {
    const [lone] = spotRowsOf(
      [{ title: 'Work', lone: true, rows: [{ ...task, label: 'Work' }] }],
      areas,
    );
    expect(lone?.walk).toEqual(['row', 1, 0]);
  });

  it('goes from a name to the next name, and from a mark to the nearest mark or, in a row without any, its name', () => {
    expect(walked({ row: 1, spot: 'row' }, 'ArrowDown')).toEqual({
      row: 2,
      spot: 'row',
    });
    expect(walked({ row: 1, spot: 'row' }, 'ArrowUp')).toEqual({
      row: 0,
      spot: 0,
    });
    expect(walked({ row: 0, spot: 1 }, 'ArrowDown')).toEqual({
      row: 1,
      spot: 0,
    });
    expect(walked({ row: 1, spot: 0 }, 'ArrowDown')).toEqual({
      row: 2,
      spot: 'row',
    });
    expect(walked({ row: 2, spot: 'row' }, 'ArrowDown')).toEqual({
      row: 2,
      spot: 'row',
    });
    expect(movedBy(map, 'a', { row: 0, spot: 0 })).toBeUndefined();
  });
});

describe('the card of a spot', () => {
  it('counts the prompts of a group drawn as its only row, which has no heading to do it', () => {
    const only: TimelineRow = {
      label: 'Work',
      area: 'Work',
      marks: [
        ...task.marks,
        { kind: 'prompt', at: at('11:00') },
        { kind: 'prompt', at: at('11:30'), fromPhone: true },
      ],
    };
    const groups = [
      { title: 'Day', rows: [moments] },
      { title: 'Work', rows: [only] },
    ];
    const drawn = spotRowsOf(
      drawnGroupsOf({ kind: 'timeline', heading: 'Timeline', areas, groups }),
      areas,
    );
    expect(
      spotCardOf(drawn, { row: 1, spot: 'row' }, areas, undefined)?.lines,
    ).toEqual(['2 prompts · 1 from the phone']);
  });

  it('counts visits too short to draw as the user’s, so agents that ran only then didn’t run while they did something else', () => {
    const during = (clock: string) => ({
      start: at(clock),
      end: `2026-10-29T${clock}:20+01:00`,
    });
    const clocks = ['09:00', '10:00', '11:00'];
    const visited: TimelineRow = {
      label: 'Invoice',
      area: 'Work',
      total: { minutes: 1 },
      marks: clocks.flatMap((clock) => [
        { kind: 'screen' as const, minutes: 0, ...during(clock) },
        { kind: 'run' as const, ...during(clock) },
      ]),
    };
    const drawn = spotRowsOf(
      drawnGroupsOf({
        kind: 'timeline',
        heading: 'Timeline',
        areas,
        groups: [{ title: 'Work', rows: [visited, task] }],
      }),
      areas,
    );
    const linesAt = (spot: 'row' | 'area') =>
      spotCardOf(drawn, { row: 0, spot }, areas, {
        areas: new Map([['Work', 61]]),
        noArea: 0,
      })?.lines;
    expect(linesAt('row')).toEqual([]);
    expect(linesAt('area')).toEqual([
      'Agents · 1 h 1 min',
      '1 h of it while you did something else',
    ]);
  });

  const minutes = { areas: new Map([['Work', 61]]), noArea: 0 };

  it('is that of the mark, of the task, or of its area', () => {
    const cardAt = (spot: SpotAt) => spotCardOf(rows, spot, areas, minutes);
    const lines = (spot: SpotAt) => cardAt(spot)?.lines;
    expect(lines({ row: 1, spot: 1 })).toEqual(['You · 10:00–11:00 · 1 h']);
    expect(cardAt({ row: 2, spot: 'row' })?.spoken).toContain('You 1 min');
    const area = cardAt({ row: 1, spot: 'area' });
    expect(area?.spoken).toEqual(['You 1 h 1 min']);
    expect(area?.lines).toContain('Agents · 1 h');
    expect(lines({ row: 0, spot: 5 })).toBeUndefined();
  });

  it('takes an area’s only task’s time from the area, since its row leaves it out', () => {
    const only = spotRowsOf([{ title: 'Work', rows: [task] }], areas);
    expect(
      spotCardOf(only, { row: 0, spot: 'row' }, areas, minutes)?.spoken,
    ).toContain('You 1 h 1 min');
    expect(
      spotCardOf(rows, { row: 1, spot: 'row' }, areas, minutes)?.spoken,
    ).not.toContain('You 1 h 1 min');
  });
});
