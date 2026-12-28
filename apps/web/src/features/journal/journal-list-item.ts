import type {
  JSONContent,
  MarkdownRendererHelpers,
  MarkdownToken,
  RenderContext,
} from '@tiptap/core';
import { getListMarker } from '@tiptap/extension-list';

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
const withBlankLinesBetweenBlocks = (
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

// Below a line break in an item, a line this deep loses its spaces when it is
// read, and the item's next block becomes part of it.
const deepIndent = /(?<=\n)(?: {4}| {0,3}\t)[ \t]*/gu;

const withoutDeepIndents = (
  helpers: MarkdownRendererHelpers,
): MarkdownRendererHelpers => {
  const { renderChild } = helpers;
  return {
    ...helpers,
    renderChildren: (nodes, separator) =>
      helpers.renderChildren(nodes, separator).replace(deepIndent, ''),
    ...(renderChild === undefined
      ? {}
      : {
          renderChild: (child: JSONContent, index: number) => {
            const markdown = renderChild(child, index);
            return child.type === 'paragraph'
              ? markdown.replace(deepIndent, '')
              : markdown;
          },
        }),
  };
};

// The marker Tiptap writes before a numbered item, as wide as the indentation of
// the blocks below the item's text.
const numberedMarkerOf = ({ index = 0, meta }: RenderContext): string =>
  getListMarker(
    meta?.parentAttrs?.type,
    (meta?.parentAttrs?.start || 1) - 1 + index,
    '. ',
  );

// Tiptap leaves the lines below a line break in a list item's text at the
// margin, where the next save can read them as text below the list. It indents
// those of a checklist item itself.
const withIndentedLines = (
  helpers: MarkdownRendererHelpers,
  context: RenderContext,
): MarkdownRendererHelpers => {
  const indent =
    context.parentType === 'orderedList'
      ? ' '.repeat(numberedMarkerOf(context).length)
      : helpers.indent('');
  return {
    ...helpers,
    renderChildren: (nodes, separator) =>
      helpers.renderChildren(nodes, separator).replaceAll('\n', `\n${indent}`),
  };
};

const emptyItemText = '&nbsp;';

const isBlank = ({ content = [] }: JSONContent): boolean =>
  content.every(({ type, text }) => type === 'text' && text?.trim() === '');

const onlySpaces = /^[ \t]*$/u;

// Markdown drops line breaks at the beginning of an item's text, but Marked
// reads a bullet with nothing else on its first line as text.
const withoutLeadingBreaks = (paragraph: JSONContent): JSONContent => {
  const { content = [] } = paragraph;
  const start = content.findIndex(
    ({ type, text = '' }) =>
      type !== 'hardBreak' && !(type === 'text' && onlySpaces.test(text)),
  );
  const leading = start === -1 ? content : content.slice(0, start);
  const lastBreak = leading.findLastIndex(({ type }) => type === 'hardBreak');
  return lastBreak === -1
    ? paragraph
    : { ...paragraph, content: content.slice(lastBreak + 1) };
};

/**
 * What to render for an item, and with which helpers. An item with no text yet
 * holds a space that is read back as none, because without it a bullet at the
 * end, or one above a photo, is read as text.
 */
export const withReadableText = (
  written: JSONContent,
  helpers: MarkdownRendererHelpers,
  context: RenderContext,
): [JSONContent, MarkdownRendererHelpers] => {
  const separated = withBlankLinesBetweenBlocks(withoutDeepIndents(helpers));
  const [first, ...blocks] = written.content ?? [];
  const text =
    first?.type === 'paragraph' ? withoutLeadingBreaks(first) : first;
  const item =
    text === undefined ? written : { ...written, content: [text, ...blocks] };
  if (
    text?.type !== 'paragraph' ||
    !isBlank(text) ||
    (blocks.length === 0 && context.parentType !== 'bulletList')
  ) {
    return [
      item,
      item.type === 'listItem'
        ? withIndentedLines(separated, context)
        : separated,
    ];
  }
  const filled = { ...text, content: [{ type: 'text', text: emptyItemText }] };
  return [
    { ...item, content: [filled, ...blocks] },
    {
      ...separated,
      renderChildren: (nodes, separator) =>
        Array.isArray(nodes) && nodes[0] === filled
          ? emptyItemText
          : separated.renderChildren(nodes, separator),
    },
  ];
};
