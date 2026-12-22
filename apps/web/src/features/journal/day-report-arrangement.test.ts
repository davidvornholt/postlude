import { describe, expect, it } from 'bun:test';

import { arrangedBlocks } from './day-report-arrangement.ts';
import type { ReadBlock } from './day-report-reader.ts';

const opening: ReadBlock = { kind: 'paragraph', text: ['A quiet day.'] };
const tiles: ReadBlock = {
  kind: 'tiles',
  tiles: [{ label: 'Screen time', value: { minutes: 60 } }],
};
const parts: ReadBlock = {
  kind: 'section',
  heading: 'The day in parts',
  blocks: [],
};
const timeline: ReadBlock = {
  kind: 'timeline',
  heading: 'Timeline',
  groups: [],
};
const together = { ...timeline, figures: tiles } as ReadBlock;

describe('the arrangement of a report', () => {
  it('puts the day’s figures into the timeline, in the first place of the two', () => {
    expect(arrangedBlocks([opening, tiles, parts, timeline])).toEqual([
      opening,
      together,
      parts,
    ]);
    expect(arrangedBlocks([timeline, parts, tiles])).toEqual([together, parts]);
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
