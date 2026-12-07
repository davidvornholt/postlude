/**
 * The day report's words as the agent note is given them.
 *
 * The note is given the report without two things that the stored document
 * and the words stored beside it for search keep:
 *
 * - The timeline's window titles. They help search find a page or a file, but
 *   in the note they mostly repeat what the threads and moments say, cost
 *   tokens on every note, and are the one part of the report a stranger can
 *   write, because a web page sets its own title.
 * - Focus. Reports /wrap wrote while it measured focus hold a Focus tile, whose
 *   note gives the short stretches, and a Focus item among their facts.
 *   Postlude no longer uses focus. The report page still draws them.
 */

import {
  type ReadBlock,
  readReportDocument,
  reportPlainText,
} from './day-report-reader.ts';
import type { TimelineBlock } from './schemas/day-report-timeline.ts';

const focusLabel = 'Focus';

const withoutWindows = (timeline: TimelineBlock): TimelineBlock => ({
  ...timeline,
  groups: timeline.groups.map((group) => ({
    ...group,
    rows: group.rows.map((row) => ({
      ...row,
      marks: row.marks.map((mark) => {
        if (mark.kind !== 'screen') {
          return mark;
        }
        const { windows: _left, ...rest } = mark;
        return rest;
      }),
    })),
  })),
});

const forNote = (block: ReadBlock): ReadBlock => {
  switch (block.kind) {
    case 'section':
      return { ...block, blocks: block.blocks.map(forNote) };
    case 'timeline':
      return withoutWindows(block);
    case 'tiles':
      return {
        ...block,
        tiles: block.tiles.filter((tile) => tile.label !== focusLabel),
      };
    case 'facts':
      return {
        ...block,
        items: block.items.filter((item) => item.term !== focusLabel),
      };
    default:
      return block;
  }
};

/** The report's plain text as the note reads it, or null for a day without a report. */
export const dayReportForNote = (reportDocument: unknown): string | null =>
  reportDocument === null
    ? null
    : reportPlainText({
        blocks: readReportDocument(reportDocument).blocks.map(forNote),
      });
