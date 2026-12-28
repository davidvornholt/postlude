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
// Text that would start another block if it were Markdown. The last two have
// line breaks: a line below another can also make it a heading or a table.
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
  'alpha\n## alpha\nomega',
  'alpha | omega\n--- | ---\n2. alpha\n---',
] as const;
const paragraphOf = (text: string): JSONContent => ({
  type: 'paragraph',
  content: text
    .split('\n')
    .flatMap((line, index) => [
      ...(index === 0 ? [] : [{ type: 'hardBreak' }]),
      { type: 'text', text: line },
    ]),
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
  lineBreak: paragraphOf('alpha\nomega'),
  ...(Object.fromEntries(
    markerTexts.map((text) => [text, paragraphOf(text)]),
  ) as Record<(typeof markerTexts)[number], JSONContent>),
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

it('drops leading spaces that would move the blocks around them', () => {
  const nested = {
    type: 'bulletList',
    content: [{ type: 'listItem', content: [paragraph] }],
  };
  const documentOf = (
    top: string,
    ...texts: ReadonlyArray<string>
  ): JSONContent => ({
    type: 'doc',
    content: [
      {
        type: 'bulletList',
        content: texts.map((text) => ({
          type: 'listItem',
          content: [paragraphOf(text), leaves.table, paragraph, nested],
        })),
      },
      paragraphOf(top),
    ],
  });
  const markdown = serializeJournalMarkdown(
    documentOf('    omega', '    omega', ' a. omega', 'alpha\n    omega'),
  );
  expect(parseJournalMarkdown(markdown)).toEqual(
    documentOf('omega', 'omega', 'a. omega', 'alpha\nomega'),
  );
});

it('keeps blocks in a bullet whose text is only spaces', () => {
  const documentOf = (text: JSONContent): JSONContent => ({
    type: 'doc',
    content: [
      {
        type: 'bulletList',
        content: [{ type: 'listItem', content: [text, leaves.code] }],
      },
    ],
  });
  const markdown = serializeJournalMarkdown(documentOf(paragraphOf('    ')));
  const empty = schema.nodeFromJSON(documentOf({ type: 'paragraph' }));
  expect(schema.nodeFromJSON(parseJournalMarkdown(markdown)).eq(empty)).toBe(
    true,
  );
});

it('drops line breaks at the beginning of an item and keeps the item', () => {
  const nested = {
    type: 'bulletList',
    content: [{ type: 'listItem', content: [paragraph] }],
  };
  const documentOf = (...texts: ReadonlyArray<JSONContent>): JSONContent => ({
    type: 'doc',
    content: [
      ['bulletList', { type: 'listItem' }] as const,
      ['orderedList', { type: 'listItem' }] as const,
      ['taskList', { type: 'taskItem', attrs: { checked: true } }] as const,
    ].map(([type, item]) => ({
      type,
      content: texts.map((text) => ({ ...item, content: [text, nested] })),
    })),
  });
  const lineBreak = { type: 'hardBreak' };
  const textOf = (...content: Array<JSONContent>): JSONContent => ({
    type: 'paragraph',
    content,
  });
  const space = { type: 'text', text: ' ' };
  const markdown = serializeJournalMarkdown(
    documentOf(
      textOf(lineBreak, alpha),
      textOf(lineBreak, lineBreak, alpha),
      textOf(space, lineBreak, space, lineBreak, alpha, lineBreak, alpha),
      textOf(lineBreak),
    ),
  );
  const reopened = documentOf(
    paragraph,
    paragraph,
    textOf(alpha, lineBreak, alpha),
    { type: 'paragraph' },
  );
  expect(
    schema
      .nodeFromJSON(parseJournalMarkdown(markdown))
      .eq(schema.nodeFromJSON(reopened)),
  ).toBe(true);
});
