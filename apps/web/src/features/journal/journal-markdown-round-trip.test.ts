import { expect, it } from 'bun:test';
import { getSchema, type JSONContent } from '@tiptap/core';
import { Arbitrary, Effect, Schema } from 'effect';

import {
  journalMarkdownExtensions,
  parseJournalMarkdown,
  serializeJournalMarkdown,
} from './journal-markdown.ts';

// Every save writes the editor's document as Markdown and the next visit reads
// it back, so a block that reads differently from how it was written loses its
// place, its formatting or its words for good. Each past loss needed a
// combination of blocks that no hand-picked document held. An empty paragraph
// between two blocks is not covered.

const alpha = { type: 'text', text: 'alpha' };
const paragraph = { type: 'paragraph', content: [alpha] };
// Text that would start another block if it were Markdown.
const markerTexts = [
  'a. first option',
  '2) second',
  '1986. A year',
  '1.',
  '- alpha',
  '+ alpha',
  '# alpha',
  '> alpha',
  '---',
  '===',
  '--- | ---',
] as const;
const paragraphOf = (text: string): JSONContent => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
});
const rowOf = (cell: string): JSONContent => ({
  type: 'tableRow',
  content: [{ type: cell, content: [paragraph] }],
});

const leaves = {
  paragraph,
  bold: {
    type: 'paragraph',
    content: [{ ...alpha, marks: [{ type: 'bold' }] }],
  },
  lineBreak: {
    type: 'paragraph',
    content: [alpha, { type: 'hardBreak' }, { type: 'text', text: 'omega' }],
  },
  ...(Object.fromEntries(
    markerTexts.map((text) => [text, paragraphOf(text)]),
  ) as Record<(typeof markerTexts)[number], JSONContent>),
  // Below a line of text, these make it a heading or a table.
  underlined: {
    type: 'paragraph',
    content: [
      { type: 'text', text: 'alpha | omega' },
      { type: 'hardBreak' },
      { type: 'text', text: '--- | ---' },
      { type: 'hardBreak' },
      { type: 'text', text: '2. alpha' },
      { type: 'hardBreak' },
      { type: 'text', text: '---' },
    ],
  },
  heading: { type: 'heading', attrs: { level: 2 }, content: [alpha] },
  rule: { type: 'horizontalRule' },
  code: { type: 'codeBlock', content: [{ type: 'text', text: 'a\n\n  b' }] },
  image: { type: 'image', attrs: { src: '/api/images/alpha', alt: 'omega' } },
  table: {
    type: 'table',
    content: [rowOf('tableHeader'), rowOf('tableCell')],
  },
} satisfies Record<string, JSONContent>;

const Leaf = Schema.Literals([
  ...markerTexts,
  'paragraph',
  'bold',
  'lineBreak',
  'underlined',
  'heading',
  'rule',
  'code',
  'image',
  'table',
]);
const Container = Schema.Literals([
  'blockquote',
  'bulletList',
  'orderedList',
  'lateOrderedList',
  'openTaskList',
  'doneTaskList',
]);

type Outline =
  | typeof Leaf.Type
  | {
      readonly type: typeof Container.Type;
      readonly parts: ReadonlyArray<Part>;
    };
const PartText = Schema.Literals(['alpha', 'none', ...markerTexts]);
/** A list item or a quote: its text, or none yet, and the blocks below. */
type Part = {
  readonly text: typeof PartText.Type;
  readonly blocks: ReadonlyArray<Outline>;
};

const Outline: Schema.Codec<Outline> = Schema.Union([
  Leaf,
  Schema.Struct({
    type: Container,
    parts: Schema.Array(
      Schema.Struct({
        text: PartText,
        blocks: Schema.Array(Schema.suspend(() => Outline)).check(
          Schema.isMaxLength(3),
        ),
      }),
    ).check(Schema.isMinLength(1), Schema.isMaxLength(3)),
  }),
]);

const listOf = (
  type: string,
  item: JSONContent,
  parts: ReadonlyArray<Part>,
): JSONContent => ({
  type,
  content: parts.map(({ text, blocks }) => ({
    ...item,
    content: [
      text === 'none' ? { type: 'paragraph' } : paragraphOf(text),
      ...blocksOf(blocks),
    ],
  })),
});

const blockOf = (outline: Outline): JSONContent => {
  if (typeof outline === 'string') {
    return leaves[outline];
  }
  const { parts, type } = outline;
  switch (type) {
    case 'blockquote':
      return {
        type,
        content: [
          paragraph,
          ...blocksOf(parts.flatMap(({ blocks }) => blocks)),
        ],
      };
    case 'openTaskList':
    case 'doneTaskList':
      return listOf(
        'taskList',
        { type: 'taskItem', attrs: { checked: type === 'doneTaskList' } },
        parts,
      );
    case 'lateOrderedList':
      return {
        ...listOf('orderedList', { type: 'listItem' }, parts),
        attrs: { start: 9 },
      };
    default:
      return listOf(type, { type: 'listItem' }, parts);
  }
};

// Markdown reads two lists of one kind in a row as one list.
const blocksOf = (outlines: ReadonlyArray<Outline>): Array<JSONContent> =>
  outlines
    .map(blockOf)
    .filter(
      ({ type }, index, blocks) =>
        type?.endsWith('List') !== true || blocks[index - 1]?.type !== type,
    );

const schema = getSchema(journalMarkdownExtensions());

it('reads every document back as it was written', async () => {
  const result = await Effect.runPromise(
    Arbitrary.checkEffect(
      Arbitrary.schema(Schema.Array(Outline)),
      (outlines) => {
        const written = schema.nodeFromJSON({
          type: 'doc',
          content: [paragraph, ...blocksOf(outlines)],
        });
        const markdown = serializeJournalMarkdown(written.toJSON());
        const read = schema.nodeFromJSON(parseJournalMarkdown(markdown));
        return read.eq(written)
          ? Effect.succeed(true)
          : Effect.fail(`${written} became ${read} through:\n${markdown}`);
      },
      { runs: 500, seed: 'journal' },
    ),
  );

  expect(Arbitrary.formatCheckFailure(result)).toBeUndefined();
});

it('keeps text that begins with four spaces out of a code block', () => {
  const markdown = serializeJournalMarkdown({
    type: 'doc',
    content: [
      {
        type: 'bulletList',
        content: [{ type: 'listItem', content: [paragraphOf('    alpha')] }],
      },
      paragraphOf('    alpha'),
    ],
  });
  expect(JSON.stringify(parseJournalMarkdown(markdown))).not.toContain(
    'codeBlock',
  );
});
