import { describe, expect, it } from 'bun:test';

import {
  arrangedBlocks,
  type TimelineWithFigures,
} from './day-report-arrangement.ts';
import type { ReadBlock } from './day-report-reader.ts';
import type { TilesBlock } from './schemas/day-report-blocks.ts';
import type {
  TimelineBlock,
  TimelineRow,
} from './schemas/day-report-timeline.ts';

const opening: ReadBlock = { kind: 'paragraph', text: ['A quiet day.'] };
const tiles: TilesBlock = {
  kind: 'tiles',
  tiles: [
    { label: 'Screen time', value: { minutes: 60 } },
    { label: 'Agent time', value: { minutes: 90 } },
  ],
};
const parts: ReadBlock = {
  kind: 'section',
  heading: 'The day in parts',
  blocks: [],
};
const timeline: TimelineBlock = {
  kind: 'timeline',
  heading: 'Timeline',
  groups: [],
};
const together = { ...timeline, figures: tiles } as ReadBlock;

describe('the arrangement of a report', () => {
  it('puts the day’s figures into the timeline, wherever the timeline is', () => {
    expect(arrangedBlocks([opening, tiles, parts, timeline])).toEqual([
      opening,
      parts,
      together,
    ]);
    expect(arrangedBlocks([timeline, parts, tiles])).toEqual([together, parts]);
  });

  it('leaves out a figure that a row of the timeline gives', () => {
    const screen = { label: 'Screen time', marks: [] };
    const drawnWith = (row: TimelineRow) =>
      arrangedBlocks([
        tiles,
        { ...timeline, groups: [{ title: 'The day', rows: [row] }] },
      ]).flatMap((block) => (block as TimelineWithFigures).figures?.tiles);
    const [screenTime, agentTime] = tiles.tiles;
    expect(drawnWith({ ...screen, total: { minutes: 60 } })).toEqual([
      agentTime,
    ]);
    expect(drawnWith(screen)).toEqual([screenTime, agentTime]);
  });

  it('keeps a figure whose name a task shares, or whose total is zero', () => {
    const named = { label: 'Screen time', total: { minutes: 45 }, marks: [] };
    for (const groups of [
      [
        { title: 'The day', rows: [{ label: 'Moments', marks: [] }] },
        { title: 'Work', rows: [{ ...named, area: 'Work' }] },
      ],
      [{ title: 'Work', rows: [{ ...named, area: 'Work' }] }],
      [{ title: 'The day', rows: [{ ...named, total: { minutes: 0 } }] }],
    ]) {
      expect(arrangedBlocks([tiles, { ...timeline, groups }])).toEqual([
        { ...timeline, groups, figures: tiles } as ReadBlock,
      ]);
    }
  });

  it('leaves out the figures where the rows give all of them', () => {
    const rows: ReadonlyArray<TimelineRow> = tiles.tiles.map(({ label }) => ({
      label,
      total: { minutes: 60 },
      marks: [],
    }));
    const full = { ...timeline, groups: [{ title: 'The day', rows }] };
    expect(arrangedBlocks([tiles, full])).toEqual([full]);
  });

  it('leaves a report as it is without both of them beside each other', () => {
    const folded: ReadBlock = {
      kind: 'section',
      heading: 'Numbers',
      blocks: [tiles as never],
    };
    for (const blocks of [
      [opening, tiles, parts],
      [opening, timeline],
      [folded, timeline],
    ]) {
      expect(arrangedBlocks(blocks)).toEqual(blocks);
    }
  });
});
