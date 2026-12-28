import { ORDERED_LIST_MARKER_PATTERN } from '@tiptap/extension-list';

// Tiptap escapes the characters that format text inside a line, but not the
// ones that start another block at the beginning of one.
const numberedStart = new RegExp(
  `^([^\\S\\n]*(?:${ORDERED_LIST_MARKER_PATTERN}))([.)])(?=\\s|$)`,
  'gmu',
);
const bulletOrHeadingStart =
  /^(?<indent>[^\S\n]*)(?=(?:[-+]|#{1,6})(?:\s|$))/gmu;
// Four spaces before a paragraph, or a tab, make it a code block.
const codeIndent = /^(?: {4}| {0,3}\t)[ \t]*/u;
// A line of these is a rule, makes the line above it a heading, or makes both
// a table.
const underline =
  /^(?<indent>[^\S\n]*)(?=(?:=+|[:|][-:| \t]*-[-:| \t]*|-[-:|][-:| \t]*)[ \t]*$)/gmu;

/** A paragraph's Markdown, with no line that reads as the start of another block. */
export const asParagraphLines = (markdown: string): string =>
  markdown
    .replace(codeIndent, '   ')
    .replace(numberedStart, '$1\\$2')
    .replace(bulletOrHeadingStart, '$<indent>\\')
    .replace(underline, '$<indent>\\');
