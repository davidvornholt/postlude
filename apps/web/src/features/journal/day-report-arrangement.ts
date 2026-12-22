/**
 * The order the day report is drawn in, which is /wrap's but for one thing:
 * the day's figures, its tiles, are drawn inside the timeline, so everything
 * measured about the day is in one place. The timeline takes the first place
 * of the two, since the figures open the report. It happens here rather than
 * in the document, so every stored report is drawn this way.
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

export const arrangedBlocks = (
  blocks: ReadonlyArray<ReadBlock>,
): ReadonlyArray<ReadBlock> => {
  const figures = blocks.find((block) => block.kind === 'tiles');
  const timeline = blocks.find((block) => block.kind === 'timeline');
  if (figures === undefined || timeline === undefined) {
    return blocks;
  }
  const together: TimelineWithFigures = { ...timeline, figures };
  const first = blocks.find((block) => block === figures || block === timeline);
  return blocks.flatMap((block) => {
    if (block === first) {
      return [together];
    }
    return block === figures || block === timeline ? [] : [block];
  });
};
