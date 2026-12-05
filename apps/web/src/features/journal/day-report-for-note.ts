/**
 * The day report's words as the agent note is given them.
 *
 * Reports /wrap wrote while it measured focus hold a Focus tile, whose note
 * gives the short stretches, and a Focus item among their facts. Postlude no
 * longer uses focus, so the note is given the report without them. The stored
 * document and the words stored beside it for search keep them, and the
 * report page still draws them.
 */

import {
  type ReadBlock,
  readReportDocument,
  reportPlainText,
} from './day-report-reader.ts';

const focusLabel = 'Focus';

const withoutFocus = (block: ReadBlock): ReadBlock => {
  switch (block.kind) {
    case 'section':
      return { ...block, blocks: block.blocks.map(withoutFocus) };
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

/** The report's plain text without focus, or null for a day without a report. */
export const dayReportForNote = (reportDocument: unknown): string | null =>
  reportDocument === null
    ? null
    : reportPlainText({
        blocks: readReportDocument(reportDocument).blocks.map(withoutFocus),
      });
