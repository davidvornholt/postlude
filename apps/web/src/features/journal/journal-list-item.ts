import type {
  JSONContent,
  MarkdownRendererHelpers,
  MarkdownToken,
} from '@tiptap/core';

// A list written without blank lines gives a paragraph below its first block as
// bare text, which Tiptap would put into the item without a paragraph around
// it.
export const withParagraphBlocks = (item: MarkdownToken): MarkdownToken =>
  item.tokens === undefined
    ? item
    : {
        ...item,
        tokens: item.tokens.map((block) =>
          block.type === 'text' ? { ...block, type: 'paragraph' } : block,
        ),
      };

/** The editor's items start with a paragraph, also one with no text yet. */
export const withLeadingParagraph = (
  blocks: Array<JSONContent>,
): Array<JSONContent> =>
  blocks[0]?.type === 'paragraph' ? blocks : [{ type: 'paragraph' }, ...blocks];

// A line of these is read as more of the paragraph above it.
const needBlankLineBelowText = new Set(['image', 'table']);

// Tiptap puts the blocks of an item on consecutive lines, where the next save
// reads a block as part of the list, quote or paragraph above it. Most need no
// blank line right below the item's text.
export const withBlankLinesBetweenBlocks = (
  helpers: MarkdownRendererHelpers,
): MarkdownRendererHelpers => {
  const { renderChild } = helpers;
  return renderChild === undefined
    ? helpers
    : {
        ...helpers,
        renderChild: (child: JSONContent, index: number) => {
          const markdown = renderChild(child, index);
          return child.type !== 'paragraph' &&
            (index > 1 || needBlankLineBelowText.has(child.type ?? ''))
            ? `\n${markdown}`
            : markdown;
        },
      };
};
