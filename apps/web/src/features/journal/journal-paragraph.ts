import { ORDERED_LIST_MARKER_PATTERN } from '@tiptap/extension-list';

// Tiptap escapes the characters that format text inside a line, but not the
// ones that start another block at the beginning of one.
const numberedStart = new RegExp(
  `^([^\\S\\n]*(?:${ORDERED_LIST_MARKER_PATTERN}))([.)])(?=\\s|$)`,
  'gmu',
);
const bulletOrHeadingStart =
  /^(?<indent>[^\S\n]*)(?=(?:[-+]|#{1,6})(?:\s|$))/gmu;
// Four spaces before a paragraph make it a code block, and fewer can move the
// blocks below a list item's text out of the item.
const leadingSpaces = /^[ \t]+/u;
// Below a line of text, a line of dashes or equals signs makes it a heading, and
// one of dashes, colons and pipes makes both a table. Dashes alone are a rule.
const underline = /^(?<indent>[^\S\n]*)(?<marks>[-=:|][-=:| \t]*)$/gmu;
const onlyEqualsSigns = /^=+[ \t]*$/u;

const escapedUnderline = (line: string, indent: string, marks: string) =>
  marks.includes('-') || onlyEqualsSigns.test(marks)
    ? `${indent}\\${marks}`
    : line;

/** A paragraph's Markdown, with no line that reads as the start of another block. */
export const asParagraphLines = (markdown: string): string =>
  markdown
    .replace(leadingSpaces, '')
    .replace(numberedStart, '$1\\$2')
    .replace(bulletOrHeadingStart, '$<indent>\\')
    .replace(underline, escapedUnderline);
