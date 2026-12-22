/**
 * The order the day report is drawn in, which is /wrap's but for one thing:
 * the day's figures, its tiles, are drawn inside the timeline, so everything
 * measured about the day is in one place, and the words before it run on
 * without a break. It happens here rather than in the document, so every
 * stored report is drawn this way. A figure that one of the timeline's rows
 * already gives under the same name, such as the day's screen time, is left
 * out.
 *
 * Tiles stay where they are when they are inside a section, or when the
 * report has no timeline this Postlude can read.
 */

import type { ReadBlock } from './day-report-reader.ts';
import type { TilesBlock } from './schemas/day-report-blocks.ts';
import type { TimelineBlock } from './schemas/day-report-timeline.ts';

/** A timeline with the day's figures, which it shows under its heading. */
export type TimelineWithFigures = TimelineBlock & {
  readonly figures?: TilesBlock;
};

/** The figures the timeline's rows don't give, or nothing where they give all. */
const figuresBeside = (
  figures: TilesBlock,
  timeline: TimelineBlock,
): { readonly figures?: TilesBlock } => {
  const given = new Set(
    timeline.groups
      .flatMap((group) => group.rows)
      .flatMap((row) => (row.total === undefined ? [] : [row.label])),
  );
  const tiles = figures.tiles.filter((tile) => !given.has(tile.label));
  return tiles.length === 0 ? {} : { figures: { ...figures, tiles } };
};

export const arrangedBlocks = (
  blocks: ReadonlyArray<ReadBlock>,
): ReadonlyArray<ReadBlock> => {
  const figures = blocks.find((block) => block.kind === 'tiles');
  const timeline = blocks.find((block) => block.kind === 'timeline');
  if (figures === undefined || timeline === undefined) {
    return blocks;
  }
  const together: TimelineWithFigures = {
    ...timeline,
    ...figuresBeside(figures, timeline),
  };
  return blocks.flatMap((block) => {
    if (block === figures) {
      return [];
    }
    return [block === timeline ? together : block];
  });
};
